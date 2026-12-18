//! Resolve a device-local journal day without reading or rewriting past journal bodies.
use crate::{
    migration::NotePreview,
    store::{Note, NoteSummary, Store},
};
use chrono::{Datelike, NaiveDate};
use rusqlite::{params, OptionalExtension};

type Result<T> = std::result::Result<T, String>;

#[derive(Clone, Copy)]
enum Style {
    Ordinal,
    Date(&'static str),
}

impl Style {
    fn title(self, day: NaiveDate) -> String {
        match self {
            Self::Date(pattern) => day.format(pattern).to_string(),
            Self::Ordinal => {
                let suffix = match day.day() {
                    1 | 21 | 31 => "st",
                    2 | 22 => "nd",
                    3 | 23 => "rd",
                    _ => "th",
                };
                format!("{}{suffix}, {}", day.format("%b %-d"), day.year())
            }
        }
    }

    fn parse(title: &str) -> Option<(NaiveDate, Self)> {
        // Round-trip each supported spelling. A title merely containing a date isn't a journal.
        if let Some((left, year)) = title.split_once(", ") {
            if let Some(stem) = ["st", "nd", "rd", "th"]
                .iter()
                .find_map(|s| left.strip_suffix(s))
            {
                if let Ok(day) = NaiveDate::parse_from_str(&format!("{stem}, {year}"), "%b %d, %Y")
                {
                    if Self::Ordinal.title(day) == title {
                        return Some((day, Self::Ordinal));
                    }
                }
            }
        }
        for pattern in ["%A, %-d %B %Y", "%Y_%m_%d", "%Y-%m-%d"] {
            if let Ok(day) = NaiveDate::parse_from_str(title, pattern) {
                let style = Self::Date(pattern);
                if style.title(day) == title {
                    return Some((day, style));
                }
            }
        }
        None
    }
}

fn calendar_day(s: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(s, "%Y-%m-%d")
        .ok()
        .filter(|d| d.to_string() == s)
}

pub(crate) struct Journal {
    id: String,
    day: NaiveDate,
    style: Style,
}

impl Journal {
    fn imported(profile: &str, note: NotePreview) -> Option<Self> {
        let (day, style) = match profile {
            "logseq-sqlite-private" => {
                let title = Style::parse(&note.title);
                let tagged = note
                    .tags
                    .iter()
                    .find_map(|t| calendar_day(t.strip_prefix("daily:")?));
                // Older SQLite imports retained only the original journal title.
                match tagged {
                    Some(day) => (day, title.map_or(Style::Ordinal, |(_, style)| style)),
                    None => title?,
                }
            }
            "logseq" => {
                let path = std::path::Path::new(&note.source);
                if path.parent()? != std::path::Path::new("journals") {
                    return None;
                }
                Style::parse(path.file_stem()?.to_str()?)?
            }
            _ => return None,
        };
        Some(Self {
            id: note.id,
            day,
            style,
        })
    }
}

impl Store {
    fn journal_for(&mut self, day: NaiveDate) -> Result<Option<(NoteSummary, Style, bool)>> {
        // Cache immutable provenance only. Resolve the live folder and Trash status on every visit.
        if self.journals.is_none() {
            let mut journals = Vec::new();
            for report in self.migration_reports()? {
                journals.extend(
                    report
                        .notes
                        .into_iter()
                        .filter_map(|n| Journal::imported(&report.profile, n)),
                );
            }
            journals.sort_unstable_by(|a, b| (a.day, &a.id).cmp(&(b.day, &b.id)));
            self.journals = Some(journals);
        }
        let journals = self.journals.as_deref().unwrap_or_default();
        let pivot = journals.partition_point(|j| j.day <= day);
        for entry in journals[..pivot].iter().rev().chain(&journals[pivot..]) {
            if let Some(note) = self.summary_for(&entry.id)? {
                return Ok(Some((note, entry.style, entry.day == day)));
            }
        }
        Ok(None)
    }

    /// Runs under the same writer lock as create/save. A second click sees the fully tagged note.
    pub fn open_daily_note(&mut self, date: &str, local_title: String) -> Result<(Note, bool)> {
        if self.status().indexing {
            return Err("Notes are still being indexed. Try opening today’s note again when indexing completes.".into());
        }
        let day = calendar_day(date).ok_or("Invalid daily note date")?;
        let tags = vec!["daily".to_string(), format!("daily:{day}")];
        let journal = self.journal_for(day)?;
        if let Some((entry, _, true)) = &journal {
            return Ok((self.load_note(&entry.id)?, false));
        }
        let tagged: Option<String> = self
            .db
            .query_row(
                "SELECT n.id FROM note_tags t JOIN notes n ON n.id=t.note_id
             WHERE t.tag=?1 ORDER BY json_extract(n.summary,'$.updatedAt') DESC,n.id LIMIT 1",
                [&tags[1]],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        if let Some((entry, style, _)) = journal {
            let title = style.title(day);
            // Untagged continuations written by hand belong to this journal only.
            let matching: Option<String> = self
                .db
                .query_row(
                    "SELECT id FROM notes WHERE json_extract(summary,'$.folderId') IS ?1
                 AND json_extract(summary,'$.title')=?2
                 ORDER BY json_extract(summary,'$.updatedAt') DESC,id LIMIT 1",
                    params![entry.folder_id, title],
                    |row| row.get(0),
                )
                .optional()
                .map_err(|e| e.to_string())?;
            if let Some(id) = matching {
                return Ok((self.load_note(&id)?, false));
            }
            if let Some(id) = tagged {
                let mut note = self.load_note(&id)?;
                if note.folder_id == entry.folder_id
                    && note.title == local_title
                    && note.tags == tags
                    && self.untouched_daily_stub(&note)?
                {
                    note.title = title;
                    note.presentation.schema_id = "outline".into();
                    return self.save_note(note, 2).map(|n| (n, true));
                }
                return Ok((note, false));
            }
            return self
                .create_with_metadata(title, entry.folder_id, tags, "outline")
                .map(|n| (n, true));
        }
        if let Some(id) = tagged {
            return Ok((self.load_note(&id)?, false));
        }
        let folder = match self
            .list_folders()?
            .into_iter()
            .find(|f| f.parent_id.is_none() && f.name == "Daily notes")
        {
            Some(folder) => folder,
            None => self.create_folder("Daily notes".into(), None)?,
        };
        self.create_with_metadata(local_title, Some(folder.id), tags, "default")
            .map(|n| (n, true))
    }

    fn untouched_daily_stub(&self, note: &Note) -> Result<bool> {
        // The old button first created an empty v1 note, then saved just its two tags.
        if note.format_version != 1
            || note.revision != 2
            || note.presentation.schema_id != "default"
        {
            return Ok(false);
        }
        let Some(id) = note.content["content"][0]["attrs"]["id"].as_str() else {
            return Ok(false);
        };
        if note.content
            != serde_json::json!({"type":"doc","content":[{"type":"paragraph","attrs":{"id":id}}]})
        {
            return Ok(false);
        }
        Ok(self.previous_note(&note.id)?.is_some_and(|first| {
            first.revision == 1
                && first.tags.is_empty()
                && first.title == note.title
                && first.folder_id == note.folder_id
                && first.content == note.content
                && first.presentation.schema_id == "default"
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai_privacy;
    use serde_json::json;
    use std::fs;
    use uuid::Uuid;

    const LOCAL: &str = "Friday, December 18, 2026";

    fn record_import(s: &Store, profile: &str, notes: &[&Note]) {
        let batch = Uuid::new_v4().to_string();
        let dir = s.root.join("imports").join(&batch);
        fs::create_dir_all(&dir).unwrap();
        let entries: Vec<_> = notes
            .iter()
            .map(|n| {
                json!({
                    "source":format!("journals/{}.md",n.title),"folder":"Original folder",
                    "id":n.id,"title":n.title,"tags":n.tags
                })
            })
            .collect();
        let report = json!({
            "formatVersion":1,"profile":profile,"batchId":batch,"notes":entries,
            "sourceRoot":"","sourceDigest":"","createdAt":"2026-12-01T00:00:00Z",
            "issues":[],"files":[],"folders":1,"excluded":[],"assets":0,"warnings":0,"blockers":0
        });
        fs::write(
            dir.join("report.json"),
            serde_json::to_vec(&report).unwrap(),
        )
        .unwrap();
    }

    fn fixture() -> (tempfile::TempDir, Store, Note) {
        let temp = tempfile::tempdir().unwrap();
        let mut s = Store::open(temp.path()).unwrap();
        let f = s.create_folder("Daily notes".into(), None).unwrap();
        let first = s.create_note("Dec 5th, 2026".into(), Some(f.id)).unwrap();
        record_import(&s, "logseq-sqlite-private", &[&first]);
        (temp, s, first)
    }

    fn old_button(s: &mut Store, first: &Note) -> Note {
        let mut note = s
            .create_note(LOCAL.into(), first.folder_id.clone())
            .unwrap();
        note.tags = vec!["daily".into(), "daily:2026-12-18".into()];
        s.save_note(note, 1).unwrap()
    }

    #[test]
    fn continues_legacy_journal_after_move_and_rename_and_reuses_day_after_restart() {
        let (tmp, mut s, mut first) = fixture();
        let (original, changed) = s.open_daily_note("2026-12-05", LOCAL.into()).unwrap();
        assert!(!changed);
        assert_eq!(original.revision_token, first.revision_token);
        let f = s
            .create_folder("Journal".into(), first.folder_id.clone())
            .unwrap();
        first.folder_id = Some(f.id.clone());
        first.title = "Renamed".into();
        let first = s.save_note(first, 1).unwrap();
        ai_privacy::deny_batch(&s.root, [], [f.id.clone()]).unwrap();
        let (new, changed) = s.open_daily_note("2026-12-18", LOCAL.into()).unwrap();
        assert!(changed);
        assert_eq!(new.folder_id, first.folder_id);
        assert_eq!(new.title, "Dec 18th, 2026");
        assert_eq!(new.presentation.schema_id, "outline");
        assert_eq!(new.tags, ["daily", "daily:2026-12-18"]);
        assert_eq!(new.revision, 1);
        assert!(ai_privacy::ensure_note(&s.root, &new.id).is_err());
        assert_eq!(
            s.load_note(&first.id).unwrap().revision_token,
            first.revision_token
        );
        drop(s);
        let mut s = Store::open(tmp.path()).unwrap();
        let (again, changed) = s.open_daily_note("2026-12-18", LOCAL.into()).unwrap();
        assert!(!changed);
        assert_eq!(again.revision_token, new.revision_token);
        assert_eq!(
            s.open_daily_note("2026-12-05", LOCAL.into()).unwrap().0.id,
            first.id
        );
        assert_eq!(s.list_notes().unwrap().len(), 2);
    }

    #[test]
    fn continues_unmodified_old_button_stub_once_but_never_restyles_an_edited_note() {
        let (_tmp, mut s, first) = fixture();
        let stub = old_button(&mut s, &first);
        let (next, changed) = s.open_daily_note("2026-12-18", LOCAL.into()).unwrap();
        assert!(changed);
        assert_eq!(next.id, stub.id);
        assert_eq!(next.content, stub.content);
        assert_eq!(next.title, "Dec 18th, 2026");
        assert_eq!(next.presentation.schema_id, "outline");
        assert_eq!(s.previous_note(&stub.id).unwrap().unwrap().title, LOCAL);
        assert!(!s.open_daily_note("2026-12-18", LOCAL.into()).unwrap().1);
        s.trash_note(&next.id, next.revision, &next.revision_token)
            .unwrap();
        let mut edited = old_button(&mut s, &first);
        edited.content["content"][0]["content"] = json!([{"type":"text","text":"Keep my writing"}]);
        let edited = s.save_note(edited, 2).unwrap();
        let (again, changed) = s.open_daily_note("2026-12-18", LOCAL.into()).unwrap();
        assert!(!changed);
        assert_eq!(again.revision_token, edited.revision_token);
    }

    #[test]
    fn untagged_continuation_wins_over_empty_duplicate_only_in_its_own_journal() {
        let (_tmp, mut s, first) = fixture();
        let day = "Dec 18th, 2026";
        let matching = s.create_note(day.into(), first.folder_id.clone()).unwrap();
        s.create_note(day.into(), None).unwrap();
        let blank = old_button(&mut s, &first);
        let (again, changed) = s.open_daily_note("2026-12-18", LOCAL.into()).unwrap();
        assert!(!changed);
        assert_eq!(again.id, matching.id);
        assert_eq!(
            s.load_note(&blank.id).unwrap().revision_token,
            blank.revision_token
        );
    }

    #[test]
    fn tagged_logseq_dates_override_custom_titles_and_skip_trash() {
        let (_tmp, mut s, first) = fixture();
        let custom = s
            .create_with_metadata(
                "My journal".into(),
                first.folder_id.clone(),
                vec!["daily".into(), "daily:2026-12-18".into()],
                "outline",
            )
            .unwrap();
        record_import(&s, "logseq-sqlite-private", &[&custom]);
        assert_eq!(
            s.open_daily_note("2026-12-18", LOCAL.into()).unwrap().0.id,
            custom.id
        );
        s.trash_note(&custom.id, custom.revision, &custom.revision_token)
            .unwrap();
        assert_eq!(
            s.open_daily_note("2026-12-18", LOCAL.into())
                .unwrap()
                .0
                .title,
            "Dec 18th, 2026"
        );
    }

    #[test]
    fn file_graph_follows_journal_filenames_even_with_a_custom_page_title() {
        let tmp = tempfile::tempdir().unwrap();
        let mut s = Store::open(tmp.path()).unwrap();
        let folder = s.create_folder("journals".into(), None).unwrap();
        let note = s.create_note("2026_12_05".into(), Some(folder.id)).unwrap();
        record_import(&s, "logseq", &[&note]);
        let mut renamed = note.clone();
        renamed.title = "Saturday".into();
        s.save_note(renamed, 1).unwrap();
        let new = s.open_daily_note("2026-12-18", LOCAL.into()).unwrap().0;
        assert_eq!(new.title, "2026_12_18");
        assert_eq!(new.folder_id, note.folder_id);
        assert_eq!(s.list_folders().unwrap().len(), 1);
    }

    #[test]
    fn non_logseq_dates_do_not_hijack_daily_notes_or_create_during_indexing() {
        let tmp = tempfile::tempdir().unwrap();
        let mut s = Store::open(tmp.path()).unwrap();
        let other = s.create_note("Dec 18th, 2026".into(), None).unwrap();
        record_import(&s, "obsidian", &[&other]);
        s.start_reconcile().unwrap();
        assert!(s.open_daily_note("2026-12-18", LOCAL.into()).is_err());
        s.rebuild_index().unwrap();
        assert!(s.open_daily_note("2026-02-29", LOCAL.into()).is_err());
        assert!(s.list_folders().unwrap().is_empty());
        let (new, _) = s.open_daily_note("2026-12-18", LOCAL.into()).unwrap();
        assert_eq!(new.title, LOCAL);
        assert_eq!(new.presentation.schema_id, "default");
        assert_eq!(s.list_folders().unwrap()[0].name, "Daily notes");
        assert_eq!(
            s.open_daily_note("2026-12-18", LOCAL.into()).unwrap().0.id,
            new.id
        );
    }

    #[test]
    fn supported_spellings_round_trip_and_reject_invalid_dates() {
        for text in [
            "Feb 29th, 2024",
            "Jan 1st, 2027",
            "Feb 2nd, 2025",
            "Mar 3rd, 2025",
            "Nov 11th, 2026",
            "Nov 12th, 2026",
            "Nov 13th, 2026",
            "Dec 21st, 2026",
            "Dec 22nd, 2026",
            "Dec 23rd, 2026",
            "Dec 31st, 2026",
            "Saturday, 5 December 2026",
            "2026-12-05",
            "2026_12_05",
        ] {
            let (day, style) = Style::parse(text).unwrap_or_else(|| panic!("{text}"));
            assert_eq!(style.title(day), text);
        }
        for text in [
            "Dec 11st, 2026",
            "Feb 29th, 2025",
            "Feb 2nd, 2025 memo",
            "2026_02_30",
            "é日, 2026",
        ] {
            assert!(Style::parse(text).is_none());
        }
    }
}
