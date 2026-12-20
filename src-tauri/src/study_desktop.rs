//! Route changes through the editor so an unsaved buffer can be flushed first.
use crate::{agent::study, store::Store};
use serde_json::{json, Value};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager, State};
type Result<T> = std::result::Result<T, String>;
type Shared = Arc<Mutex<Store>>;
struct Pending {
    ticket: String,
    op: String,
    args: Value,
    expires: Instant,
    reply: mpsc::SyncSender<Result<Value>>,
}
#[derive(Default)]
pub struct Mailbox(Mutex<Option<Pending>>);

pub fn start(app: &tauri::AppHandle, root: &std::path::Path) -> Result<()> {
    let pending = Arc::new(Mailbox::default());
    app.manage(pending.clone());
    let app = app.clone();
    study::bridge::listen(root, move |op, args| {
        let (tx, rx) = mpsc::sync_channel(1);
        let ticket = uuid::Uuid::new_v4().to_string();
        let event = json!({"ticket":ticket,"op":op,"id":args["id"]});
        *pending.0.lock().map_err(|_| "Busy")? = Some(Pending {
            ticket,
            op,
            args,
            reply: tx,
            expires: Instant::now() + Duration::from_secs(12),
        });
        let sent = app.emit_to("main", "study-change", event);
        let res = if sent.is_ok() {
            rx.recv_timeout(Duration::from_secs(16)).map_err(|_| {
                "Desktop did not confirm this save. Check for changes before retrying.".to_owned()
            })?
        } else {
            Err("Editor unavailable".into())
        };
        pending.0.lock().map_err(|_| "Busy")?.take();
        res
    })?;
    Ok(())
}

#[tauri::command]
pub async fn study_apply(
    ticket: String,
    ready: bool,
    mail: State<'_, Arc<Mailbox>>,
    state: State<'_, Shared>,
) -> Result<Value> {
    let job = {
        let mut slot = mail.0.lock().map_err(|_| "Busy")?;
        if slot.as_ref().is_none_or(|j| j.ticket != ticket) {
            return Err("Study request expired".into());
        }
        slot.take().unwrap()
    };
    let store = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let result = (|| {
            if !ready {
                return Err("Save the open document in Noted before trying again".into());
            }
            let mut s = store.lock().map_err(|_| "Workspace busy")?;
            if job.expires < Instant::now() {
                return Err("Study request expired".into());
            }
            study::commit(&mut s, &job.op, &job.args)
        })();
        let _ = job.reply.send(result.clone());
        result
    })
    .await
    .map_err(|e| e.to_string())?
}

// Human-only desktop reads do not give the model any additional access.
#[tauri::command]
pub async fn study_native(op: String, args: Value, state: State<'_, Shared>) -> Result<Value> {
    let store = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut s = store.lock().map_err(|_| "Workspace busy")?;
        match op.as_str() {
            "tests" => study::tests(&s.root, false),
            "save" => study::save_test(&mut s, &args, false),
            "dates" => {
                if let Some(values) = args.get("seed").and_then(|v| v.as_object()) {
                    let dates = study::read_dates(&s.root)?;
                    for (id, v) in values {
                        if dates.get(id).is_none() && s.load_note(id).is_ok() {
                            study::update_date(&s.root, id, v, None)?
                        }
                    }
                }
                study::read_dates(&s.root)
            }
            "update" => {
                let id = args["id"].as_str().ok_or("Missing note")?;
                study::update_date(&s.root, id, &args["value"], Some(&args["expected"]))?;
                Ok(json!(true))
            }
            _ => Err("Unknown study command".into()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}
