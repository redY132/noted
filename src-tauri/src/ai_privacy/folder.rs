use super::{bounded, ordinary, valid_id, write, Gate, Policy, Result, Store, INVALID};
use crate::agent::Access;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
use std::fs;

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FolderPrivacy {
    pub folder_id: String,
    pub private: bool,
    pub private_ancestor: Option<String>,
    pub subfolders: usize,
    pub private_subfolders: usize,
    pub notes: usize,
    pub private_notes: usize,
    pub nested_notes: usize,
    pub nested_private_notes: usize,
    pub revision: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PrivacyChange {
    pub folder_id: String,
    pub revision: String,
    pub private: bool,
    pub include_subfolders: bool,
    pub include_notes: bool,
}

struct Snapshot {
    info: FolderPrivacy,
    policy: Policy,
    access: Access,
    folders: BTreeMap<String, bool>,
    notes: BTreeMap<String, String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NoteLocation {
    id: String,
    folder_id: Option<String>,
}

impl Store {
    pub fn folder_privacy(&self, id: &str) -> Result<FolderPrivacy> {
        Ok(self.privacy_snapshot(id)?.info)
    }

    fn privacy_snapshot(&self, id: &str) -> Result<Snapshot> {
        valid_id(id)?;
        let gate = Gate::load(&self.root)?;
        let access = self.agent_access()?;
        let all = self.list_folders()?;
        let by_id: BTreeMap<_, _> = all.iter().map(|f| (f.id.as_str(), f)).collect();
        let folder = by_id.get(id).ok_or("Folder no longer exists.")?;
        let mut parent = folder.parent_id.as_deref();
        let mut ancestor = None;
        while let Some(p) = parent {
            if gate.policy.folder_ids.contains(p) {
                ancestor = Some(p.to_owned());
            }
            parent = by_id[p].parent_id.as_deref();
        }
        let mut folders = BTreeMap::new();
        for f in &all {
            let mut cursor = Some(f.id.as_str());
            let mut private = ancestor.is_some();
            while let Some(current) = cursor {
                private |= gate.policy.folder_ids.contains(current);
                if current == id {
                    folders.insert(f.id.clone(), private);
                    break;
                }
                cursor = by_id[current].parent_id.as_deref();
            }
        }
        let mut info = FolderPrivacy {
            folder_id: id.to_owned(),
            private: folders[id],
            private_ancestor: ancestor,
            subfolders: folders.len() - 1,
            private_subfolders: folders
                .iter()
                .filter(|(k, v)| k.as_str() != id && **v)
                .count(),
            notes: 0,
            private_notes: 0,
            nested_notes: 0,
            nested_private_notes: 0,
            revision: String::new(),
        };
        // A disposable or partially reconciled index cannot authorize a release.
        let dir = self.root.join("notes");
        ordinary(&dir, true)?;
        let mut notes = BTreeMap::new();
        let mut revisions = BTreeMap::new();
        for entry in fs::read_dir(dir).map_err(|_| INVALID)? {
            let path = entry.map_err(|_| INVALID)?.path();
            if path.extension().and_then(|s| s.to_str()) != Some("json") {
                continue;
            }
            let bytes = bounded(&path, 8 * 1024 * 1024)?;
            let note: NoteLocation = serde_json::from_slice(&bytes).map_err(|_| INVALID)?;
            valid_id(&note.id)?;
            if path.file_stem().and_then(|s| s.to_str()) != Some(&note.id) {
                return Err(INVALID.into());
            }
            let Some(owner) = note.folder_id else {
                continue;
            };
            let Some(&private) = folders.get(&owner) else {
                continue;
            };
            let protected = private || gate.policy.note_ids.contains(&note.id);
            if owner == id {
                info.notes += 1;
                info.private_notes += usize::from(protected);
            } else {
                info.nested_notes += 1;
                info.nested_private_notes += usize::from(protected);
            }
            revisions.insert(note.id.clone(), format!("{:x}", Sha256::digest(bytes)));
            notes.insert(note.id, owner);
        }
        let snapshot = serde_json::to_vec(&(id, &all, &access, gate.signature(), revisions))
            .map_err(|_| INVALID)?;
        info.revision = format!("{:x}", Sha256::digest(snapshot));
        Ok(Snapshot {
            info,
            policy: gate.policy,
            access,
            folders,
            notes,
        })
    }

    pub fn set_folder_privacy(&mut self, change: PrivacyChange) -> Result<()> {
        let Snapshot {
            info,
            mut policy,
            mut access,
            folders,
            notes,
        } = self.privacy_snapshot(&change.folder_id)?;
        if info.revision != change.revision {
            return Err(
                "Folder contents or permissions changed. Reopen Privacy to review them.".into(),
            );
        }
        if info.private_ancestor.is_some() {
            return Err("Change the private parent folder first.".into());
        }
        if change.private && !(change.include_notes && change.include_subfolders) {
            return Err("Making a folder private protects all its notes and subfolders.".into());
        }
        let mut revoke = BTreeSet::new();
        let mut affected = BTreeSet::new();
        for (id, &private) in &folders {
            let selected = *id == change.folder_id || change.include_subfolders;
            if change.private || (info.private && !selected) {
                // A child previously covered only by its parent must stay private.
                policy.folder_ids.insert(id.clone());
            } else if selected {
                policy.folder_ids.remove(id);
            }
            if change.private || (selected && private) {
                revoke.insert(id.clone());
            }
        }
        for (id, owner) in notes {
            let protected = folders[&owner] || policy.note_ids.contains(&id);
            let release =
                change.include_notes && (owner == change.folder_id || change.include_subfolders);
            if change.private
                || (protected && !release && folders[&owner] && !policy.folder_ids.contains(&owner))
            {
                policy.note_ids.insert(id.clone());
            } else if protected && release {
                policy.note_ids.remove(&id);
                revoke.insert(owner);
            }
            if change.private || (protected && release) {
                affected.insert(id);
            }
        }
        if policy.note_ids.len() > 100000 || policy.folder_ids.len() > 20000 {
            return Err("This change exceeds the workspace privacy limit.".into());
        }
        // Revoke first. Interruption must never reactivate an old grant or request.
        let original = access.folder_ids.len();
        access.folder_ids.retain(|id| !revoke.contains(id));
        if access.folder_ids.len() != original {
            self.write_agent_access(&access)?;
        }
        self.expire_private_requests(&affected, &policy)?;
        write(&self.root, &policy)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai_privacy::{deny_batch, ensure_note, DENIED};
    use serde_json::json;

    fn change(
        store: &Store,
        folder: &str,
        private: bool,
        children: bool,
        notes: bool,
    ) -> PrivacyChange {
        PrivacyChange {
            folder_id: folder.into(),
            revision: store.folder_privacy(folder).unwrap().revision,
            private,
            include_subfolders: children,
            include_notes: notes,
        }
    }

    #[test]
    fn release_scopes_are_independent_and_never_grant_agent_access() {
        for children in [false, true] {
            for notes in [false, true] {
                let temp = tempfile::tempdir().unwrap();
                let mut s = Store::open(temp.path()).unwrap();
                let root = s.create_folder("Courses".into(), None).unwrap();
                let child = s
                    .create_folder("Lab".into(), Some(root.id.clone()))
                    .unwrap();
                let nested = s
                    .create_folder("Week 1".into(), Some(child.id.clone()))
                    .unwrap();
                let direct = s
                    .create_note("Direct".into(), Some(root.id.clone()))
                    .unwrap();
                let deep = s
                    .create_note("Nested".into(), Some(nested.id.clone()))
                    .unwrap();
                let other = s.create_note("Unrelated".into(), None).unwrap();
                let trashed = s
                    .create_note("Trash".into(), Some(root.id.clone()))
                    .unwrap();
                s.trash_note(&trashed.id, trashed.revision, &trashed.revision_token)
                    .unwrap();
                deny_batch(
                    &s.root,
                    [direct.id.clone(), other.id.clone(), trashed.id.clone()],
                    [root.id.clone(), child.id.clone()],
                )
                .unwrap();
                let before = s.folder_privacy(&root.id).unwrap();
                assert_eq!(
                    (
                        before.private_subfolders,
                        before.private_notes,
                        before.nested_private_notes
                    ),
                    (2, 1, 1)
                );
                let edit = change(&s, &root.id, false, children, notes);
                s.set_folder_privacy(edit).unwrap();
                let gate = Gate::load(&s.root).unwrap();
                assert!(gate.allows_folder(Some(&root.id)).unwrap());
                for f in [&nested, &child] {
                    assert_eq!(gate.allows_folder(Some(&f.id)).unwrap(), children);
                }
                assert_eq!(gate.allows_note(&direct.id).unwrap(), notes);
                assert_eq!(gate.allows_note(&deep.id).unwrap(), children && notes);
                assert!(!gate.allows_note(&other.id).unwrap());
                assert!(!gate.allows_note(&trashed.id).unwrap());
                assert_eq!(
                    s.load_note(&direct.id).unwrap().revision_token,
                    direct.revision_token
                );
                assert!(s.agent_access().unwrap().folder_ids.is_empty());
                assert!(!s.agent_access().unwrap().enabled);
                let later = change(&s, &root.id, false, true, true);
                s.set_folder_privacy(later).unwrap();
                assert!(ensure_note(&s.root, &deep.id).is_ok());
                assert!(ensure_note(&s.root, &direct.id).is_ok());
            }
        }
    }

    #[test]
    fn switching_back_to_private_revokes_grants_and_pending_requests_across_reopen() {
        let temp = tempfile::tempdir().unwrap();
        let mut s = Store::open(temp.path()).unwrap();
        let root = s.create_folder("Courses".into(), None).unwrap();
        let other = s.create_folder("Other".into(), None).unwrap();
        let child = s
            .create_folder("Labs".into(), Some(root.id.clone()))
            .unwrap();
        let n = s
            .create_note("Quiz".into(), Some(child.id.clone()))
            .unwrap();
        let access = Access {
            enabled: true,
            allow_hosted: true,
            folder_ids: vec![root.id.clone(), child.id.clone(), other.id.clone()],
        };
        s.set_agent_access(access.clone()).unwrap();
        let request = s.create_formatting_request(&n.id, "Style".into()).unwrap();
        let edit = change(&s, &root.id, true, true, true);
        s.set_folder_privacy(edit).unwrap();
        assert_eq!(ensure_note(&s.root, &n.id).unwrap_err(), DENIED);
        assert_eq!(s.agent_access().unwrap().folder_ids, [other.id.clone()]);
        let new = s
            .create_note("New quiz".into(), Some(child.id.clone()))
            .unwrap();
        assert_eq!(ensure_note(&s.root, &new.id).unwrap_err(), DENIED);
        let blocked = change(&s, &child.id, false, true, true);
        assert!(s.set_folder_privacy(blocked).is_err());
        s.write_agent_access(&access).unwrap();
        let release = change(&s, &root.id, false, true, true);
        s.set_folder_privacy(release).unwrap();
        drop(s);
        let s = Store::open(temp.path()).unwrap();
        assert!(ensure_note(&s.root, &n.id).is_ok());
        assert!(crate::agent::request(&s.root, &request.id).is_err());
        let a = s.agent_access().unwrap();
        assert!(a.allow_hosted && a.enabled);
        assert_eq!(a.folder_ids, [other.id]);
        assert!(crate::agent::call(&s.root, "get_note", &json!({"id": n.id})).is_err());
        s.set_agent_access(access).unwrap();
        assert!(crate::agent::call(&s.root, "get_note", &json!({"id": n.id})).is_ok());
    }

    #[test]
    fn interrupted_release_cannot_restore_grants_or_expose_a_partial_scope() {
        let temp = tempfile::tempdir().unwrap();
        let mut store = Store::open(temp.path()).unwrap();
        let f = store.create_folder("Courses".into(), None).unwrap();
        let n = store
            .create_note("Fixture".into(), Some(f.id.clone()))
            .unwrap();
        store
            .set_agent_access(Access {
                enabled: true,
                allow_hosted: true,
                folder_ids: vec![f.id.clone()],
            })
            .unwrap();
        deny_batch(&store.root, [n.id.clone()], [f.id.clone()]).unwrap();
        let next = change(&store, &f.id, false, true, true);
        let dir = store.root.join("agent-requests");
        fs::create_dir_all(&dir).unwrap();
        let bad = dir.join("broken.json");
        fs::write(&bad, b"malformed").unwrap();
        assert!(store.set_folder_privacy(next).is_err());
        assert_eq!(ensure_note(&store.root, &n.id).unwrap_err(), DENIED);
        assert!(store.agent_access().unwrap().folder_ids.is_empty());
        fs::remove_file(bad).unwrap();
        let next = change(&store, &f.id, false, true, true);
        store.set_folder_privacy(next).unwrap();
        assert!(!Gate::load(&store.root).unwrap().has_private());
        let marker = store.root.join(super::super::LEGACY_FENCE);
        fs::write(&marker, super::super::FENCE_MAGIC).unwrap();
        drop(store);
        let store = Store::open(temp.path()).unwrap();
        assert!(ensure_note(&store.root, &n.id).is_ok());
        assert!(store.agent_access().unwrap().folder_ids.is_empty());
        fs::write(marker, b"real unfinished restore").unwrap();
        assert!(Gate::load(&store.root).is_err());
    }

    #[test]
    fn stale_preview_or_invalid_policy_cannot_release_notes() {
        let temp = tempfile::tempdir().unwrap();
        let mut s = Store::open(temp.path()).unwrap();
        let root = s.create_folder("Courses".into(), None).unwrap();
        deny_batch(&s.root, [], [root.id.clone()]).unwrap();
        let release = change(&s, &root.id, false, true, true);
        let n = s
            .create_note("Added later".into(), Some(root.id.clone()))
            .unwrap();
        assert!(s.set_folder_privacy(release).is_err());
        assert_eq!(ensure_note(&s.root, &n.id).unwrap_err(), DENIED);
        let release = change(&s, &root.id, false, true, true);
        let mut edited = n.clone();
        edited.title = "New title".into();
        s.save_note(edited, n.revision).unwrap();
        assert!(s.set_folder_privacy(release).is_err());
        let release = change(&s, &root.id, false, true, true);
        fs::write(s.root.join("ai-private.json"), b"malformed").unwrap();
        assert!(s.set_folder_privacy(release).is_err());
        assert!(s.folder_privacy(&root.id).is_err());
        assert!(s.folder_privacy("../invalid").is_err());
    }
}
