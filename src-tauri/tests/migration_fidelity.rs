use noted_core::{migration::Service, store::Store};
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
};

fn fixtures(profile: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../scripts/fixtures/migration")
        .join(profile)
        .canonicalize()
        .unwrap()
}

fn inspect(profile: &str) -> (Value, String) {
    let temp = tempfile::tempdir().unwrap();
    let source = fixtures(profile);
    fn manifest(path: &Path) -> Vec<(PathBuf, Vec<u8>, std::time::SystemTime)> {
        let mut files = vec![];
        for e in fs::read_dir(path).unwrap() {
            let p = e.unwrap().path();
            if p.is_dir() {
                files.extend(manifest(&p));
            } else {
                files.push((
                    p.clone(),
                    fs::read(&p).unwrap(),
                    p.metadata().unwrap().modified().unwrap(),
                ));
            }
        }
        files.sort_by(|a, b| a.0.cmp(&b.0));
        files
    }
    let before = manifest(&source);
    let service = Service::default();
    let report = service.preview(&source, profile).unwrap();
    assert_eq!(report.blockers, 0, "{:?}", report.issues);
    let dest = temp.path().join("result");
    let active = temp.path().join("active");
    service
        .publish(
            &report.batch_id,
            &dest,
            &report.review_digest,
            true,
            &active,
        )
        .unwrap();
    assert!(service
        .publish(
            &report.batch_id,
            &dest,
            &report.review_digest,
            true,
            &active
        )
        .is_err());
    let repeat = service.preview(&source, profile).unwrap();
    assert_eq!(repeat.source_digest, report.source_digest);
    assert!(service
        .publish(
            &repeat.batch_id,
            &dest,
            &repeat.review_digest,
            true,
            &active
        )
        .is_err());
    let store = Store::open(&dest).unwrap();
    let recovered = temp.path().join("originals");
    assert_eq!(
        store
            .export_migration_sources(&report.batch_id, &recovered)
            .unwrap(),
        report.files.len()
    );
    for f in &report.files {
        assert_eq!(
            fs::read(recovered.join(&f.path)).unwrap(),
            fs::read(source.join(&f.path)).unwrap()
        );
    }
    let mut body = String::new();
    for n in &report.notes {
        let stored = store.load_note(&n.id).unwrap();
        body.push_str(&serde_json::to_string(&stored.content).unwrap());
        if n.title == "Graph fixture" {
            fn nested_task(node: &Value) -> bool {
                let children = node["content"].as_array().map(Vec::as_slice).unwrap_or(&[]);
                (node["type"] == "indentGroup" && node["attrs"]["inset"] == true
                    && children.first().is_some_and(|first| {
                        first.to_string().contains("Parent written with tabs")
                    })
                    && children.iter().any(|child| {
                        child["type"] == "taskList" && child.to_string().contains("Tabbed child")
                    }))
                    || children.iter().any(nested_task)
            }
            assert!(
                nested_task(&stored.content),
                "tab-indented child must stay in its parent item"
            );
        }
        if n.title == "Migration lab" {
            assert_eq!(store.list_references(&n.id, 0, 40).unwrap().total, 1);
            let right = &report
                .notes
                .iter()
                .find(|n| n.source == "nested/Target.md")
                .unwrap()
                .id;
            let wrong = &report
                .notes
                .iter()
                .find(|n| n.source == "other/Target.md")
                .unwrap()
                .id;
            let encoded = stored.content.to_string();
            assert!(encoded.contains(&format!("noted://note/{right}#block=")));
            assert!(!encoded.contains(wrong));
            assert!(stored.content["content"]
                .as_array()
                .unwrap()
                .iter()
                .any(|node| node["type"] == "blockquote"
                    && node.to_string().contains("Imported embed snapshot")
                    && node.to_string().contains("Structured first")
                    && node.to_string().contains("Structured second")));
        }
    }
    assert_eq!(before, manifest(&source));
    (serde_json::to_value(report).unwrap(), body)
}

#[test]
fn obsidian_fixture_round_trip() {
    let (report, body) = inspect("obsidian");
    assert_eq!(report["notes"].as_array().unwrap().len(), 3);
    assert_eq!(report["assets"], 1);
    for token in [
        "highlight",
        "Fixture block.",
        "Heading",
        "Block",
        "#block=",
        "Imported embed snapshot",
        "Structured first",
        "Structured second",
        "localImage",
        "\"width\":320",
        "noted://attachment/",
        "#page=2",
        "tableHeader",
        "taskItem",
        "[!tip]",
        "mathSource",
        "$x^2$",
        "$$x+y$$",
        "graph TD",
        "fixtureQuery()",
        "fixtureOnly()",
        "reviewer",
    ] {
        assert!(body.contains(token), "missing {token}");
    }
    let files = report["files"].as_array().unwrap();
    assert!(files
        .iter()
        .any(|f| f["path"] == "assets/guide.pdf" && f["disposition"] == "linked-pdf"));
    assert!(files
        .iter()
        .any(|f| f["path"] == "assets/table.csv" && f["disposition"] == "linked-attachment"));
    for (name, kind) in [
        ("boards/Lab.canvas", "linked-canvas"),
        ("boards/Reading.base", "linked-base"),
        ("boards/Unused.canvas", "archived-only"),
        ("boards/Unused.base", "archived-only"),
    ] {
        assert!(files
            .iter()
            .any(|f| f["path"] == name && f["disposition"] == kind));
    }
    assert!(report["excluded"]
        .as_array()
        .unwrap()
        .iter()
        .any(|p| p == ".obsidian"));
    let issues = report["issues"].as_array().unwrap();
    for feature in [
        "remote-image",
        "pdf-preview",
        "attachment",
        "diagram",

        "query",
        "html",
        "source-syntax",
    ] {
        assert!(
            issues
                .iter()
                .any(|i| i["feature"] == feature && i["path"] == "Index.md"),
            "{feature}"
        );
    }
    assert!(issues
        .iter()
        .any(|i| i["message"].as_str().unwrap().contains("lost/none.csv")));
    assert!(report["notes"][0]["tags"]
        .as_array()
        .unwrap()
        .iter()
        .any(|t| t == "topic/nested"));
}

#[test]
fn logseq_fixture_round_trip() {
    let (report, body) = inspect("logseq");
    assert_eq!(report["assets"], 1);
    for token in [
        "taskItem",
        "TODO ",
        "highlight",
        "#block=22222222",
        "custom:: retained",
        "\"width\":310",
        "Imported embed snapshot",
        "SCHEDULED:",
        "{{query",
        "localImage",
    ] {
        assert!(body.contains(token), "missing {token}");
    }
    let notes = report["notes"].as_array().unwrap();
    let journal = notes
        .iter()
        .find(|n| n["source"] == "journals/2026_12_03.md")
        .unwrap();
    assert!(journal["tags"]
        .as_array()
        .unwrap()
        .iter()
        .any(|t| t == "daily:2026-12-03"));
    assert!(report["issues"]
        .as_array()
        .unwrap()
        .iter()
        .any(|i| i["feature"] == "journal-date" && i["path"] == "journals/custom.md"));
}

#[test]
fn report_snapshot_metrics() {
    for profile in ["obsidian", "logseq"] {
        let (report, body) = inspect(profile);
        println!("{profile} notes={} archived={} images={} attachment_links={} highlights={} requested_width={} daily_dates={} warnings={} blockers={}",
            report["notes"].as_array().unwrap().len(),report["files"].as_array().unwrap().len(),
            report["assets"],body.matches("noted://attachment/").count(),body.matches("\"type\":\"highlight\"").count(),
            body.matches("\"width\":320").count(),report["notes"].to_string().matches("daily:2026-12-03").count(),
            report["warnings"],report["blockers"]);
    }
}

#[test]
fn malformed_text_and_archive_read_guards() {
    let t = tempfile::tempdir().unwrap();
    let src = t.path().join("source");
    fs::create_dir(&src).unwrap();
    fs::write(src.join("broken.md"), "---\nunclosed: 12\n# still here").unwrap();
    fs::write(src.join("good.md"), "[[book.pdf]] and [[data.csv]]").unwrap();
    fs::write(src.join("data.csv"), "a,b").unwrap();
    fs::copy(
        fixtures("obsidian").join("assets/guide.pdf"),
        src.join("book.pdf"),
    )
    .unwrap();
    let service = Service::default();
    let r = service.preview(&src, "obsidian").unwrap();
    assert_eq!(r.blockers, 0);
    assert!(r
        .issues
        .iter()
        .any(|i| i.path == "broken.md" && i.feature == "metadata"));
    let dest = t.path().join("out");
    service
        .publish(
            &r.batch_id,
            &dest,
            &r.review_digest,
            true,
            &t.path().join("active"),
        )
        .unwrap();
    let store = Store::open(&dest).unwrap();
    let id = |name: &str| &r.files.iter().find(|f| f.path == name).unwrap().id;
    assert!(store
        .migration_preview_bytes(&r.batch_id, id("data.csv"))
        .is_err());
    assert!(store
        .migration_attachment("../invalid", id("book.pdf"))
        .is_err());
    assert!(store
        .migration_preview_bytes(&r.batch_id, id("book.pdf"))
        .is_ok());
    fs::write(
        dest.join("imports")
            .join(&r.batch_id)
            .join(format!("{}.source", id("book.pdf"))),
        "changed",
    )
    .unwrap();
    assert!(store
        .migration_preview_bytes(&r.batch_id, id("book.pdf"))
        .is_err());
}
#[test]
fn portable_paths_limits_and_ambiguous_extensions() {
    let t = tempfile::tempdir().unwrap();
    let service = Service::default();
    let src = t.path().join("source");
    fs::create_dir(&src).unwrap();
    fs::write(src.join("Same.md"), "one").unwrap();
    fs::write(src.join("Same.markdown"), "two").unwrap();
    let r = service.preview(&src, "obsidian").unwrap();
    assert!(r
        .issues
        .iter()
        .any(|i| i.feature == "identity" && i.severity == "blocked"));
    if cfg!(unix) {
        for (i, (name, second)) in [
            ("aux.txt", "page.md"),
            ("Résumé.md", "Re\u{301}sume\u{301}.md"),
            ("one\\two.md", "two.md"),
        ]
        .iter()
        .enumerate()
        {
            let path = t.path().join(i.to_string());
            fs::create_dir(&path).unwrap();
            fs::write(path.join(name), "one").unwrap();
            fs::write(path.join(second), "two").unwrap();
            assert!(service.preview(&path, "obsidian").is_err());
        }
    }
    let org = t.path().join("org");
    fs::create_dir(&org).unwrap();
    fs::write(org.join("Outline.org"), "* TODO Example\n[[link]]").unwrap();
    let org_report = Service::default().preview(&org, "logseq").unwrap();
    assert_eq!(org_report.notes.len(), 1);
    assert_eq!(org_report.blockers, 0);
    assert!(org_report.issues.iter().any(|i| i.feature == "org-source"));
    let big = t.path().join("large");
    fs::create_dir(&big).unwrap();
    fs::File::create(big.join("large.md"))
        .unwrap()
        .set_len(2 * 1024 * 1024 + 1)
        .unwrap();
    assert!(service
        .preview(&big, "obsidian")
        .unwrap()
        .issues
        .iter()
        .any(|i| i.feature == "size"));
}
