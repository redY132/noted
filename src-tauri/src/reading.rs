//! Managed source copies and annotations. Never part of note/agent indexing.
use crate::store::{atomic_write, valid_id, Store};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fs, path::PathBuf};
type Result<T> = std::result::Result<T, String>;
const MAX_BYTES: usize = 16 * 1024 * 1024;
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    pub id: String,
    pub title: String,
    pub kind: String,
    pub position: u32,
    pub copy_present: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Annotation {
    pub id: String,
    pub page: u32,
    pub start: u32,
    pub end: u32,
    pub quote: String,
    pub comment: String,
    pub deleted: bool,
    pub citations: Vec<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Source {
    pub id: String,
    pub title: String,
    pub kind: String,
    pub digest: String,
    pub revision: u64,
    pub position: u32,
    pub annotations: Vec<Annotation>,
}
fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
fn bytes_valid(bytes: &[u8], kind: &str) -> Result<()> {
    if bytes.len() < 8
        || bytes.len() > MAX_BYTES
        || !match kind {
            "pdf" => bytes.starts_with(b"%PDF-"),
            "epub" => bytes.starts_with(b"PK"),
            _ => false,
        }
    {
        return Err("Choose a PDF or EPUB no larger than 16 MiB".into());
    }
    Ok(())
}
fn validate(s: &Source) -> Result<()> {
    valid_id(&s.id)?;
    if !["pdf", "epub"].contains(&s.kind.as_str())
        || s.title.trim().is_empty()
        || s.title.chars().count() > 240
        || s.digest.len() != 64
        || !s
            .digest
            .bytes()
            .all(|v| v.is_ascii_hexdigit() && !v.is_ascii_uppercase())
        || s.revision == 0
        || s.position == 0
        || s.position > 10000
        || s.annotations.len() > 1000
    {
        return Err("Invalid reading record".into());
    }
    let mut seen = std::collections::HashSet::new();
    for a in &s.annotations {
        valid_id(&a.id)?;
        if !seen.insert(&a.id)
            || a.page == 0
            || a.page > 10000
            || a.end <= a.start
            || a.end > 2000000
            || a.quote.encode_utf16().count() > 16000
            || a.end - a.start != a.quote.encode_utf16().count() as u32
            || a.comment.chars().count() > 8000
            || a.citations.len() > 100
        {
            return Err("Invalid reading annotation".into());
        }
        for id in &a.citations {
            valid_id(id)?;
        }
    }
    Ok(())
}
impl Store {
    fn reading_dir(&self, id: &str) -> Result<PathBuf> {
        valid_id(id)?;
        let root = self.root.join("reading");
        crate::library::ordinary(&root, true)?;
        let dir = root.join(id);
        crate::library::ordinary(&dir, true)?;
        Ok(dir)
    }
    pub fn reading_load(&self, id: &str) -> Result<Source> {
        let dir = self.reading_dir(id)?;
        let file = dir.join("record.json");
        crate::library::ordinary(&file, false)?;
        if fs::metadata(&file)
            .map_err(|_| "Reading record unavailable")?
            .len()
            > 2 * 1024 * 1024
        {
            return Err("Reading record exceeds limit".into());
        }
        let s: Source =
            serde_json::from_slice(&fs::read(file).map_err(|_| "Reading record unavailable")?)
                .map_err(|_| "Invalid reading record")?;
        validate(&s)?;
        if s.id != id {
            return Err("Reading identity mismatch".into());
        }
        Ok(s)
    }
    pub fn reading_list(&self) -> Result<Vec<Summary>> {
        let root = self.root.join("reading");
        if !root.exists() {
            return Ok(vec![]);
        }
        crate::library::ordinary(&root, true)?;
        let mut sources = vec![];
        for entry in fs::read_dir(root).map_err(|_| "Reading library unavailable")? {
            let entry = entry.map_err(|_| "Reading library unavailable")?;
            let name = entry
                .file_name()
                .to_str()
                .ok_or("Invalid reading path")?
                .to_string();
            if name.starts_with('.') {
                continue;
            }
            let source = self.reading_load(&name)?;
            let file = self.reading_dir(&source.id)?.join("source.bin");
            let copy_present = crate::library::ordinary(&file, false).is_ok()
                && fs::metadata(&file).map(|m| m.is_file()).unwrap_or(false);
            sources.push(Summary {
                id: source.id,
                title: source.title,
                kind: source.kind,
                position: source.position,
                copy_present,
            });
            if sources.len() > 1000 {
                return Err("Reading library exceeds limit".into());
            }
        }
        sources.sort_by(|a, b| a.title.cmp(&b.title));
        Ok(sources)
    }
    pub fn reading_import(
        &mut self,
        title: String,
        kind: String,
        bytes: Vec<u8>,
    ) -> Result<Source> {
        bytes_valid(&bytes, &kind)?;
        if self.reading_list()?.len() >= 1000 {
            return Err("Reading library is limited to 1,000 sources".into());
        }
        if title.trim().is_empty() || title.chars().count() > 240 {
            return Err("Invalid reading title".into());
        }
        let root = crate::library::directory(&self.root, "reading")?;
        let stage = tempfile::Builder::new()
            .prefix(".reading-")
            .tempdir_in(&root)
            .map_err(|_| "Could not stage reading source")?;
        atomic_write(&stage.path().join("source.bin"), &bytes)?;
        let note = self.create_note("Reading source".into(), None)?;
        let s = Source {
            id: note.id,
            title,
            kind,
            digest: digest(&bytes),
            revision: 1,
            position: 1,
            annotations: vec![],
        };
        atomic_write(
            &stage.path().join("record.json"),
            &serde_json::to_vec_pretty(&s).map_err(|_| "Invalid reading record")?,
        )?;
        fs::rename(stage.path(), root.join(&s.id))
            .map_err(|_| "Could not publish reading source; original preserved")?;
        Ok(s)
    }
    pub fn reading_bytes(&self, id: &str) -> Result<Vec<u8>> {
        let s = self.reading_load(id)?;
        let file = self.reading_dir(id)?.join("source.bin");
        crate::library::ordinary(&file, false)
            .map_err(|_| "Source copy missing. Repair with the identical original file.")?;
        if fs::metadata(&file)
            .map_err(|_| "Source copy unavailable")?
            .len()
            > MAX_BYTES as u64
        {
            return Err("Source copy exceeds limit".into());
        }
        let bytes = fs::read(file).map_err(|_| "Source copy unavailable")?;
        bytes_valid(&bytes, &s.kind)?;
        if digest(&bytes) != s.digest {
            return Err("Source copy damaged. Repair with the identical original file.".into());
        }
        Ok(bytes)
    }
    pub fn reading_save(&mut self, mut next: Source, expected_revision: u64) -> Result<Source> {
        validate(&next)?;
        let old = self.reading_load(&next.id)?;
        if old.revision != expected_revision || next.revision != expected_revision {
            return Err("Reading annotations changed elsewhere; reopen before saving".into());
        }
        if next.title != old.title || next.kind != old.kind || next.digest != old.digest {
            return Err("Reading source identity is immutable".into());
        }
        for a in &old.annotations {
            let n = next
                .annotations
                .iter()
                .find(|n| n.id == a.id)
                .ok_or("Delete annotations reversibly instead of removing their records")?;
            if (a.page, a.start, a.end, &a.quote) != (n.page, n.start, n.end, &n.quote) {
                return Err("Passage anchors are immutable".into());
            }
        }
        next.revision = old
            .revision
            .checked_add(1)
            .ok_or("Reading revision exhausted")?;
        let data = serde_json::to_vec_pretty(&next).map_err(|_| "Invalid reading record")?;
        if data.len() > 2 * 1024 * 1024 {
            return Err("Reading record exceeds limit".into());
        }
        atomic_write(&self.reading_dir(&next.id)?.join("record.json"), &data)?;
        Ok(next)
    }
    pub fn reading_repair(&mut self, id: &str, bytes: Vec<u8>) -> Result<()> {
        let s = self.reading_load(id)?;
        bytes_valid(&bytes, &s.kind)?;
        if digest(&bytes) != s.digest {
            return Err(
                "Repair requires the byte-identical original; annotations were preserved".into(),
            );
        }
        let file = self.reading_dir(id)?.join("source.bin");
        if file.exists() {
            crate::library::ordinary(&file, false)?;
        }
        atomic_write(&file, &bytes)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn complete_backup_contains_reading_copies_without_indexing_annotations() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("workspace");
        let mut store = Store::open(&root).unwrap();
        let source = store
            .reading_import(
                "Generated source".into(),
                "pdf".into(),
                b"%PDF-1.4 inert generated backup source".to_vec(),
            )
            .unwrap();
        let mut next = source.clone();
        next.annotations.push(Annotation {
            id: uuid::Uuid::new_v4().to_string(),
            page: 1,
            start: 0,
            end: 5,
            quote: "Hello".into(),
            comment: "UnindexedReadingAnnotationSentinel".into(),
            deleted: false,
            citations: vec![],
        });
        let saved = store.reading_save(next, source.revision).unwrap();
        store.rebuild_index().unwrap();
        assert!(store.search_notes("Generated source").unwrap().is_empty());
        assert!(store
            .search_notes("UnindexedReadingAnnotationSentinel")
            .unwrap()
            .is_empty());
        let backup = temp.path().join("generated.noted-backup");
        store.create_backup(&backup).unwrap();
        let inspected = crate::backup::inspect_backup(&backup).unwrap();
        let restored = temp.path().join("restored");
        crate::backup::restore_backup(&backup, &restored, &inspected.digest).unwrap();
        let copy = Store::open(&restored).unwrap();
        assert_eq!(
            copy.reading_load(&source.id).unwrap().annotations,
            saved.annotations
        );
        assert_eq!(
            copy.reading_bytes(&source.id).unwrap(),
            store.reading_bytes(&source.id).unwrap()
        );
    }
    #[test]
    fn copies_anchor_edits_restore_restart_and_repair() {
        let t = tempfile::tempdir().unwrap();
        let original = b"%PDF-1.4 generated inert test source".to_vec();
        let mut store = Store::open(t.path()).unwrap();
        let s = store
            .reading_import("Generated".into(), "pdf".into(), original.clone())
            .unwrap();
        assert_eq!(store.reading_bytes(&s.id).unwrap(), original);
        assert!(store.reading_list().unwrap()[0].copy_present);
        let mut edit = s.clone();
        edit.annotations.push(Annotation {
            id: uuid::Uuid::new_v4().to_string(),
            page: 1,
            start: 0,
            end: 5,
            quote: "Hello".into(),
            comment: "Local comment".into(),
            deleted: false,
            citations: vec![],
        });
        let mut saved = store.reading_save(edit.clone(), s.revision).unwrap();
        assert!(store.reading_save(edit, s.revision).is_err());
        saved.annotations[0].deleted = true;
        let rev = saved.revision;
        saved = store.reading_save(saved, rev).unwrap();
        saved.annotations[0].deleted = false;
        saved.annotations[0].comment = "Edited".into();
        saved.position = 2;
        let rev = saved.revision;
        let saved = store.reading_save(saved, rev).unwrap();
        drop(store);
        let mut store = Store::open(t.path()).unwrap();
        assert_eq!(
            store.reading_load(&s.id).unwrap().annotations,
            saved.annotations
        );
        fs::remove_file(store.reading_dir(&s.id).unwrap().join("source.bin")).unwrap();
        assert!(store.reading_bytes(&s.id).is_err());
        let summary = store.reading_list().unwrap();
        assert_eq!(summary[0].kind, "pdf");
        assert_eq!(summary[0].position, 2);
        assert!(!summary[0].copy_present);
        assert!(store
            .reading_repair(&s.id, b"%PDF-wrong original".to_vec())
            .is_err());
        store.reading_repair(&s.id, original.clone()).unwrap();
        assert!(store.reading_list().unwrap()[0].copy_present);
        assert_eq!(store.reading_bytes(&s.id).unwrap(), original);
        assert!(store.reading_load("../escape").is_err());
        let mut bad = saved.clone();
        bad.annotations[0].start = 1;
        assert!(store.reading_save(bad, saved.revision).is_err());
        assert_eq!(store.reading_list().unwrap().len(), 1);
    }
}
