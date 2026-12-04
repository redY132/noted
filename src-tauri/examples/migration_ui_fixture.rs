//! Test transport for the production UI. All paths are fixed to bundled synthetic sources
//! or this process's disposable directory. No sockets or arbitrary filesystem API.
use noted_core::{migration::Service, store::Store};
use serde_json::{json, Value};
use std::{
    io::{self, BufRead},
    path::Path,
};

fn main() {
    let profile = std::env::args().nth(1).unwrap_or_else(|| "obsidian".into());
    assert!(matches!(profile.as_str(), "obsidian" | "logseq"));
    let source = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../scripts/fixtures/migration")
        .join(&profile)
        .canonicalize()
        .unwrap();
    let temp = tempfile::tempdir().unwrap();
    let active = temp.path().join("active");
    let target = temp.path().join("imported");
    let recovered = temp.path().join("recovered");
    let mut store = Store::open(&active).unwrap();
    let service = Service::default();
    println!(
        "{}",
        json!({"source":source,"target":target,"recovered":recovered})
    );
    for line in io::stdin().lock().lines().map_while(Result::ok) {
        let req: Value = serde_json::from_str(&line).unwrap();
        let args = &req["args"];
        let s = |name: &str| args[name].as_str().unwrap_or("");
        let reply = (|| -> Result<Value, String> {
            Ok(match req["command"].as_str().unwrap_or("") {
                "preview_migration"
                    if Path::new(s("source")) == source && s("profile") == profile =>
                {
                    json!(service.preview(&source, &profile)?)
                }
                "publish_migration" if Path::new(s("target")) == target => json!(service.publish(
                    s("id"),
                    &target,
                    s("digest"),
                    args["acceptWarnings"] == true,
                    &active
                )?),
                "cancel_migration" => {
                    service.cancel(s("id"))?;
                    Value::Null
                }
                "open_restored_workspace" if Path::new(s("path")) == target => {
                    store = Store::open(&target)?;
                    Value::Null
                }
                "export_migration_sources" if Path::new(s("target")) == recovered => {
                    json!(store.export_migration_sources(s("batch"), &recovered)?)
                }
                "migration_reports" => json!(store.migration_reports()?),
                "migration_attachment" => json!(store.migration_attachment(s("batch"), s("file"))?),
                "migration_preview_bytes" => {
                    json!(store.migration_preview_bytes(s("batch"), s("file"))?)
                }
                "workspace_status" => json!(store.status()),
                "list_folders" => json!(store.list_folders()?),
                "load_note" => json!(store.load_note(s("id"))?),
                "read_image" => json!(store.read_image(s("noteId"), s("assetId"))?),
                "list_notes_page" => json!(store.list_notes_page(
                    s("query"),
                    args["folderId"].as_str(),
                    args["cursor"].as_u64().unwrap_or(0) as usize,
                    args["limit"].as_u64().unwrap_or(80) as usize
                )?),
                "list_references" => json!(store.list_references(s("noteId"), 0, 40)?),
                _ => return Err("Unknown fixture action".into()),
            })
        })();
        println!(
            "{}",
            match reply {
                Ok(v) => json!({"ok":v}),
                Err(e) => json!({"error":e}),
            }
        );
    }
}
