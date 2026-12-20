//! Restricted protocol for the local study UI. No model is given these write tools.
//! Both a live desktop and a short-lived headless writer run the same checks.
use super::{access, err, note, read, selected, valid_id, Note, Result, Store, MAX};
use crate::{
    ai_privacy::Gate,
    library::{directory, ordinary},
    store::{atomic_write, Presentation},
};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{collections::HashSet, fs, path::Path};
use uuid::Uuid;
pub mod bridge;

pub fn serve(root: &Path) -> Result<()> {
    super::serve_session(root, false, true)
}

pub(super) fn tools() -> Value {
    let mut defs = super::defs();
    let list = defs["tools"].as_array_mut().unwrap();
    list.retain(|t| {
        matches!(
            t["name"].as_str(),
            Some("list_folders" | "search_notes" | "get_note")
        )
    });
    for (name, description, write) in [
        ("study_note", "Inspect one shared note and revision", false),
        (
            "study_tests",
            "Read authorized linked tests and histories",
            false,
        ),
        (
            "study_dates",
            "Read authorized whole-note review dates",
            false,
        ),
        ("study_check", "Check a set of source permissions", false),
        ("study_link", "Connect an approved pair", true),
        ("study_save", "Commit a user-approved revision", true),
        ("study_test", "Save a linked test revision or attempt", true),
        ("study_rate", "Update a whole-note review date", true),
    ] {
        list.push(json!({"name":name,"description":description,"inputSchema":{"type":"object","additionalProperties":true},"annotations":{"readOnlyHint":!write}}));
    }
    defs
}
fn field<'a>(args: &'a Value, key: &str) -> Result<&'a str> {
    args[key].as_str().ok_or_else(|| format!("Missing {key}"))
}
fn allowed(root: &Path, id: &str) -> Result<Note> {
    let n = note(root, id)?;
    if !selected(&access(root)?, &n) || !Gate::load(root)?.allows_folder(n.folder_id.as_deref())? {
        return Err("This note is not shared with the study agent".into());
    }
    Ok(n)
}
fn check_sources(root: &Path, sources: &Value) -> Result<()> {
    let ids = sources.as_array().ok_or("Missing source references")?;
    if ids.len() > 256 {
        return Err("Too many source references".into());
    }
    for id in ids {
        allowed(root, id.as_str().ok_or("Invalid source")?)?;
    }
    Ok(())
}
fn check_folder(root: &Path, id: &str) -> Result<()> {
    valid_id(id)?;
    let folders = super::call(root, "list_folders", &json!({}))?;
    if folders["folders"]
        .as_array()
        .unwrap()
        .iter()
        .any(|v| v["id"] == id)
    {
        Ok(())
    } else {
        Err("Choose a shared, non-private folder in Noted".into())
    }
}

pub(super) fn call(root: &Path, name: &str, args: &Value) -> Result<Value> {
    if matches!(name, "list_folders" | "search_notes" | "get_note") {
        return super::call(root, name, args);
    }
    let gate = Gate::load(root)?.signature();
    let grants = access(root)?;
    if !grants.enabled {
        return Err("Enable Agent access in Noted and select folders first".into());
    }
    let out = match name {
        "study_note" => snapshot(&allowed(root, field(args, "id")?)?),
        "study_check" => {
            let mut ids = vec![];
            for id in args["sources"]
                .as_array()
                .ok_or("Missing sources")?
                .iter()
                .take(512)
            {
                if let Some(id) = id.as_str() {
                    if allowed(root, id).is_ok() {
                        ids.push(id)
                    }
                }
            }
            json!({"allowed":ids})
        }
        "study_tests" => tests(root, true)?,
        "study_dates" => {
            let mut dates = read_dates(root)?;
            dates
                .as_object_mut()
                .unwrap()
                .retain(|id, _| allowed(root, id).is_ok());
            dates
        }
        "study_link" | "study_save" | "study_rate" | "study_test" => {
            if args["approved"] != true {
                return Err("User confirmation required".into());
            }
            return match Store::open_cached(root) {
                Ok(mut s) => commit(&mut s, name, args),
                Err(e) if e.contains("already open") => bridge::request(root, name, args),
                Err(e) => Err(e),
            };
        }
        _ => return Err("Unknown study tool".into()),
    };
    if Gate::load(root)?.signature() != gate
        || serde_json::to_value(access(root)?).map_err(err)?
            != serde_json::to_value(grants).map_err(err)?
    {
        return Err("Permissions changed".into());
    }
    Ok(out)
}

fn text(block: &Value) -> String {
    let mut s = String::new();
    crate::store::extract_text(block, &mut s);
    s.trim_end().into()
}
fn simple(block: &Value) -> bool {
    matches!(
        block["type"].as_str(),
        Some("paragraph" | "heading" | "codeBlock")
    ) && block["content"].as_array().is_none_or(|a| {
        a.iter()
            .all(|n| n["type"] == "text" && n["marks"] == a[0]["marks"])
    })
}
fn snapshot(n: &Note) -> Value {
    let blocks = if let Some(d) = &n.document {
        crate::document::logical_blocks(d)
    } else {
        n.content["content"].as_array().cloned().unwrap_or_default()
    };
    let parts = blocks
        .iter()
        .enumerate()
        .map(|(i, b)| {
            let object = n.document.as_ref().and_then(|d| {
                let id = d["readingOrder"][i].as_str()?;
                d["objects"].get(id)
            });
            let rich = object.is_none_or(|o| o["kind"] == "richText");
            let kind = if rich {
                &b["type"]
            } else {
                &object.unwrap()["kind"]
            };
            json!({"index":i,"text":text(b),"editable":rich && simple(b),"kind":kind})
        })
        .collect::<Vec<_>>();
    json!({"id":n.id,"folderId":n.folder_id,"token":n.revision_token,"title":n.title,"blocks":parts})
}
fn paragraph(s: &str) -> Value {
    let mut p = json!({"type":"paragraph","attrs":{"id":Uuid::new_v4().to_string()}});
    if !s.is_empty() {
        p["content"] = json!([{"type":"text","text":s}])
    }
    p
}
fn apply_text(n: &mut Note, args: &Value) -> Result<()> {
    let mut changed = HashSet::new();
    if let Some(changes) = args["changes"].as_array() {
        for patch in changes {
            let i = patch["index"].as_u64().ok_or("Invalid block index")? as usize;
            if !changed.insert(i) {
                return Err("Duplicate block change".into());
            }
            let b = if let Some(d) = n.document.as_mut() {
                let id = d["readingOrder"][i]
                    .as_str()
                    .ok_or("Missing target block")?
                    .to_owned();
                if d["objects"][&id]["kind"] != "richText" {
                    return Err("Open this component in Noted to edit it.".into());
                }
                &mut d["objects"][id]["content"]
            } else {
                n.content["content"]
                    .get_mut(i)
                    .ok_or("Missing target block")?
            };
            if !simple(b) {
                return Err(
                    "This structured block requires the Noted editor. Append instead.".into(),
                );
            }
            let s = field(patch, "text")?;
            if s == text(b) {
                continue;
            }
            let marks = b["content"][0].get("marks").cloned();
            b["content"] = if s.is_empty() {
                json!([])
            } else {
                json!([{"type":"text","text":s}])
            };
            if let Some(m) = marks {
                if !s.is_empty() {
                    b["content"][0]["marks"] = m
                }
            }
        }
    }
    for line in args["append"].as_str().unwrap_or("").lines() {
        let p = paragraph(line);
        if let Some(d) = n.document.as_mut() {
            let id = Uuid::new_v4().to_string();
            d["objects"][&id] = json!({"kind":"richText","id":id,"content":p});
            d["readingOrder"]
                .as_array_mut()
                .ok_or("Missing order")?
                .push(json!(id));
            d["layout"]["children"]
                .as_array_mut()
                .ok_or("Missing layout")?
                .push(json!({"kind":"item","id":format!("layout-{id}"),"contentId":id}));
        } else {
            n.content["content"]
                .as_array_mut()
                .ok_or("Missing content")?
                .push(p)
        }
    }
    Ok(())
}
fn fresh(s: &Store, id: &str, folder: &str, title: &str) -> Result<Note> {
    valid_id(id)?;
    check_folder(&s.root, folder)?;
    if s.path("notes", id)?.try_exists().map_err(err)?
        || s.root.join("trash").join(format!("{id}.json")).exists()
    {
        return Err("This document already exists. Reopen it before saving.".into());
    }
    let now = chrono::Utc::now().to_rfc3339();
    Ok(Note {
        format_version: 1,
        id: id.into(),
        title: title.into(),
        folder_id: Some(folder.into()),
        tags: vec![],
        revision: 1,
        created_at: now.clone(),
        updated_at: now,
        content: json!({"type":"doc","content":[]}),
        document: None,
        presentation: Presentation {
            schema_id: "default".into(),
        },
        revision_token: String::new(),
    })
}
fn save(s: &mut Store, args: &Value) -> Result<Value> {
    check_sources(&s.root, &args["sources"])?;
    let id = field(args, "id")?;
    let title = field(args, "title")?.trim();
    if title.is_empty() {
        return Err("Enter a note title".into());
    }
    let existing = args["token"].is_string();
    let mut n = if existing {
        let n = allowed(&s.root, id)?;
        if args["token"] != n.revision_token {
            return Err("Conflict: refresh the note preview before saving".into());
        }
        if test_path(&s.root, id)?.exists() {
            return Err("Edit this test from the practice library".into());
        }
        n
    } else {
        fresh(s, id, field(args, "folderId")?, title)?
    };
    n.title = title.into();
    apply_text(&mut n, args)?;
    // Publish visibility restrictions before the derived content is visible.
    s.validate(&n)?;
    crate::ai_privacy::record_sources(&s.root, id, &args["sources"])?;
    let revision = n.revision;
    let written = if existing {
        s.save_note(n, revision)?
    } else {
        if n.content["content"].as_array().unwrap().is_empty() {
            return Err("A new note needs content".into());
        }
        s.validate(&n)?;
        s.commit(n)?
    };
    Ok(json!({"id":written.id,"token":written.revision_token,"title":written.title}))
}

pub fn commit(s: &mut Store, name: &str, args: &Value) -> Result<Value> {
    if args["approved"] != true || !access(&s.root)?.enabled {
        return Err("Study authorization is required".into());
    }
    match name {
        "study_save" => save(s, args),
        "study_link" => {
            let a = field(args, "a")?;
            let b = field(args, "b")?;
            allowed(&s.root, a)?;
            allowed(&s.root, b)?;
            let pair = s.pair(a, b)?;
            if !pair.connected {
                s.set_relation(a, b, Some(true), None, Some(pair.revision))?;
            }
            Ok(json!({"connected":true}))
        }
        "study_test" => save_test(s, args, true),
        "study_rate" => {
            let id = field(args, "id")?;
            allowed(&s.root, id)?;
            update_date(&s.root, id, &args["value"], args.get("expected"))?;
            Ok(json!({"saved":true}))
        }
        _ => Err("Unknown write".into()),
    }
}

fn test_path(root: &Path, id: &str) -> Result<std::path::PathBuf> {
    valid_id(id)?;
    let dir = root.join("study");
    if dir.exists() {
        ordinary(&dir, true)?
    }
    Ok(dir.join(format!("{id}.json")))
}
fn digest(b: &[u8]) -> String {
    format!("{:x}", Sha256::digest(b))
}
fn load_test(root: &Path, id: &str, restricted: bool) -> Result<Value> {
    if restricted {
        allowed(root, id)?;
    }
    let b = read(&test_path(root, id)?, MAX)?;
    let record: Value = serde_json::from_slice(&b).map_err(err)?;
    if record["id"] != id {
        return Err("Mismatched test ID".into());
    }
    if restricted {
        check_sources(root, &record["sources"])?
    }
    Ok(json!({"token":digest(&b),"record":record}))
}
pub fn tests(root: &Path, restricted: bool) -> Result<Value> {
    let dir = root.join("study");
    let mut list = vec![];
    if dir.exists() {
        ordinary(&dir, true)?;
        for entry in fs::read_dir(&dir).map_err(err)? {
            let p = entry.map_err(err)?.path();
            let Some(id) = p.file_stem().and_then(|x| x.to_str()) else {
                continue;
            };
            if p.extension().is_none_or(|e| e != "json")
                || valid_id(id).is_err()
                || !root.join("notes").join(format!("{id}.json")).exists()
            {
                continue;
            }
            if let Ok(t) = load_test(root, id, restricted) {
                list.push(t)
            }
        }
    }
    Ok(json!({"tests":list}))
}
pub fn save_test(s: &mut Store, args: &Value, restricted: bool) -> Result<Value> {
    let r = &args["record"];
    let id = field(args, "id")?;
    let title = field(r, "title")?.trim();
    if r["id"] != id
        || title.is_empty()
        || title.len() > 1000
        || !r["attempts"].is_array()
        || !r["questions"]
            .as_array()
            .is_some_and(|q| !q.is_empty() && q.len() <= 200)
    {
        return Err("Invalid test document".into());
    }
    let p = test_path(&s.root, id)?;
    let b = serde_json::to_vec(r).map_err(err)?;
    if b.len() as u64 > MAX {
        return Err("Test is larger than 8 MiB".into());
    }
    if restricted {
        check_sources(&s.root, &r["sources"])?
    }
    let create = !p.try_exists().map_err(err)?;
    if create {
        if !restricted || !args["token"].is_null() {
            return Err("Linked test no longer exists".into());
        }
        let mut n = fresh(s, id, field(args, "folderId")?, title)?;
        n.tags = vec!["practice-test".into()];
        crate::ai_privacy::record_sources(&s.root, id, &r["sources"])?;
        n.content["content"]=json!([paragraph("Interactive practice test · Open Study notes → Linked tests to practice or see your history.")]);
        s.validate(&n)?;
        directory(&s.root, "study")?;
        atomic_write(&p, &b)?;
        if let Err(e) = s.commit(n) {
            let _ = fs::remove_file(&p);
            return Err(e);
        }
    } else {
        let prev = load_test(&s.root, id, restricted)?;
        if args["token"] != prev["token"] {
            return Err("Conflict: linked test has changed. Refresh before saving.".into());
        }
        if r["sources"] != prev["record"]["sources"] {
            return Err("Linked sources cannot be removed".into());
        }
        let mut n = s.load_note(id)?;
        if n.title != title && prev["record"]["title"] != title {
            n.title = title.into();
            let rev = n.revision;
            s.save_note(n, rev)?;
        }
        atomic_write(&p, &b)?;
    }
    Ok(json!({"id":id,"token":digest(&b)}))
}

pub fn read_dates(root: &Path) -> Result<Value> {
    let dir = root.join("study");
    if !dir.exists() {
        return Ok(json!({}));
    }
    ordinary(&dir, true)?;
    let p = dir.join("reviews.json");
    if !p.exists() {
        return Ok(json!({}));
    }
    let value: Value = serde_json::from_slice(&read(&p, MAX)?).map_err(err)?;
    if !value.is_object() {
        return Err("Invalid review schedule".into());
    }
    Ok(value)
}
pub fn update_date(root: &Path, id: &str, value: &Value, expected: Option<&Value>) -> Result<()> {
    valid_id(id)?;
    let mut dates = read_dates(root)?;
    if expected.is_some_and(|prev| *prev != dates[id]) {
        return Err("Review schedule changed. Reopen Study notes.".into());
    }
    if value.is_null() {
        dates.as_object_mut().unwrap().remove(id);
    } else {
        if !value["level"]
            .as_i64()
            .is_some_and(|n| (-1..=5).contains(&n))
            || chrono::NaiveDate::parse_from_str(field(value, "due")?, "%Y-%m-%d").is_err()
        {
            return Err("Invalid review date".into());
        }
        dates[id] = value.clone()
    }
    atomic_write(
        &directory(root, "study")?.join("reviews.json"),
        &serde_json::to_vec(&dates).map_err(err)?,
    )
}
