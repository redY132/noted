//! Convert Logseq's outline containers to ordinary, indented blocks.
use crate::store::Store;
use serde_json::{json, Value};

/// File graphs encode outline rows as Markdown bullets. In SQLite imports the
/// graph adapter gives each source row an item-logseq-* ID; explicit Markdown
/// lists inside its body and bullets added later have other IDs.
pub fn convert(node: &mut Value, graph_rows_only: bool) -> usize {
    let is_list = node["type"] == "bulletList";
    let Some(children) = node.get_mut("content").and_then(Value::as_array_mut) else {
        return 0;
    };
    let mut count = 0;
    for child in children.iter_mut() {
        count += convert(child, graph_rows_only);
    }
    if !is_list {
        return count;
    }
    let is_outline_item = |item: &Value| {
        item["type"] == "listItem"
            && (!graph_rows_only
                || item
                    .pointer("/attrs/id")
                    .and_then(Value::as_str)
                    .is_some_and(|id| id.starts_with("item-logseq-")))
    };
    if !children.iter().any(is_outline_item) {
        return count;
    }
    let mut result = Vec::new();
    let mut regular_items = Vec::new();
    let keep_regular = |result: &mut Vec<Value>, items: &mut Vec<Value>| {
        if !items.is_empty() {
            result.push(
                json!({"type":"bulletList","attrs":{"id":uuid::Uuid::new_v4().to_string()},
                "content":std::mem::take(items)}),
            );
        }
    };
    for mut item in std::mem::take(children) {
        if is_outline_item(&item) {
            keep_regular(&mut result, &mut regular_items);
            item["type"] = json!("indentGroup");
            item["attrs"]["inset"] = json!(true);
            result.push(item);
            count += 1;
        } else {
            regular_items.push(item);
        }
    }
    keep_regular(&mut result, &mut regular_items);
    *children = result;
    node["type"] = json!("indentGroup");
    if let Some(attrs) = node.get_mut("attrs").and_then(Value::as_object_mut) {
        attrs.remove("hideBullets");
    }
    count
}

impl Store {
    /// One revision-checked save per note. A rerun skips already converted rows.
    pub fn convert_logseq_batch(&mut self, batch: &str, apply: bool) -> Result<Value, String> {
        let report = self
            .migration_reports()?
            .into_iter()
            .find(|report| report.batch_id == batch && report.profile == "logseq-sqlite-private")
            .ok_or("LOGSEQ_BATCH_NOT_FOUND")?;
        let mut changed = 0;
        let mut rows = 0;
        let mut trashed = 0;
        for entry in &report.notes {
            if !self.path("notes", &entry.id)?.is_file()
                && self.root.join("trash").is_dir()
                && self.path("trash", &entry.id)?.is_file()
            {
                trashed += 1;
                continue;
            }
            let mut note = self.load_note(&entry.id)?;
            let before = if let Some(document) = note.document.as_mut() {
                let objects = document["objects"]
                    .as_object_mut()
                    .ok_or("INVALID_DOCUMENT")?;
                let mut count = 0;
                for object in objects.values_mut().filter(|o| o["kind"] == "richText") {
                    count += convert(&mut object["content"], true);
                }
                if count > 0 {
                    note.content = crate::document::project(document)?;
                }
                count
            } else {
                convert(&mut note.content, true)
            };
            if before == 0 {
                continue;
            }
            self.validate(&note)?;
            if apply {
                let revision = note.revision;
                let expected = note.content.clone();
                let saved = self.save_note(note, revision)?;
                if self.load_note(&saved.id)?.content != expected {
                    return Err("CONVERSION_VERIFY_FAILED".into());
                }
            }
            changed += 1;
            rows += before;
        }
        Ok(
            json!({"notes":report.notes.len(),"changed":changed,"rows":rows,"trashed":trashed,"applied":apply}),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flattens_only_outline_bullets_and_preserves_authored_lists() {
        let item = |id: &str, content: Vec<Value>| json!({"type":"listItem","attrs":{"id":id},"content":content});
        let p = |s: &str| json!({"type":"paragraph","content":[{"type":"text","text":s}]});
        let ordered = json!({"type":"orderedList","attrs":{"start":3,"type":"a"},"content":[item("letter",vec![p("third")])]});
        let task = json!({"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":true},"content":[p("done")]}]});
        let fresh = item("new-editor-id", vec![p("new bullet")]);
        let nested = json!({"type":"bulletList","attrs":{"id":"nested"},"content":[item("item-logseq-inner",vec![p("child")])]});
        let mut list = json!({"type":"bulletList","attrs":{"id":"page","hideBullets":true},"content":[
            item("item-logseq-outer",vec![p("parent"),nested,ordered.clone(),task.clone()]),fresh.clone()
        ]});
        assert_eq!(convert(&mut list, true), 2);
        assert_eq!(list["type"], "indentGroup");
        assert_eq!(list["attrs"], json!({"id":"page"}));
        let row = &list["content"][0];
        assert_eq!(row["attrs"], json!({"id":"item-logseq-outer","inset":true}));
        assert_eq!(row["content"][1]["content"][0]["attrs"]["inset"], true);
        assert_eq!(row["content"][2], ordered);
        assert_eq!(row["content"][3], task);
        assert_eq!(list["content"][1]["type"], "bulletList");
        assert_eq!(list["content"][1]["content"][0], fresh);
        let saved = list.clone();
        assert_eq!(convert(&mut list, true), 0);
        assert_eq!(list, saved);
        assert_eq!(convert(&mut list, false), 1);
    }
}
