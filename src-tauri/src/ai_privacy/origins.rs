//! Saved source identities are part of the workspace, so clearing the web cache
//! or starting a different agent cannot make restricted derivatives public.
use super::{bounded, valid_id, Gate, Result, INVALID};
use crate::{
    library::{directory, ordinary},
    store::atomic_write,
};
use serde_json::Value;
use std::{
    collections::{BTreeMap, BTreeSet},
    path::Path,
};

pub(super) type Origins = BTreeMap<String, BTreeSet<String>>;
const MAX: u64 = 8 * 1024 * 1024;
pub(super) fn load(root: &Path) -> Result<Origins> {
    let study = root.join("study");
    if !study.try_exists().map_err(|_| INVALID)? {
        return Ok(Origins::new());
    }
    ordinary(&study, true).map_err(|_| INVALID)?;
    let data = study.join("sources.json");
    if !data.try_exists().map_err(|_| INVALID)? {
        if study
            .join("sources.required")
            .try_exists()
            .map_err(|_| INVALID)?
        {
            return Err(INVALID.into());
        }
        return Ok(Origins::new());
    }
    let map: Origins = serde_json::from_slice(&bounded(&data, MAX)?).map_err(|_| INVALID)?;
    for (id, parents) in &map {
        valid_id(id).map_err(|_| INVALID)?;
        for parent in parents {
            valid_id(parent).map_err(|_| INVALID)?;
        }
    }
    Ok(map)
}

pub(crate) fn record_sources(root: &Path, id: &str, sources: &Value) -> Result<()> {
    valid_id(id)?;
    let additions = sources
        .as_array()
        .ok_or("Missing source references")?
        .iter()
        .filter_map(Value::as_str)
        .filter(|p| *p != id)
        .collect::<Vec<_>>();
    if additions.is_empty() {
        return Ok(());
    }
    let mut map = load(root)?;
    let entry = map.entry(id.to_string()).or_default();
    for s in additions {
        valid_id(s)?;
        entry.insert(s.to_string());
    }
    let bytes = serde_json::to_vec(&map).map_err(|_| INVALID)?;
    if bytes.len() as u64 > MAX {
        return Err("Study source register is full".into());
    }
    let dir = directory(root, "study")?;
    atomic_write(&dir.join("sources.json"), &bytes)?;
    if !dir.join("sources.required").exists() {
        atomic_write(&dir.join("sources.required"), b"1")?;
    }
    Ok(())
}

impl Gate<'_> {
    pub(crate) fn sources_visible(&self, id: &str, folders: Option<&[String]>) -> Result<bool> {
        if !self.origins.contains_key(id) {
            return Ok(true);
        }
        let mut stack = vec![id.to_owned()];
        let mut seen = BTreeSet::new();
        seen.insert(id.to_owned());
        while let Some(target) = stack.pop() {
            let Some(sources) = self.origins.get(&target) else {
                continue;
            };
            for source in sources {
                if !seen.insert(source.clone()) {
                    continue;
                }
                if seen.len() > 4096 || self.policy.note_ids.contains(source) {
                    return Ok(false);
                }
                let p = self.root.join("notes").join(format!("{source}.json"));
                if !p.try_exists().map_err(|_| INVALID)? {
                    return Ok(false);
                }
                let note: Value =
                    serde_json::from_slice(&bounded(&p, MAX)?).map_err(|_| INVALID)?;
                if note["id"].as_str() != Some(source) {
                    return Err(INVALID.into());
                }
                let folder = note["folderId"].as_str();
                if !self.allows_folder(folder)?
                    || folders.is_some_and(|ids| !ids.iter().any(|f| Some(f.as_str()) == folder))
                {
                    return Ok(false);
                }
                stack.push(source.clone());
            }
        }
        Ok(true)
    }
}
