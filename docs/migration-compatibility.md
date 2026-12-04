# Noted migration compatibility — December 3, 2026

**Workspace details → Import from Markdown, Obsidian or Logseq** successfully published seven generated notes across two separate workspaces. Recover original imported files returned all 15 included files byte for byte. Before this patch, display math in the Obsidian fixture produced an invalid paragraph and prevented the entire vault from publishing. The Logseq file graph already published, but lost highlight styling, the requested image width, and the journal’s daily-note identity.

## Tested inputs

| Source | Format or version tested | Result and boundary |
| --- | --- | --- |
| Obsidian vault copy | UTF-8 Markdown, local attachments, JSON Canvas 1.0 subset and a YAML Base table-view definition | Dry run, import, editor navigation and recovery exercised on hand-authored fixtures. No installed source application or plugin is required. Source app binaries and individual releases were outside this test. |
| Logseq legacy file graph | UTF-8 Markdown in pages and journals, relative assets, space- and tab-indented blocks | Dry run, import and recovery exercised. A separate Org fixture verified readable source-only import with a warning. Org commands and relationships stay literal. |
| Logseq DB, standard Markdown export | Plain exported Markdown files use the Markdown folder route | Only information actually present in those files is available. Exported text cannot reconstruct omitted DB properties, timestamps or identity. |
| Logseq DataScript/Transit SQLite snapshot | Synthetic static `kvs` graph with schema 65.35 | Separate developer CLI validated and published into a disposable private workspace. It checks source and asset integrity, applies the independent AI-deny policy, and rejects repeated publication of an identical snapshot in that workspace. The version gate admits additional 65.x minors. The fixture evidence is for 65.35. |
| Live SQLite, EDN dump, DB Markdown Mirror, live sync | Outside the verified formats | The developer importer rejects SQLite sidecars and detached WAL-mode main files. Use a complete, closed, self-contained static export. A committed WAL-only row was preserved by refusing the input before any destination write. EDN and Mirror have no dedicated converter. |

## Fixture results

| Measure | Previous cloud build | Patched cloud build |
| --- | --- | --- |
| Obsidian, three notes and ten included files | Two notes validated, one blocker, zero workspaces published | Three notes published, ten originals recovered, zero blockers |
| Obsidian attachment links available from the editor | Import blocked | Five occurrences, including a two-page PDF, a CSV, a Canvas, a Base and a raster attachment link |
| Logseq, four notes and five included files | Four notes published, no native highlight or daily tag for the journal | Four notes published, five originals recovered, one native highlight and one recognized daily journal |
| Logseq image and outline | One image, requested width lost | One image at 310 px, tab-indented task remains a child of its parent |
| Final dry-run issues | Obsidian 24 warnings and one blocker. Logseq nine warnings | Obsidian 26 warnings, Logseq 11 warnings, zero blockers. Warnings identify normalization, inert behavior and archive-only content. |

## What carries over

| Feature | Verified behavior | Differences visible to the user |
| --- | --- | --- |
| Folders, pages, nested blocks | File paths become folders, lists preserve sibling order and nesting. Logseq block UUIDs can be linked across blocks. | A file graph’s physical folder layout is preserved. Automatic namespace restructuring is outside the tested mapping. |
| Properties, aliases and tags | Simple frontmatter titles, aliases and tags; Logseq page properties; simple inline hashtags and journal tags. The full metadata remains readable. | Complex types and custom schemas remain source. Unclosed frontmatter becomes a verbatim source note with a file warning. |
| Wiki and Markdown links, aliases and backlinks | Two-pass resolution, path-qualified namesakes, explicit link labels, heading and caret anchors, same-note block references, native reference index. Tests check the actual destination identity. | Missing links have file-level diagnostics. Ambiguous identities block publication. Source aliases resolve links during import. |
| Structured block IDs and embeds | A separate-line caret ID following a list targets that list. Obsidian and Logseq embeds become labelled snapshots with stable source links. | Snapshots are static and capped at 10,000 characters apiece. Opening the linked note gives access to the full content. |
| Tasks, dates and journals | Checkbox state and original Logseq task words are retained. Valid direct `journals/YYYY_MM_DD.md` and `YYYY-MM-DD.md` names map to Noted daily tags. | Custom journal dates are reported and retained as named notes. Recurrence, deadlines and scheduled dates remain source text. File timestamps and journal identity serve different purposes. |
| Formatting, callouts and tables | Headings, emphasis, simple highlights, blockquotes, task lists and GFM table structure. Foldable callout labels and body text remain visible. | Source themes, callout folding, table alignment and nested rich markup in highlights may differ. Original bytes remain available. |
| Math, code, diagrams and plugins | Math delimiters survive, including display math inside a paragraph. Fenced code, Mermaid, queries and HTML are inert. | Diagram and query engines are outside the converter. Hidden app configuration and installed plugins are excluded and listed by path. Ordinary code examples and enabled-plugin lists do not offer features. |
| Images, PDFs and other attachments | Local raster images use native byte validation. Supported Obsidian and Logseq width syntax maps into Noted’s 160–1200 px range. Resolved attachments have archive identities. Encoded spaces, Unicode names and Windows separators are exercised. | Height follows aspect ratio. Generic attachment links show recovery information. Remote images retain source URLs and text. The importer performs no fetch. |
| Canvas and Base | A real referenced Canvas offers a static board with positioned text, file, group and URL cards and labelled connections. A referenced Base offers a table of view names, types and column order. Both expose the original definition. | External content is inert. Canvas styling and edge routing, live Base queries and formulas, plugins and custom view behavior remain source. A malformed or oversized structured view retains the archived original. |
| SQLite assets and dynamic blocks | Raster fixtures are materialized and verified. A PDF fixture was linked from a private note and archived byte for byte. TXT, CSV and DOCX fixtures were linked as opaque attachments and their original bytes were verified. | Unavailable or mismatched assets block publication. `--keep-source-blocks` explicitly permits eligible dynamic or math block text to become inert code with a private report warning. A synthetic graph containing both cases was published and recovered. Other unsupported structures continue to block. |

The importer offers each optional preview only for the corresponding referenced file. Open its link and choose **Enable** or **Later**. The preference belongs to that feature and batch in the current webview profile. Opening a preview reads checksum-verified archive bytes. It creates no notes, reader-library copies or duplicates. PDF page fragments from 1 to 2000 are understood. The fixture opened at page two, navigated to page one, and opened again after enabling. CSV uses ordinary recovery.

## Limits and repeat behavior

Folder import accepts up to 30,000 directory entries, 10,000 included files, 5,000 notes, 32 directory levels, 2 MiB per text note, 32 MiB per included file and 512 MiB of source bytes. Source recovery verifies hashes before completion. The PDF preview accepts up to 16 MiB. Canvas and Base previews accept up to 2 MiB and impose additional structure limits. Malformed data produces diagnostics or an inert definition view. Existing raster pixel and byte limits still apply.

A frozen dry run verifies source hashes again before publication. Reusing a consumed preview or targeting an existing destination fails without adding notes. Choosing a different new destination explicitly creates an independent copy. SQLite repeat protection uses the digest of the static database within the target workspace. It does not merge later database revisions.

## Reproduce on synthetic data

Use the isolated branch and patch instructions in the accompanying START file. Install the locked development dependencies on the review machine. Import and preview themselves work offline. Run from the project root with Node 24, Python 3, and a current stable Rust toolchain.

```sh
npm ci
npm run build
node --test-concurrency=1 --experimental-strip-types --test src/*.test.ts
cargo test --locked --no-default-features --manifest-path src-tauri/Cargo.toml
cargo test --locked --no-default-features --manifest-path src-tauri/Cargo.toml --test migration_fidelity report_snapshot_metrics -- --nocapture
cargo build --locked --no-default-features --manifest-path src-tauri/Cargo.toml --bins --example migration_ui_fixture
python -B -W error::ResourceWarning scripts/test_logseq_sqlite_snapshot.py
python -B -W error::ResourceWarning scripts/test_logseq_private_import.py
python -B -W error::ResourceWarning scripts/test_logseq_diagnostics.py
cargo build --release --locked --no-default-features --manifest-path src-tauri/Cargo.toml --bins
```

To repeat the production browser exercise, install Playwright in a separate test directory, supply the absolute path to its package.json as `NOTED_BROWSER_TOOLS` and the path to a compatible local Chromium executable as `NOTED_TEST_CHROMIUM`. Run `node scripts/test-migration-browser.mjs` after building the frontend and the fixture example. The harness serves built assets from disk through browser routing and passes import operations to the real local Rust service through pipes. It uses disposable workspaces and blocks external requests. The fixture transport is absent from production binaries. Window creation and unrelated desktop commands are simulated. The cloud run used Playwright 1.65.2 and Chromium 158.

For native Windows acceptance, open a disposable workspace, use **View options → Workspace details**, and select each bundled folder under `scripts/fixtures/migration`. Review the dry run, accept the fallbacks, import into a new directory and open it. In Migration lab, try Later and Enable on the linked PDF, Canvas and Base. Recover the batch to another empty destination. The Linux cloud test exercised the production browser controls and Rust store. It could not verify the Windows WebView2 process handoff or installer. The Linux desktop-target check stopped at the missing GLib development package.

## References and attribution

The fixture notes, PDF, raster images, board and Base definitions were generated for this test. No source-app implementation, proprietary Obsidian code or third-party plugin was copied. New dependencies are pinned in the lockfiles; the YAML package uses ISC and unicode-normalization declares (MIT or Apache-2.0) and Unicode-3.0 for its Unicode data.

- Obsidian’s public format descriptions. [Internal links](https://obsidian.md/help/links) · [Embeds](https://obsidian.md/help/embeds) · [Properties](https://obsidian.md/help/properties) · [Callouts](https://obsidian.md/help/callouts) · [Bases syntax](https://obsidian.md/help/bases/syntax)
- Canvas node and edge definitions. [JSON Canvas specification 1.0](https://jsoncanvas.org/spec/1.0/)
- Logseq’s MIT-licensed documentation and its export distinctions. [File-graph Markdown](https://github.com/logseq/docs/blob/master/pages/Markdown.md) · [DB export](https://github.com/logseq/docs/blob/master/db-version.md#graph-export)
- SQLite’s description of committed frames and the WAL file’s relationship to the main database. [Write-ahead logging](https://www.sqlite.org/wal.html#the_wal_file)
