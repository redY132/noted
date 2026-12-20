use noted_core::{agent::Access, store::Store};
use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Write},
    path::Path,
    process::{Command, Stdio},
};

fn invoke(root: &Path, name: &str, args: Value) -> Result<Value, String> {
    let mut child = Command::new(env!("CARGO_BIN_EXE_noted-agent"))
        .arg("--workspace")
        .arg(root)
        .arg("--study")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut input = child.stdin.take().unwrap();
    for msg in [
        json!({"jsonrpc":"2.0","id":1,"method":"initialize"}),
        json!({"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":name,"arguments":args}}),
    ] {
        let _ = writeln!(input, "{msg}");
    }
    drop(input);
    let line = BufReader::new(child.stdout.take().unwrap()).lines().nth(1);
    let status = child.wait().unwrap();
    assert!(status.success(), "the study MCP must start");
    let msg: Value = serde_json::from_str(&line.unwrap().unwrap()).unwrap();
    let text = msg["result"]["content"][0]["text"].as_str().unwrap();
    if msg["result"]["isError"] == true {
        Err(text.to_string())
    } else {
        Ok(serde_json::from_str(text).unwrap())
    }
}

fn setup() -> (tempfile::TempDir, String, String) {
    let tmp = tempfile::tempdir().unwrap();
    let mut s = Store::open(tmp.path()).unwrap();
    let folder = s.create_folder("Classes".into(), None).unwrap().id;
    let other = s.create_folder("Personal".into(), None).unwrap().id;
    s.set_agent_access(Access {
        enabled: true,
        allow_hosted: false,
        folder_ids: vec![folder.clone()],
    })
    .unwrap();
    (tmp, folder, other)
}
fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

#[test]
fn only_approved_study_session_can_commit_in_a_granted_folder() {
    let (tmp, folder, other) = setup();
    let root = tmp.path();
    let id = new_id();
    let mut args = json!({"id":id,"folderId":other,"title":"Limits","append":"Keep units.\nUse both sides.","sources":[]});
    assert!(noted_core::agent::call(root, "study_save", &args).is_err());
    assert!(invoke(root, "study_save", args.clone()).is_err());
    args["folderId"] = json!(folder);
    assert!(invoke(root, "study_save", args.clone()).is_err());
    args["approved"] = json!(true);
    let result = invoke(root, "study_save", args.clone()).unwrap();
    assert_eq!(result["id"], id);
    assert!(invoke(root, "study_save", args).is_err());
    let view = invoke(root, "study_note", json!({"id":id})).unwrap();
    assert_eq!(view["blocks"][1]["text"], "Use both sides.");
    let edit = json!({"id":id,"title":"Limits 2","token":view["token"],"changes":[{"index":0,"text":"Always keep units."}],"append":"Updated.","approved":true,"sources":[]});
    invoke(root, "study_save", edit.clone()).unwrap();
    assert!(invoke(root, "study_save", edit).is_err());
    let n = Store::open(root).unwrap().load_note(&id).unwrap();
    assert_eq!(n.revision, 2);
    assert_eq!(
        n.content["content"][0]["content"][0]["text"],
        "Always keep units."
    );
    assert_eq!(
        n.content["content"][1]["content"][0]["text"],
        "Use both sides."
    );
}
#[test]
fn revocation_blocks_either_link_endpoint_and_derived_records() {
    let (tmp, folder, other) = setup();
    let root = tmp.path();
    let mut s = Store::open(root).unwrap();
    let a = s
        .create_note("Allowed".into(), Some(folder.clone()))
        .unwrap()
        .id;
    let b = s
        .create_note("Also allowed".into(), Some(folder.clone()))
        .unwrap()
        .id;
    let c = s.create_note("Outside".into(), Some(other)).unwrap().id;
    drop(s);
    let link = |to: &str| invoke(root, "study_link", json!({"a":a,"b":to,"approved":true}));
    assert!(link(&c).is_err());
    link(&b).unwrap();
    assert!(Store::open(root).unwrap().pair(&a, &b).unwrap().connected);
    let id = new_id();
    let record = json!({"id":id,"title":"Test","version":new_id(),"sources":[a],"questions":[{"kind":"short","prompt":"Explain","answers":["hidden answer"]}],"attempts":[]});
    let mut payload = json!({"id":id,"folderId":folder,"record":record,"approved":true});
    let saved = invoke(root, "study_test", payload.clone()).unwrap();
    assert!(invoke(root, "study_test", payload.clone()).is_err());
    payload["token"] = saved["token"].clone();
    payload["record"]["attempts"] = json!([{"id":new_id()}]);
    invoke(root, "study_test", payload.clone()).unwrap();
    assert!(invoke(root, "study_test", payload).is_err());
    assert!(!invoke(root, "get_note", json!({"id":id}))
        .unwrap()
        .to_string()
        .contains("hidden answer"));
    assert_eq!(
        invoke(root, "study_tests", json!({})).unwrap()["tests"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
    let s = Store::open(root).unwrap();
    s.set_agent_access(Access::default()).unwrap();
    drop(s);
    assert!(invoke(root, "study_note", json!({"id":a})).is_err());
    assert!(invoke(root, "study_tests", json!({})).is_err());
    assert!(link(&b).is_err());
}
#[test]
fn changes_in_upstream_grants_hide_later_generations_without_removing_human_access() {
    let (tmp, first, other) = setup();
    let root = tmp.path();
    let mut store = Store::open(root).unwrap();
    store
        .set_agent_access(Access {
            enabled: true,
            allow_hosted: false,
            folder_ids: vec![first.clone(), other.clone()],
        })
        .unwrap();
    let upstream = store
        .create_note("Initial idea".into(), Some(first.clone()))
        .unwrap()
        .id;
    drop(store);
    let mut source = upstream.clone();
    for title in ["Adaptation", "Further analysis"] {
        let id = new_id();
        invoke(root,"study_save",json!({"id":id,"folderId":other,"title":title,"sources":[source],"append":"A downstream excerpt","approved":true})).unwrap();
        source = id;
    }
    assert!(invoke(root, "get_note", json!({"id":source})).is_ok());
    let store = Store::open(root).unwrap();
    store
        .set_agent_access(Access {
            enabled: true,
            allow_hosted: false,
            folder_ids: vec![other.clone()],
        })
        .unwrap();
    assert!(invoke(root, "study_note", json!({"id":source})).is_err());
    assert!(noted_core::agent::call(root, "get_note", &json!({"id":source})).is_err());
    assert_eq!(
        invoke(root, "search_notes", json!({"query":"downstream"})).unwrap()["notes"],
        json!([])
    );
    store
        .set_agent_access(Access {
            enabled: true,
            allow_hosted: false,
            folder_ids: vec![first, other],
        })
        .unwrap();
    assert!(invoke(root, "get_note", json!({"id":source})).is_ok());
    std::fs::write(
        root.join("ai-private.json"),
        json!({"formatVersion":1,"noteIds":[upstream],"folderIds":[]}).to_string(),
    )
    .unwrap();
    assert!(invoke(root, "study_note", json!({"id":source})).is_err());
    assert_eq!(store.load_note(&source).unwrap().title, "Further analysis");
}
#[test]
fn review_dates_are_filtered_and_survive_a_reopen() {
    let (tmp, folder, other) = setup();
    let root = tmp.path();
    let mut s = Store::open(root).unwrap();
    let n = s.create_note("Timed".into(), Some(folder)).unwrap().id;
    let m = s.create_note("Private".into(), Some(other)).unwrap().id;
    drop(s);
    for id in [&n, &m] {
        let r = invoke(
            root,
            "study_rate",
            json!({"id":id,"value":{"level":1,"due":"2030-01-20"},"approved":true}),
        );
        assert_eq!(r.is_ok(), *id == n);
    }
    let dates = invoke(root, "study_dates", json!({})).unwrap();
    assert_eq!(dates[&n]["level"], 1);
    assert!(dates[&m].is_null());
}

#[test]
fn structured_documents_retain_marks_layout_and_noneditable_content() {
    let (tmp, folder, _) = setup();
    let root = tmp.path();
    let mut store = Store::open(root).unwrap();
    let mut note = store
        .create_note("Physics".into(), Some(folder.clone()))
        .unwrap();
    let content = json!({"type":"doc","content":[
        {"type":"paragraph","content":[{"type":"text","text":"Original","marks":[{"type":"bold"}]}]},
        {"type":"paragraph","content":[{"type":"text","text":"Mixed ","marks":[{"type":"italic"}]},{"type":"text","text":"wording"}]}
    ]});
    note.document = Some(noted_core::document::migrate(&note.id, &content));
    note.format_version = 2;
    let id = note.id.clone();
    let revision = note.revision;
    let before = store.save_note(note, revision).unwrap().document.unwrap();
    drop(store);
    let snapshot = invoke(root, "study_note", json!({"id":id})).unwrap();
    assert_eq!(snapshot["blocks"][0]["editable"], true);
    assert_eq!(snapshot["blocks"][1]["editable"], false);
    let mut patch = json!({"id":id,"token":snapshot["token"],"title":"Physics","changes":[{"index":1,"text":"Replacement"}],"append":"Newton","sources":[],"approved":true});
    assert!(invoke(root, "study_save", patch.clone()).is_err());
    patch["changes"][0]["index"] = json!(0);
    invoke(root, "study_save", patch).unwrap();
    let after = Store::open(root)
        .unwrap()
        .load_note(&id)
        .unwrap()
        .document
        .unwrap();
    let blocks = noted_core::document::logical_blocks(&after);
    assert_eq!(blocks[0]["content"][0]["marks"][0]["type"], "bold");
    assert_eq!(blocks[0]["content"][0]["text"], "Replacement");
    assert_eq!(blocks[1], noted_core::document::logical_blocks(&before)[1]);
    assert_eq!(blocks[2]["content"][0]["text"], "Newton");
    assert_eq!(
        before["layout"]["children"][1],
        after["layout"]["children"][1]
    );
}

#[test]
fn portable_restore_keeps_test_attempts_dates_and_privacy_dependencies_without_sharing() {
    use noted_core::backup::{inspect_backup, restore_backup};
    let (tmp, folder, _) = setup();
    let root = tmp.path();
    let mut store = Store::open(root).unwrap();
    let n = store
        .create_note("Lecture".into(), Some(folder.clone()))
        .unwrap()
        .id;
    drop(store);
    let id = new_id();
    let r = json!({"id":id,"title":"Study","version":new_id(),"sources":[n],"questions":[{"kind":"short","prompt":"Why?","answers":["A"]}],"attempts":[{"id":new_id()}]});
    invoke(
        root,
        "study_test",
        json!({"id":id,"folderId":folder,"record":r,"approved":true}),
    )
    .unwrap();
    invoke(
        root,
        "study_rate",
        json!({"id":n,"value":{"due":"2030-01-02","level":1},"approved":true}),
    )
    .unwrap();
    let dest = tempfile::tempdir().unwrap();
    let archive = dest.path().join("sample.noted-backup");
    Store::open(root).unwrap().create_backup(&archive).unwrap();
    let restored = dest.path().join("restored");
    restore_backup(
        &archive,
        &restored,
        &inspect_backup(&archive).unwrap().digest,
    )
    .unwrap();
    assert!(invoke(&restored, "study_tests", json!({})).is_err());
    let store = Store::open(&restored).unwrap();
    store
        .set_agent_access(Access {
            enabled: true,
            allow_hosted: false,
            folder_ids: vec![folder],
        })
        .unwrap();
    assert_eq!(
        invoke(&restored, "study_tests", json!({})).unwrap()["tests"][0]["record"],
        r
    );
    assert_eq!(
        invoke(&restored, "study_dates", json!({})).unwrap()[&n]["due"],
        "2030-01-02"
    );
    std::fs::write(
        restored.join("ai-private.json"),
        json!({"formatVersion":1,"noteIds":[n],"folderIds":[]}).to_string(),
    )
    .unwrap();
    assert_eq!(
        invoke(&restored, "study_tests", json!({})).unwrap()["tests"],
        json!([])
    );
    assert_eq!(store.load_note(&id).unwrap().title, "Study");
}
