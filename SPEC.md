# Noted — Working Specification

Status: Early planning. This document will evolve as the app is discussed; nothing is final unless explicitly agreed.

## Personal study companion

The optional study session uses the same private-note and folder-grant rules whether the editor is open or closed. A user-confirmed preview is required to save a proposed change, and the learner may bypass the quiz at any time. A separate approval saves graph links. Source identities propagate to derived study notes and linked tests. The local companion enforces permissions, content validation, one-writer coordination and revision checks at the point of change.

Linked tests preserve stable identities, historical questions, answer keys, results and revision conflicts. Whole-note refresher dates are shared in workspace storage. Restore keeps the history and privacy register while leaving sharing disabled. See [the integration guide](docs/agent-integration.md) and [the study guide](docs/study-notes.md).

## Folder privacy

Private imports remain excluded from AI by default. The desktop user may review and change folder privacy from Manage folders or a private row in Agent access. Allowing AI features for a folder leaves existing private notes and descendant folders protected unless the user selects each scope. A private ancestor takes precedence. The review identifies the saved folder, shows counts, and requires a second action to commit. A changed snapshot requires a fresh review.

Making a folder private protects all of its saved notes and descendants. Affected agent grants and active formatting requests must never silently reactivate. Allowing AI makes the selected content eligible for opted-in local semantic processing and explicit formatting. Local and hosted agent access still require their own saved authorizations. Changing privacy leaves note files, revisions, assets, connections, Trash and unrelated folders intact.

## Product direction

Noted is an open-source desktop note-taking app with extensive visual customization and optional AI assistance. Notes are expressive, webpage-like documents, with an experience comparable in freedom to Google Drawings.

The product premise is that actively taking notes supports memory retention. Noted should preserve the user's role in writing notes. AI primarily helps make those notes more attractive and better organized, giving users a reason to revisit them.

Additional features may support note-taking, memory retention, and reflection on an overview of the user's life so far. The exact form and scope of these features remain open.

## Core principles

- Preserve active, user-authored note-taking as the core experience.
- Support substantial artistic freedom in both individual notes and the app itself.
- Privacy and performance are the highest priorities when evaluating features and implementation choices.
- Basic editing without animations or artistic effects must feel consistently smooth on an inexpensive Windows laptop. Expensive visual features must have adjustable costs and remain usable on integrated graphics.
- Everything except cloud AI must work offline. Non-AI functionality must not require an AI account.
- Enable AI only through user preference; core note-taking must remain useful without AI.
- Use as little AI credit expenditure as practical while preserving functionality and freedom.
- Keep schema conformance under user control: offer suggestions and an optional automatic-enforcement mode.

## Core loop

1. The user takes notes.
2. The user can reorient or format a note toward a selected schema manually, enable automatic deterministic formatting, or ask AI to help within selected scopes.
3. Attractive presentation and flashbacks encourage the user to revisit notes.

## Expressive notes and app customization

### Edge dashboards and shared note cards, December 18, 2026

This revision supersedes the Browse header, automatic explorer dismissal and previous graph presentation. Writing starts with one toolbar. Keep navigation history, Undo and Redo there. The top edge and Ctrl+K or Ctrl+P reveal workspace search above a rotating 3D graph and a horizontal connected-note strip. A query expands the results above the graph and changes its membership to those results. Cards display title, date and tags. Show strength only for a saved connection to the open note. Show direction arrows for reference-only pairs. If there are no saved connections, browse references and backlinks before falling back to recent edits. Hover or Space opens a scrollable read-only preview. Explicit activation saves the current draft and opens the chosen note.

The right edge and Ctrl+Shift+E reveal a left explorer that stays open while navigating. Show the last three other notes, optional frequent or nearby lists, the progressive directory and a rotating neighborhood. Filter by direct membership before pagination. The root search includes unfiled notes and top-level folders. Use the same device-local card shape in both surfaces. Mark the top and right hover zones with small clickable handles. Rotate through hover and preview, honor pause and reduced motion, and suspend hidden scenes. Use the explorer’s force layout, directional lighting and perspective in both browsing graphs. Draw at the display’s native scale on each available refresh, keeping rotation speed independent of frame rate. Leave the graphs unframed. Distinguish solid saved edges, dashed written references and dotted card leaders. Never derive a saved strength from a reference. Put workspace controls together in Settings (Ctrl+,). See [browsing behavior](docs/sidebar-navigation.md).

### Mind maps and drawing, December 18, 2026

The writing toolbar opens an offline drawing editor built in TypeScript and SVG. Keep drawing code lazy-loaded and independent of React and the Excalidraw package. Maps support labeled, movable branches, automatic tree layout, attached connectors, freehand strokes, shapes, sticky notes and multi-selection. Include pan, zoom, grid snapping, alignment, stacking, styles, undo and redo.

Insert or replace a map as one note edit. The note owns a PNG with a validated editable scene. Keep placement, image links, logical order and the previous asset when editing an existing drawing. Discarding a draft leaves the saved asset alone. Standard PNG and SVG exports provide static copies. The versioned Noted map file preserves editable objects. A line in a drawing never creates a connection between notes.

### Manual writing and appearance, November 12, 2026

Ordinary writing now exposes safe custom text colors and paragraph/headline
appearance without the technical Document API. Typeface, size, line height,
spacing and named/hex backgrounds use the existing validated note attributes.
Preview/Cancel preserve the original; Apply and independent inheritance resets
participate in exact editor Undo/Redo. Selected cells and deliberate future
typing styles remain scoped through color and URL dialogs. Clear text formatting
retains semantic destinations; Unlink removes them explicitly. Automatic schema
rules remain authoritative for their enabled typography fields.

Table insertion offers starting dimensions and an optional header, preserving
selected prose on both custom and quick 3x3 routes. Device-only writing width
does not rewrite authored layout. Reading passage, selection and history survive
width and viewport changes, including repeated resizes and explorer closing.
Authoring actions remain visible while their options scroll in short windows or
large text. These features are offline and grant no additional AI access.

See [current writing controls](docs/help-and-shortcuts.md) and the
[implementation and verification log](docs/overnight-editor-2026-11-12.md).
Inexpensive-device acceptance and agreed whole-app resource budgets remain
separate unresolved gates; desktop synthetic results do not certify them.

### Historical progressive explorer revision, November 11, 2026

The latest folder-explorer feedback supersedes the earlier permanently expanded
tree and graph-while-writing direction. Browse opens one left directory; folder
selection reveals a second directory and the current folder's saved-link graph.
Deeper navigation slides older directories away and shifts the previous right
directory left. Back reverses the route. Use flowing curved rays, scrollable
lists, retained names/icons and a settling, draggable force graph with real links.
Animate the existing top graph control into the explorer graph; reduced motion
uses immediate transitions. Successful note opening closes the entire explorer
to maximize editor space. Keep the continuous background and layout that pushes
the document. See [current navigation behavior](docs/sidebar-navigation.md).

### Implemented daily-use improvements - November 6, 2026

Add Open note through Ctrl/Cmd P and View. Use local paginated search with folder context, keyboard navigation, visible index/readiness and error states, and the existing save-before-navigation path. Preserve the user's dock visibility and the current editor/Undo when cancelling. AI formatting should identify the note and proposed send scope before generation, distinguish formal rules from separately consented full-document guidance, and retain all existing privacy, preview and approval enforcement. Correct outdated Workspace claims about cloud use. This work does not enable integrations or modify private imports. See [Open note behavior](docs/open-note.md) and the [time-bounded session](docs/improvement-session-2026-11-06.md).

The evening continuation adds bounded session Back/Forward with selection and scroll restoration, a history list, safe branches and explicit Trash/Restore availability. It also adds a persistent status strip for explicitly started AI work, exact-request resumption and bounded local status retries. The strip never starts another generation, applies a proposal or expands sharing. Existing schema/guide consent and hard private-note denial remain. See [note history](docs/note-history.md), [AI formatting](docs/ai-formatting.md) and the [evening checkpoint report](docs/evening-session-2026-11-06.md).

View > Go to heading adds a local, searchable H1-H6 outline in logical document order, with keyboard navigation and bounded paging. Selection/reading position survive cancellation; choosing a stable heading preserves the editor and Undo. Heading and cross-note block jumps supersede deferred note-start scrolling. See [heading navigation](docs/go-to-heading.md).

Offline review follows the device calendar, matching Today's note, while stored timestamps stay UTC and snooze remains 24 hours. Its dedicated dialog opens with loading feedback, immediately invalidates changed filters, ignores obsolete responses and protects duplicate actions. Include hidden notes exposes Reset; normal opening never marks a note reviewed. Short windows use one continuous dialog scroll. See [review notes](docs/review-notes.md).

View > Previous save exposes the store's immediately previous completed save through a read-only text comparison and explicit recovery into a new note. Capture precedes saving the current draft; recovery preserves the original, supported images and current hard AI exclusion. A saved recovered ID is reused after an opening failure. This is one prior save, not a timeline or a replacement for workspace backups. See [previous-save recovery](docs/previous-save.md).

Reading-order reconciliation now avoids repeated array scans when introducing many objects. Its output matches the prior behavior across seeded arbitrary inputs and large synthetic cases. Paired one-function benchmarks show the bottleneck removed; whole-app and real reference-device acceptance remain separate. See [measured scope](docs/reading-order-performance.md).

View > Help & shortcuts provides a searchable, local reference for 23 verified commands and workflows. It is usable before a first note exists, preserves the editor and Undo, and explains explicit AI generation, hosted inference, fresh guide consent, proposal acceptance and Advanced external-agent requests without implying a live hosted-chat connection. See [Help and shortcuts](docs/help-and-shortcuts.md).

### Implemented correction: docked directory and persistent graph - November 5, 2026

The approved correction replaces floating popups with one docked navigation surface. Browse opens it from the left and pushes the document right. Folders lead through directory-like branches into scrollable notes, with an always-visible saved-connections graph taking most of the right side. One background, position and row hover define the areas; there are no boxed surfaces or dividers. The requested 15/10/50 proportions guide the visual balance rather than fixed percentages; remaining space belongs to the document and usable controls. Note hover and keyboard focus highlight the corresponding graph node. Folder rename/move, device-only icons, navigation and accessibility remain. Narrow windows and large text reflow above the document without covering it. See [the project goal](docs/sidebar-goal.md), [behavior and verification](docs/sidebar-navigation.md), and the [anti-slop delivery report](docs/sidebar-antislop-checks.md).

### Approved minimal app shell — October 30, 2026

The user approved a unified UI pass with a small System/Light/Dark and accent-color picker, neutral gray default interface and graphite accent. Theme colors affect chrome and default note colors while explicit document formatting, schemas, component appearance and geometry remain authored data. Remove the upper-left logo/name/tagline, decorative slogans, oversized empty branding and permanent writing hints; interface typography uses system sans-serif while document typography is preserved.

Initial layout shows the note list and editor. Folder navigation, formatting tools, component tools/inspector, note details (including schema), footer and connections are independently collapsible and start closed. Collapsed left columns occupy zero width. A 36 px persistent top bar keeps navigation/list/format toggles, View and Appearance, note identity, connection handle and save status recoverable. View exposes New note, Workspace details, every visibility control, Reset layout and Focus mode. F8 toggles focus mode, hiding optional UI and restoring the prior layout on exit. Errors/recovery remain visible. The existing connection drawer/docking behavior works with every left-panel combination.

Versioned local appearance/layout preferences are applied before app DOM construction, are independent of note content, and have separate reset actions. A single layout controller owns all panel visibility. Collapse without recreating editor/controls, preserve selection/undo/content/free positions, expose ARIA toggle state and remove hidden controls from tab order. Search reveals the note list before focusing; Find and URL dialogs remain usable with formatting collapsed. Use brief, fluid transitions for panels, menus, dialogs and controls, respecting system reduced motion and keeping typing immediate. This animation direction was approved later in the same UI pass and refined to slower, softer transitions after feedback; no continuous shell animation is needed. Drag-to-link uses a curved arrow with a trailing tip and bend, while target highlighting and drops follow the actual pointer. On release, the arrow retracts along its existing curve to the source without delaying the saved connection. A new gesture interrupts retraction. Crossing the window boundary, losing pointer capture, or losing window focus releases and retracts without confirming a target; returning does not resume that gesture. Escape cancels cleanly. Reduced motion preserves the curve without trailing delay or retraction animation. Validation covers persistence, theme/system changes, contrast, focus restoration, all panel combinations, free placement/scrolling, and 800/1200/1600 px widths using disposable workspaces and ports 1430/1431. Full palette editing, typography customization and resizing panels remain separate work.

- A note can be a scrolling document or an infinite canvas. The intended starting experience is a scrolling document, with a path to progressively arranging it as an infinite canvas for greater creative freedom.
- The exact transition mechanics and whether users can switch back without losing layout information remain open.
- Each note should offer webpage-like expressive possibilities, including animations, GIFs, and free positioning of content.
- Notes should support a semi-artistic experience with a high degree of control over their appearance and arrangement.
- Customization should eventually cover note appearance, the app interface, and editor behavior. These areas will be tackled individually.
- Whether custom HTML, CSS, or JavaScript are permitted remains undecided. The webpage analogy does not yet settle those implementation choices.

## Note schemas

A note schema is a structured set of rules describing how a document should be formatted. It is more specific than a natural-language style prompt. Some rules can be applied deterministically; others may require semantic judgment from AI.

Examples include font hierarchies for headings, subheadings, and body text; when to bold or italicize text; separation between blocks; and indentation beneath headings.

- During onboarding, users can describe a desired schema or select a preset.
- Multiple schemas are supported.
- Schemas can remind users of a general format while they write.
- The app can suggest changes when a note does not follow its schema.
- In suggestion mode, users can ignore suggestions or choose to apply them.
- Users can opt into automatic schema enforcement. Choosing to enforce a schema is optional; enforcement must respect the user's selected rules and AI permissions.
- Support a Logseq-like formatting option for users who prefer that style. The exact preset rules and outliner interactions still need definition; Noted must not impose that style on everyone.
- Users can revisit and reformat existing notes manually or use AI to format them toward the selected schema and style.
- Deterministic rules must be implemented in code and run consistently offline without an AI account or AI credits.
- Rules requiring AI are optional and available when the user enables AI and connects an eligible account. They must not prevent deterministic rules from working independently.
- Enabling automatic schema enforcement must not implicitly enable cloud AI or grant additional AI scopes. Deterministic formatting must remain offline and avoid unnecessary work while typing.
- The rule vocabulary, schema creation interface, assignment rules, and handling of schema revisions remain open design questions. In particular, the syntax must distinguish a deterministic condition from an AI interpretation.
- The scope of automatic enforcement (app, schema, or note), its timing, undo behavior, and precedence when explicit user formatting conflicts with schema rules remain unresolved.

## Writing experience and organization

- The preferred editor accepts Markdown and turns it into formatted content while the user writes, with presentation governed by the active schema.
- This editing experience does not yet settle the on-disk document format or Markdown dialect.
- Support a combination of folders, tags, links between notes, and daily notes in the basic note-taking experience.
- **Today’s note** uses the device’s local date. Continue an imported Logseq journal in its current folder with matching date titles and Outline editing. Reuse an existing entry by date, even when older imports lack daily tags. Keep written notes and their IDs intact. Workspaces without a recognized journal retain the localized Daily notes workflow.
- Make creating, navigating, and changing a hierarchical organization of notes straightforward, using the approved folder hierarchy below.
- Links must be reliable and must not silently disappear. Preserve their targets through supported rename, move, save, and reopen operations; make missing or deleted targets explicit.
- Proposed implementation direction: stable internal note identifiers independent of titles and folder paths, with readable link labels. The concrete link serialization and external-file-edit behavior remain undecided.
- Reliability checks should cover note renames and moves, save/reopen cycles, and missing link targets. Hierarchy operations should be understandable without special naming conventions.

### Approved hierarchy

Approved by the user on 2026-10-24.

- Use folders and subfolders as the primary organizational tree, with each note having one location. Tags and links provide additional relationships without duplicating the note.
- Allow a folder to have an optional overview note. For example, a University folder can have a writable overview alongside Biology and History subfolders or notes.
- Keep the overview as a normal note associated with the folder, using stable identity rather than relying on a special filename. Exact storage and navigation behavior remain to be designed.
- Start the first release with ordinary folders and notes; add folder overviews afterward. Arbitrary nesting of notes beneath other notes is outside the initial scope.
- Folder deletion, overview reassignment, and moves still need explicit behavior before implementation; these details do not reopen the approved hierarchy decision.

## Artistic preferences

Artistic preferences are separate from the structured rules in note schemas. They guide AI toward the user's preferred visual style and are not themselves intended to be strictly checkable rules.

The relationship between an artistic preference, a schema, and an individual note still needs definition.

## AI assistance

- AI assists with formatting and presentation of user-authored notes.
- AI is valuable but optional, and is enabled through user preference.
- Support for signing in with OpenAI/ChatGPT is an intended feature from earlier discussion; its implementation and supported account capabilities have not been finalized.
- Minimize AI usage and credit costs, with an integration tailored to Noted's formatting tasks.
- Formatting must preserve every word of the original note. Artistic formatting must also preserve original content, though adding artistic words may be allowed under a separately defined permission.
- Reorganizing and summarizing are permitted only when the user authorizes the corresponding scope. Rewriting original wording is not authorized by a formatting scope.
- Users select AI scopes. Application code must enforce them deterministically; prompt instructions alone are insufficient.
- The strict formatting path must prevent AI from modifying note content, rather than merely asking it not to.
- Exact scope definitions, whether text additions require a separate explicit toggle, preview/acceptance behavior, undo, consent to send note content, and local-model support remain open.

### Proposed enforcement design — not yet finalized

- Separate original content from presentation metadata and give content elements stable identifiers.
- For formatting, accept only typed, allowlisted presentation operations referencing existing content. Do not give this path arbitrary document replacement or direct file-write access.
- Validate the entire proposed change against the selected scope and current document revision before applying it atomically. Reject invalid or stale changes without modifying the note.
- Verify exact original content preservation, not just word counts. Formatting alone must not delete, duplicate, or reorder original content; reorganization requires its own scope.
- Represent any authorized artistic additions separately from original content. Summarization uses a distinct authorized operation.
- Check presentation operations as well: retaining text in storage is insufficient if generated styles conceal it or make it unreadable.
- These are design requirements to implement and test, not an assertion that a bug-free guarantee has already been achieved.

## Document format and editing interfaces

- Provide a text-based document representation that agents can edit, alongside a human-oriented graphical editor for the same document structure.
- The user clarified that human and agent representations need not look alike: humans directly edit notes through Noted's UI, while agents work with structured text/code. Plain-Markdown files optimized for manual editing in external text editors are not a stated requirement.
- Both interfaces must support meaningful editing of the same document model; the UI must not reduce a note to an uneditable rendered result. The structured JSON proposal remains compatible with this direction, subject to concrete format design.
- Support the long-term requirements of structured text, schema references, presentation, canvas positioning, and media references. The concrete serialization format remains undecided.
- Expose an API for note document structure to support future plugins and other integrations.
- Proposed boundary: general external text editing and in-app scoped AI editing are different access paths. Scope enforcement requires all in-app AI changes to pass through validated operations; an external agent granted unrestricted file access cannot be constrained by that application API alone.

## Connections and suggested links

### Approved unified floating graph — October 30, 2026

October 31 revision: stabilize force motion without removing release/pan momentum. Account for graph degree when computing springs, retain worker positions/velocities during refresh, reject stale drag positions and draw at most one worker snapshot per display frame. A node click/Enter now opens a small, node-anchored popup with an arrow, offering explicit Open note and Connect actions; it does not navigate immediately. Ctrl+click toggles multiple available, non-source notes (Cmd+click also supported). The popup names the source and connects every eligible selected note to it, never to each other. Skip already-confirmed pairs, retain failed targets for retry, and offer conflict-safe batch Undo independent of editor history. Keep multi-selected nodes during paging/pruning. Escape closes the popup/selection before the graph. Show saved edge strength through thickness/emphasis, exact hover/focus values and the existing editable 1–5 control; dashed suggestions have no editable strength. These interactions supersede the immediate node-navigation revision below. Note content previews remain deferred.

Latest usability revision: clicking a node or pressing Enter opens its note and recenters the graph. Hover/focus exposes connection actions without navigating; dragging never opens a note. Search/reference titles also navigate; a separately labeled Show in graph action preserves the source. Remove the Open, Expand and Focus here buttons. Retain direct connection pagination in List view. Differentiate the lower controls through a primary Add notes action, secondary discovery controls and a separated group of compact view/settings icons. This supersedes the select-then-Open and branch-expansion interactions below. Small content previews on nodes are a deferred idea, not part of this implementation pass.

Replace the connection sidebar and add-link picker with one source-bound, non-modal graph opened by the note's ⤳ handle. The existing curved drag-to-link gesture, retraction, and window-exit release remain. This supersedes the prior graph deferral and separate connection-panel layout. User clarification: nodes and buttons float freely across the app, with no enclosing window, background rectangle, background fade or clipped graph pane. The fully transparent scene spans the viewport below the persistent top bar; search and identity retain an anchored initial arrangement and controls float individually. Use force-based temporary positions, pan/zoom, node dragging, accessible list/keyboard interaction, explicit source identity, and contextual actions. Node release and panning retain velocity and decelerate rather than stopping instantly; reduced motion bypasses momentum. Selecting a node does not navigate; Open explicitly opens and recenters on it.

Start with up to 20 confirmed neighbors and five gray, explicitly labeled suggestions. More adds five suggestions up to twenty, then pages without growing the set. Expand adds ten confirmed neighbors. Draw saved visible relationships and explicitly unconfirmed suggestion edges; never invent a saved edge through graph proximity. Cap the view at 60 nodes and 180 edges, collapsing old branches while protecting the root, selection and current path. If those protections fill the cap, offer Focus here. The lower floating bar holds Add notes, References, More, reset-view, list and settings; settings retains semantic/model/indexing/battery controls and restore-dismissed.

Saved connection strength is an editable integer from 1–5, default 3, with revision-safe Undo and versioned export. Strength affects edge emphasis and spring attraction. It also provides a maximum 20% reranking bonus to already-qualified suggestions via shared confirmed neighbors among the source's 32 strongest links: normalize strength as (strength − 1) / 4, sum pairwise products and cap evidence at one. A connection chain alone never qualifies a suggestion. No embedding rebuild or learned model is required.

Search defaults to all direct confirmed source connections, including hidden nodes; expansion does not change its scope. Add notes switches the same interface to workspace search and supports multi-connect. Combine indexed title/body/folder/tag matching with optional offline semantic queries, exact-title priority, immediate text results, a 350 ms semantic debounce, cached query vectors, and stale-result rejection. Semantic retrieval must constrain candidates before ranking, not filter a small global result list. Model loading/download remains explicitly opt-in. The standalone d3-force simulation runs in a Web Worker, retains positions across updates, and stops when settled or closed. Expensive graph/search work uses storage access independent of the note-save mutex. Note JSON, assets, revisions, inline-reference provenance and dismissal behavior stay compatible.

Validation covers functional/keyboard/source-bound workflows, migration backup/Undo/export, constrained semantic paraphrase and long-note retrieval, strength-bounded relevance, dense/high-degree graphs, 500/5,000/50,000-note workloads, light/dark 800/1200/1600 px views, reduced motion, idle work and typing while the full graph is active. Preserve the existing latency/memory targets and report failed measurements without claiming reference-laptop acceptance. Use disposable notes and ports 1430/1431, stop tests afterward, and commit/push verified stages.

### Approved implementation milestone — October 29, 2026

The user approved mutual whole-note connections with handles on note headers and cards. Clicking a handle opens an anchored, non-modal multi-connect picker; dragging beyond six CSS pixels draws a temporary ray to any valid note representation. Invalid/self drops and Escape cancel without navigating. Connections are unique unordered note-ID pairs and never insert text or change note revisions. A collapsible side panel separates confirmed connections, outgoing/incoming inline references, and suggestions; it docks at 1440 CSS pixels and overlays smaller windows. Inline references and manual connections retain independent provenance. Mutations provide conflict-safe Undo independent of text history.

Authoritative connections and persistent pair dismissals live in a separate workspace `relations.sqlite3`; search and semantic caches remain rebuildable. Removing a connection does not delete text references or dismiss suggestions; explicitly reconnecting clears dismissal. Missing-note relationships survive until the same note ID is restored. Picker/list queries must be paginated and indexed rather than scanning frontend metadata.

The milestone includes opt-in, English-first local semantic discovery using quantized MiniLM-L6-v2 (384 dimensions), FastEmbed/ONNX Runtime and USearch HNSW/cosine/float16. Model acquisition is explicit, pinned and checksum verified, with offline-pack support. Notes and embeddings are never uploaded. Internal 240-token windows with 32-token overlap support long notes without creating passage connection targets. Whole-note queries use an aggregate vector and up to eight distributed windows; keyword and inverse-frequency tag candidates supplement semantic candidates. Connected/missing/dismissed/self notes are excluded from suggestions, which never become confirmed connections automatically.

One inference worker/thread handles at most four chunks per batch, waits two seconds after editing, pauses on battery by default and supports pause/resume, battery override, progress, restored dismissals and removal of semantic data. Cache invalidation follows authored text/model/extractor fingerprints, not presentation changes. Semantic maintenance must not hold the ordinary note-store mutex. Reuse existing search indexes and reconcile in bounded background batches. Persisted ANN generations and a bounded mutable delta must recover from interruptions without losing authored connections.

Validation targets an entry-level four-core Windows laptop with 8 GB RAM, SSD and integrated graphics. At 5,000 notes: picker p95 <100 ms, warm related retrieval p95 <200 ms, semantic worker private memory <512 MiB and existing writing-latency goals preserved. Test 500/5,000/50,000 notes plus a long-note workload, recording words/chunks, throughput, disk/memory/startup/update costs and ANN recall@20 >=95% against exact search. Semantic usefulness needs a checked-in human-labeled English evaluation set; agent-authored fixtures are smoke tests, not human validation. If acceptance is not demonstrated, semantics remains explicitly experimental and opt-in. Development benchmarks cannot certify reference hardware. Tests use disposable workspaces and ports 1430/1431, leaving user port 1420 untouched; stop test processes afterward.

Planning direction clarified by the user on 2026-10-25; this section records intended behavior, not completed implementation.

- Provide explicit note links, backlinks, and manual tagging. Shared tags are useful relationship signals, but organizing notes by hand must not be a prerequisite for discovering related notes.
- Suggested links are a central part of reducing the manual effort of connecting notes. Suggestions should help users discover older relevant notes even when they have not added tags or links.
- A connection from A to B and from B to C does not establish a meaningful connection from A to C. Do not create or present inferred connections as confirmed links solely because of graph proximity.
- Related notes serve the user's current writing or reading context. Flashbacks serve deliberate rediscovery and review over time; the two experiences may share retrieval infrastructure but need different selection policies.
- The user is interested in local semantic matching for discovering meaning beyond shared wording, with compute cost a major concern. No embedding model, runtime, hardware requirement, or accuracy claim is approved yet.

### Connection scope and editing boundaries

Agreed on 2026-10-25.

- A manually created connection is between whole notes and must not require inserting linked text into the document. Existing inline navigation links can remain available, but are not the required representation of a connection.
- Plan a dedicated section for viewing note connections; its UI implementation is deferred. Current work remains planning the document and note-connection foundations.
- Passage/block connections are outside the current product scope. Users should not need to define or maintain passage boundaries to connect notes.
- Internal text segmentation may still be evaluated for semantic indexing of long notes. Such segments are rebuildable implementation details, not user-facing connection targets; results and accepted connections resolve to whole-note IDs.
- Editing changes only the currently open note. Do not implement shared editable blocks or live content embeds through which editing one note changes the content of another. To edit another note, navigate to it. Ordinary copied content belongs independently to its destination note.
- Derived backlinks and recommendation indexes can reflect a connection without modifying the target note's authored content. Authoritative connection storage and removal semantics still need a concrete design consistent with this editing boundary.

### Manual connection strength

Direction agreed on 2026-10-25.

- User-authored tags are strong evidence of intended organization. A manual link explicitly confirms a connection between its endpoints. Both should strongly influence discovery, while allowing other evidence and the current context to matter.
- The user's "magnetic force" metaphor describes recommendation strength: manual connections attract relevant notes toward one another in suggestions, with bounded influence rather than an unconditional first-place result. This does not require a physics simulation or a visual graph.
- Explicit links retain their separate navigation role: stable, directly followable references that do not disappear when a recommendation score changes. Suggestions must not replace, hide, or rewrite saved links based on ranking.
- Manual connections should contribute candidates as well as ranking signals, so semantically distant but intentionally related notes can be found. Untagged and unlinked notes remain eligible through other retrieval methods.
- A tag shared by many notes should not make every pair equally relevant in every context. Exact weighting, the relative influence of a shared tag versus a direct link, and saturation rules remain proposals to evaluate; no numerical scoring formula is approved.
- Do not infer confirmed links transitively or treat a single accepted connection as a general rule connecting all notes on those topics. Explicit connections remain inspectable separately from the ranked suggestions.
- Personalization should normally update tag/link lookups, candidate selection, and lightweight ranking while keeping the embedding model and its distance measure stable. Ordinary tagging or feedback must not require a full semantic-index rebuild.

### Proposed retrieval design — pending validation

- Combine indexed text matching and shared-tag evidence with optional local semantic candidates. Untagged notes must remain eligible. Semantic retrieval should be able to contribute candidates independently of keyword matching so different wording does not exclude them before ranking.
- Keep suggested connections distinct from saved links. Proposed interaction: show a small set of note candidates, optionally with a read-only contextual excerpt, allow opening without connecting, and provide explicit acceptance and dismissal. Acceptance creates a note-level connection without requiring inserted text. Detailed connection-section interactions remain to be designed.
- Treat semantic similarity as a relevance estimate, not proof of a relationship or a calibrated confidence percentage. Do not generate unsupported explanations for why notes are connected.
- For local semantic matching, cache embeddings of text sections, tied to content fingerprints and model version. Recompute changed text in bounded background work; presentation-only edits should not require re-embedding. Initial indexing and model changes require separate resource budgeting.
- Reuse cached embeddings when opening unchanged notes. Coalesce pending updates while typing; tolerate delayed suggestions rather than blocking editing. CPU concurrency, memory use, battery behavior, cancellation, and indexing pause controls need measurement and explicit limits.
- Keep local-model processing opt-in, separate from cloud permissions. Notes and derived embeddings stay on device; after any explicitly authorized model acquisition, semantic matching must work offline. Basic editing, manual links, and non-model suggestions must remain usable without the model.
- Compare text/tag retrieval, semantic retrieval, and their combination on representative notes, including untagged notes and wording differences. Evaluate suggestion usefulness and reference-device latency, memory, and battery cost before selecting the implementation or defaults.
- Scale requirement clarified on 2026-10-25: users may have tens of thousands of notes containing substantial text. Budget and benchmark the number of indexed passages and total text volume, not just note count. Do not assume the current 10,000-note listing limit meets this requirement.
- Approximate nearest-neighbor retrieval is a candidate for large passage collections, not a selected implementation or a relevance-learning model. Compare memory, retrieval recall, startup, incremental updates, deletion handling, and latency against exact search and compressed or disk-backed alternatives before choosing an index.
- Proposed personalization: let tags contribute candidates and ranking signals, with explicit user relevance feedback informing a lightweight ranker. Shared tags are not proof of relevance, missing tags are not negative labels, and untagged notes remain discoverable. Changing ranking weights or tag metadata should not require re-embedding all note text; changing the embedding model requires versioned re-indexing.

## Flashbacks

Flashbacks are an important part of the product direction: previously written notes are resurfaced to encourage remembering and revisiting them.

- The initial intended presentation is a daily review feed, customizable to the user's preferences.
- Notes may resurface because they are relevant or on a periodic schedule. Relevance can involve topic, content, or sentiment.
- Users can apply tags, folders, links, and daily-note organization to express relevance manually.
- Showing related notes beside the editor is desirable if it fits privacy, performance, and cost goals. These contextual suggestions are distinct from the flashback review feed described above.
- A flashback may present a summary rather than the full note; summarization is tentative.
- Recommendation for related notes: begin with local tags, links where supported, and indexed text matching. Update incrementally, limit results, and avoid running a full-library search or any cloud AI request on every keystroke. Benchmark before enabling live suggestions by default.
- Evaluate optional local semantic matching under the connections proposal above; sentiment matching remains a separate future possibility. No model or cloud processing is committed. Summaries are optional AI operations subject to user authorization and cost controls.
- Exact ranking, scheduling, exclusions, presentation controls, and performance budgets remain undecided.

## Technical direction and future extensibility

- Target: Windows desktop first; macOS and Linux support are planned for later.
- All non-cloud-AI features must work offline, using locally available data and assets. How optional remote media is imported or cached remains to be designed.
- Device synchronization is a future direction and is not a current priority. The immediate focus is the desktop application.
- Distribution: open source. A license has not been selected.
- Rust + Tauri is conditionally approved by the user, subject to demonstrating acceptable performance in a representative prototype. Development-machine measurements are recorded in the performance documentation; inexpensive-laptop acceptance remains unverified.
- Future plugins may be diverse; a document-structure API is an intended extension point. Plugin delivery is not a first-release requirement.
- A TypeScript webview interface is proposed; the frontend framework and editor library remain undecided. The concrete storage format, future synchronization model, plugin language/runtime, and plugin permissions are also undecided.

## Architecture proposal — pending agreement and prototype validation

The user supports the overall direction. Concrete serialization, editor selection, and storage/recovery details remain proposals pending design and measurement.

### Runtime responsibilities

- The webview owns immediate editing interactions, selection, Markdown input behavior, layout, and rendering. Typing must not wait for a Rust round trip, disk access, indexing, or network access.
- The Rust core owns validated document operations, persistence, note identity and organization, search indexing, and future AI scope enforcement and credential management.
- Use narrow application commands with validated inputs across the Tauri bridge. Keep core document logic independent of Tauri so it can be tested without opening a window.
- Apply small revisioned changes instead of repeatedly transferring an entire library or document. Background work must be bounded and must not block typing.

### Document model

- A note contains stable note identity, metadata, content elements with stable IDs, explicit reading order, and separate presentation/layout information.
- Content includes text and meaningful references such as link targets and media references; preserving text alone is not sufficient to preserve the note's meaning.
- Store document and canvas layouts as views referencing the same content, rather than maintaining two independently editable copies. Moving an object on a canvas need not change logical reading order.
- Schemas define reusable rules and style tokens; individual notes refer to them and may hold permitted overrides. Artistic preferences remain separate.
- Recommend a versioned structured JSON representation as the canonical note format, with local media stored separately and referenced by ID. Markdown input and Markdown import/export are interfaces to this model, not a second authoritative copy.
- This trades direct plain-Markdown compatibility for explicit identity, rich layouts, and enforceable editing scopes. Basic text should export cleanly; advanced layouts and animations cannot be assumed to survive Markdown export.
- The version 2 implementation now specifies content/layout separation, immutable schema versions and lazy migration with backups; see the delivery status below and [document model](docs/document-model.md). Rich-text operations retain the supported Tiptap structures. Rich conflict resolution for external edits remains future work.
- Imported assets are copied into the local workspace, as agreed on 2026-10-25; notes must not depend on the original external file remaining at its original path. Store asset bytes separately and reference them by stable IDs. Asset edits must respect the current-note-only editing boundary; any deduplication, versioning, and cleanup design must preserve other notes and retained revisions.

### Agreed component-based JavaScript authoring direction

On 2026-10-25 the user approved predictable components implemented in JavaScript that expose programmatic editing interfaces. Human UI operations and AI-authored changes should use defined component properties and operations over persisted editable data. The concrete API, execution isolation, serialization, and dependency selection remain proposals; agreement does not authorize arbitrary note-script execution or immediate replacement of the current prototype.

- Evaluate JavaScript as a layout/template authoring language separately from the authoritative content model. Plain Markdown does not express the full asset, positioning, animation, and layout requirements; a richer data model is still required even if JavaScript authors its presentation.
- Proposed initial design: a restricted JavaScript authoring API produces typed layout/presentation data referencing existing content and asset IDs. A separately isolated, bounded executor proposes output; the trusted core validates scope, current revision, protected content/references, and resource limits before committing. Persist accepted layout data so normal opening, searching, and editing do not require executing the authoring script again.
- Library restrictions alone are insufficient. Execution must have no ambient access to app IPC, filesystem, shell, credentials, other notes, or networking. Allow only explicitly provided current-note inputs and narrowly mediated capabilities. Exact runtime isolation, resource enforcement, asset mediation, and dependency policy require design and testing; no claim of eliminated vulnerabilities is made.
- Never evaluate generated note code inside the privileged editor context. Code review, source scanning, dependency allowlists, or an iframe/worker alone are not a complete security and resource-control boundary.
- Validate rendered behavior as well as returned data: formatting must not change protected words/references or make them disappear through clipping, unsupported styling, arbitrary HTML, or executable callbacks. Rendering remains subject to the app's supported components and presentation rules.
- GUI edits must update authoritative data predictably. Making arbitrary JavaScript the sole source of truth would require solving how direct manipulation and text edits map back into code; this remains unresolved and is a reason to evaluate data plus authoring code.
- Distinguish one-time layout generation from continuously executing interactive note widgets. Long-lived scripts, arbitrary third-party libraries, and executable imported documents are separate future decisions; declarative animation/media support does not by itself authorize general script execution.

### Visual editing contract — agreed direction, details pending validation

- Provide direct rich-text editing with Markdown shortcuts as the ordinary interaction. Optional arrangement controls select, move, resize, and layer content without intercepting ordinary text selection; a contextual inspector exposes appearance and supported component properties. Exact interaction design is not finalized.
- JavaScript authoring should produce elements with stable internal identities and explicit bindings to note-owned text and assets. Those identities serve editing/layout operations, not user-facing passage connections. Formatting code references protected content instead of embedding replacement strings.
- Persist authoritative editable content and accepted component/layout state. Direct typing, dragging, resizing, and property changes update that state through revisioned, undoable operations; they must not require AI, a network request, or rewriting arbitrary JavaScript source on every gesture.
- Retained generation code is a recipe for another proposed layout, not a second independently authoritative copy of the current visual state. Re-running it requires a current-revision proposal and a defined preview/merge policy that preserves protected content and makes replacement of manual layout edits explicit. Do not promise automatic lossless round-tripping between arbitrary source code and GUI edits.
- Flow layouts should use order, spacing, and size constraints; free canvas layouts can use coordinates. Dragging a flow item changes its ordered placement rather than silently converting every element to absolute positioning. Preserve logical reading order separately from canvas placement.
- Extensible components must declare editable properties, accessible content representation, and serialization behavior. Unrestricted custom JavaScript/DOM output is not automatically fully editable or safely resource-bounded. Continuous interactive components remain a separate decision.
- Suggested first validation: type into an AI-arranged note, move/resize an imported image, change an exposed property, undo, save/reopen, and regenerate a layout without silently losing manual edits or changing another note. Existing editor behavior and note migrations must be preserved. Referenced page-editor systems are architectural examples, not selected dependencies.
- The user expressed a preference on 2026-10-25 to avoid introducing React because of added complexity. Prefer solutions compatible with the existing TypeScript/Tiptap frontend; JavaScript-defined components do not require React. This preference does not establish a measured performance advantage.
- Following the user's request to implement and compare multiple approaches, a focused Tiptap component layer and a GrapesJS/Tiptap integration were implemented and benchmarked. The focused layer is retained in the app; GrapesJS remains a development-only comparison. See the [measured comparison](experiments/editor-comparison/RESULTS.md). Puck and Craft.js remain deprioritized because they require React. This selects the current flow-editor foundation, not a complete infinite-canvas solution or low-end performance certification.

### Storage and search

- Recommend individual text-based note files as the source of truth and a rebuildable local SQLite index for search, tags, links, and listings. Store media outside note JSON to avoid large embedded binary payloads.
- Stable IDs determine link identity; titles and folder placement may change without changing the target. The mapping between logical folders and physical filesystem directories remains open.
- Persist validated changes through a serialized writer with revision checks, crash-safe replacement, and a recovery strategy. Multi-file operations require a journal or equivalent recovery protocol; atomic replacement of one file alone is insufficient.
- Update indexes only from committed document revisions and reconcile stale indexes after interruption. Index loss must not cause note loss.
- Search uses indexes built from local note content and metadata, so ordinary queries can locate matches without parsing every note file. Maintain indexes incrementally and bound their background CPU, memory, and I/O costs. A database alone does not establish search latency; measure representative queries and collection sizes.
- Validate externally edited files before accepting them. Preserve malformed files and surface conflicts rather than silently overwriting either version.
- Database-authoritative storage with text import/export is an alternative offering simpler multi-record transactions, but less direct access for external text editing. This tradeoff remains open.

### Proposed development sequence — pending agreement

- First specify and validate the shared document contracts: note identity, internal content identity for editing/layout/AI operations, typed note/asset references, asset ownership and recovery, content versus presentation boundaries, revision checks, and format migrations. Cross-note block/passage addressing is outside current scope. Keep existing notes readable and avoid replacing the editor solely to introduce this contract.
- Define the authoritative serialization for approved note-level connections without inserted text, alongside existing inline navigation links. Recommended starting direction: one derived backlink/connection index with explicit source provenance and defined deduplication/removal behavior. The dedicated connection section remains deferred UI work.
- Define a minimal asset reference and import lifecycle before depending on it: files stored outside note JSON, stable IDs, locally owned copies by default, and recovery that does not remove assets still referenced by notes or retained revisions. Full artistic rendering and media analysis need not precede manual linking.
- Validate the model with a small end-to-end slice: save/reopen an asset reference, preserve a link through rename/move, migrate an existing note, and deterministically reject a presentation-only operation that changes protected words or references. This validates foundations without requiring a live AI integration.
- Then implement the manual connection experience and incremental derived indexing: explicit links, backlinks, tagging, and candidate retrieval interfaces. Recommendation scores must not change stored user intent. Do not require the full canvas, schema, plugin, or AI feature set before this milestone.
- Finally benchmark keyword/tag retrieval and optional local semantic retrieval against representative workloads, then introduce bounded personalized ranking and separately scheduled flashbacks. ANN implementation, model, numeric weights, and resource defaults remain empirical choices rather than finalized decisions.

### Privacy, extensibility, and cost

- Proposed defaults: local assets, no telemetry, and no note-related network requests until a user enables the relevant feature. Offline storage alone does not provide encryption at rest; that remains a separate decision.
- AI should submit scoped operations through the same validation layer, not receive direct write access to note files. Future plugin access should also be mediated according to declared permissions; an in-process unrestricted plugin cannot be assumed isolated.
- Start with local text search and deterministic schema evaluation. Do not require cloud inference for organization, formatting rules, or basic related-note suggestions.

### Performance and visual quality requirements

- Core typing, scrolling, selection, and navigation must remain smooth on an inexpensive Windows laptop with artistic effects and animations disabled. This is a fundamental requirement, not an optional optimization.
- The user confirmed that the earlier Chromebook comparison referred to inexpensive Windows hardware. ChromeOS is not a target platform.
- Aim for display-refresh-rate responsiveness during basic interaction. A provisional minimum benchmark is sustained 60 Hz interaction on an agreed low-end 60 Hz reference device; higher-refresh targets and exact frame-time acceptance thresholds remain to be agreed. No unlimited-FPS promise is implied.
- Expensive operations may have visible completion latency, but their scheduling must preserve responsive input. Richer visual features should remain reasonably usable on integrated GPUs at appropriate quality settings.
- Provide user-controlled visual quality settings and animation FPS caps, inspired by the control the user describes in Wallpaper Engine. Offer a way to disable visual effects and animations without disabling essential editing features.
- Separate decorative animation cadence from editor input and scrolling. A low animation FPS cap must not deliberately throttle ordinary editing responsiveness.
- Proposed controls include effect detail, render resolution for applicable effects, animation FPS, and static previews. The controls should apply only to supported rendering paths; arbitrary GIF/video playback cannot be assumed governed by a single global frame cap without suitable playback handling.
- Proposed runtime behavior: suspend offscreen or hidden decorative work, load media on demand, and avoid continuous rendering when the app is idle. Pause or reduce effects before allowing them to starve editing.

### Performance validation proposal

- Measure a packaged release build on a documented low-end Windows reference machine with integrated graphics. Exact CPU, RAM, storage, display refresh rate, and resource budgets remain to be agreed.
- Proposed initial latency targets: 95th-percentile key-to-paint latency below 50 ms, ordinary indexed note opening below 200 ms at the 95th percentile, and usable cold startup within 2 seconds. These are provisional goals, not observed results. Input latency alone is insufficient to establish smoothness; also measure frame pacing, dropped frames, and long stalls during interaction.
- Use a reproducible collection of 10,000 notes with a documented size distribution, plus a separate long-note workload, nested folders, tags, and links. Benchmark indexing and schema enforcement while typing; test media-heavy documents separately when implemented.
- Extend connection benchmarks to tens of thousands of long notes with documented passage counts. Measure peak memory and startup as well as search latency, background indexing contention, and usefulness of suggestions; a fast query with excessive resident memory does not meet the inexpensive-laptop goal.
- Storage planning must distinguish raw text, canonical structure/metadata, revision backups, keyword indexes, explicit-link indexes, embeddings, ANN structures, and installed models. The illustrative [50,000-note storage budget](docs/storage-budget.md) records assumptions and unmeasured allowances; it is not an approved footprint or a benchmark. Report disk and resident memory separately.
- Track total application memory including webview processes, idle CPU, and growth across repeated note switches. Set numerical resource budgets after baseline measurements; do not infer memory use from the Rust process alone.
- Verify interrupted-save recovery, explicit save failures, link identity after rename/move, and rejection of stale or out-of-scope edits alongside timing measurements.
- Prototype the smallest end-to-end path first: Markdown typing, a deterministic schema rule, local save/reopen, and a link that survives rename/move. Revisit the editor, data path, or stack if it fails the agreed targets.

## First release

The smallest useful release is a conventional note-taking experience comparable in basic purpose to Logseq or Obsidian:

- Typing Markdown that turns into formatted content, with schema-aware presentation.
- Note titles.
- Folders, tags, links between notes, and daily notes, with straightforward hierarchical organization and reliable links.
- Offline operation on Windows, with privacy and responsive performance as priorities.

Automatic deterministic schema enforcement is a requested capability; the subset to include in the first release is still to be scoped. A Logseq-like formatting preset is an intended option, not a requirement to replicate all Logseq behavior.

Reliable local saving and reopening are necessary supporting behaviors. Rich artistic formatting, canvas editing, AI, flashbacks, sync, and plugins belong to the broader roadmap and are not prerequisites for this smallest release.

## Reference projects

The user authorizes studying relevant public repositories for implementation inspiration during development. Evaluate specific features when needed, keeping Noted's privacy and performance priorities central.

The user previously used Logseq and reports performance problems, bugs, disappearing links, and difficulty organizing hierarchical notes. Treat these as user-reported pain points to address in Noted, not independently verified findings about Logseq. Existing implementations are references to critically evaluate and improve, not architectural requirements or quality benchmarks to copy unchanged.

- [Logseq](https://github.com/logseq/logseq): open-source application, currently labeled AGPL-3.0. Useful to study note organization, editing, links, and extension design. Check applicable licenses before adapting code; Noted's own license remains undecided.
- [Obsidian releases repository](https://github.com/obsidianmd/obsidian-releases): explicitly states that the core application is not open source and its source code is not included.
- [Obsidian's public developer projects](https://obsidian.md/help/developers): available references include plugin/theme documentation and open-source projects such as Importer and Web Clipper. Review each project's license before reuse.
- [JSON Canvas](https://jsoncanvas.org/): an MIT-licensed open format worth evaluating for canvas interoperability and document representation. It is a reference candidate, not a selected Noted storage format.

## Scope and unresolved questions

The sections above capture the intended product direction, with technical proposals explicitly labeled. The first release is deliberately limited to basic note-taking; performance budgets have not yet been agreed.

1. Within the approved folder hierarchy, how should deletion, moves, and overview reassignment work? What are the minimal workflows for tags, note-level connections, and daily notes? When should backlinks and the deferred connection section ship? Passage/block connections are outside current scope.
2. Which Markdown constructs and schema rules belong in the initial editor? What exact behavior defines the optional Logseq-like preset?
3. How should users move between document and canvas layouts, and how should content order and layout be preserved? Are drawing and handwriting in scope?
4. What schema syntax and editing interface should be used, and how are schemas assigned, revised, and shared? At what scope and time does automatic enforcement apply, and how does it interact with manual overrides and undo?
5. What exact AI scopes are offered, including artistic text additions, reorganization, and summarization? How do preview, acceptance, undo, and concurrent editing work?
6. What are the requirements for encryption, backups, telemetry, remote assets, AI data-sharing consent, and future sync?
7. How should flashback ranking, exclusions, scheduling, and customization work? When is local semantic or sentiment analysis worth its cost?
8. What permissions, compatibility guarantees, and isolation should the document API and future plugins provide?
9. Which inexpensive Windows reference device should be used for acceptance? What collection sizes, frame-time thresholds, memory/CPU budgets, and quality settings define acceptance?
10. Which text serialization and open-source license should Noted use?

## Development collaboration

The user permits sub-agents during development. This is a development workflow preference and does not imply that the app itself needs a multi-agent architecture.

The user authorized proceeding with implementation. The first prototype targets the core editing and persistence workflow, using Rust + Tauri and a TypeScript editor. Prototype format and editor choices remain revisable based on correctness and performance results; low-end hardware acceptance must not be claimed from development-machine tests alone.

### Initial implementation record

The first Windows prototype uses Tiptap for Markdown-assisted editing, per-note JSON files for canonical content, and a rebuildable SQLite FTS index. It supports titles, folders and nested folder creation, tags, daily notes, stable note links, and three deterministic presentation presets. Human edits use serialized, debounced document snapshots with revision and file-fingerprint checks. These are prototype implementation choices, not a finalized plugin format or AI editing API.

The prototype does not yet implement the general schema engine, folder overview notes, deletion workflows, backlinks, canvas, AI, flashbacks, or sync. Performance and correctness evidence, including remaining validation gaps, is maintained in [docs/performance.md](docs/performance.md). The architecture and current collection limits are described in [docs/architecture.md](docs/architecture.md).

### Core text editing upgrade

The user requested established note-editor text functionality before further artistic or AI work. The implemented baseline now includes paragraph/H1–H6 styles; bold, italic, underline, strikethrough, highlight, inline code, subscript/superscript and bounded text colors; alignment; quotes, code blocks and dividers; bullet, numbered and nested checkbox lists; table editing; URL and note links; clear inline formatting; undo/redo; and literal current-note find/replace. Toolbar controls track active, mixed and unavailable states rather than appearing identical regardless of selection.

All three built-in presets allow independent paragraph indentation from zero to eight steps. Alt+0 through Alt+8 sets the exact level for selected paragraphs in a single undoable action. Paper and Compact also allow heading indentation. Outline keeps headings aligned. Lists use structural nesting. Explicit automatic schema rules take priority. Imported Logseq rows keep their anchors and can be outdented through inherited levels independently of sibling rows.

The local Editor setting **Indent one level on Enter** is on by default. Enter after text creates a deeper paragraph inside the same saved rich-text object. Keep the object ID, logical order and layout position. At the limit, stay at that depth. Enter on a blank indented line and Backspace at the start of an indented paragraph reduce depth. Shift+Enter retains the normal line break. Tables, code and lists keep their specialized editing behavior.

Vim is a separate local option. Normal and characterwise Visual j/k follow rendered rows, retain the horizontal goal through short lines and accept counts. Linewise selections and edit operators keep logical paragraph semantics. Normal Enter opens a child for typing when enabled. The o/O commands open siblings at the same level. Keep the mode and current depth visible in the writing toolbar. Movement leaves document history untouched.

These features are offline and do not invoke AI. Text formatting and indentation preserve words; replacement, insertion and deletion are explicit human editing actions. This is the first implemented policy subset, not the general user-defined schema engine. The comparison with Obsidian, Logseq, Notion and Joplin and the precise remaining gaps are in [docs/editor-feature-audit.md](docs/editor-feature-audit.md).

### Component editor comparison and retained implementation

The user authorized implementing multiple non-React approaches, testing them and retaining the best fit. A single Tiptap document with focused component extensions is now retained after comparison with a GrapesJS/Tiptap custom-rich-text integration. Reproducible workloads and observations are in [the experiment](experiments/editor-comparison/README.md) and [results](experiments/editor-comparison/RESULTS.md). The experiment is not imported into the app.

The implemented slice includes directly editable text panels, copied local images and GIFs, width/alignment/appearance controls, flow reordering, pointer resizing, unwrapping, and shared text/layout undo. Panels and images can independently use guided flow or free placement, with drag handles, numeric coordinates and layer controls. Independent panels can be added without grouping existing text. The document surface scrolls vertically and horizontally to reach freely positioned components; switching back to flow preserves words. This is a scrollable mixed-layout surface, not a complete zoomable drawing canvas.

Imported PNG/JPEG/WebP/GIF images have byte/dimension limits, note-owned storage, near-viewport loading and native validation. GIF frame count and total canvas work are also bounded. Fade, float and pulse are controlled animation presets; global pause, system reduced motion, background visibility and offscreen detection control playback. GIFs use a static poster when paused and restart when resumed; per-GIF FPS caps are not implemented. Text and image links support stable note targets and validated HTTP(S) URLs; image links use Ctrl/Cmd-click to preserve normal selection. Web links open in the system browser on explicit activation.

Component operations preserve text; image insertion does not replace selected words. Existing plain notes remain readable. Arbitrary JavaScript authoring/execution, extensible component registration, AI scope enforcement, general animation timelines and asset garbage collection remain separate work; this slice is not the final document/plugin API.


### Document V2, schemas and interactive components - approved October 31, resumed November 3, 2026

The user explicitly requested implementation of the document/layout/component plan. This supersedes the earlier proposal-only status for this milestone. Approved defaults are flowing text on a free-placement root, scrolling overflow, schema suggestions by default, opt-in automatic rules, and controlled-toolkit JavaScript components. Existing note IDs, assets, connections and supported authored content remain preserved.

The implementation provides separate content objects and logical reading order, nested free/column/row/grid containers, a single editor/history, lazy V1 migration with pre-V2 backups, revision-checked scoped operations, immutable schema/component definitions, schema preview/application, and an explicitly enabled QuickJS Worker runtime. The runtime uses one verified pinned WASM artifact, an independent 64 MiB total WASM ceiling, eight-context limit, bounded messages/output and a terminating host watchdog. State changes are undoable; animation is transient and pauses while typing, hidden, offscreen, on battery or under reduced motion.

This is a verified prototype stage. Conservative proposal geometry checks do not prove actual rendered text height, contrast or all nested overlaps. Broad drawing/zoom tools, cloud AI, app-wide plugins and sync remain outside this milestone. Native and browser integration evidence and the remaining performance/acceptance gates are recorded in [document-model.md](docs/document-model.md).


### Render validation, portable recovery and hardware gates - November 3, 2026

The user requested all three follow-up tasks. The prototype now provides actual rendered geometry/contrast validation for supported inert proposals and schema suggestions, with digest-bound one-use native approval. Dynamic-component proposals are explicitly refused because arbitrary future widget states cannot be proven by a static render. Direct human editing/component interaction remains supported; cloud AI is not connected.

Workspace backups now preserve original notes/recovery copies, assets, definitions and every saved relationship/revision in a checksummed archive. Restore is deliberately side by side into a new folder and fresh profile; existing destinations, profiles and personal notes are not overwritten or imported as execution approval. Partial copies are guarded against opening.

Actual inexpensive-hardware acceptance remains blocked: only the Ryzen 9 8945HS/31.3 GiB Windows development machine is connected, and the target configuration/resource budgets remain unresolved. A checksummed portable benchmark kit now records actual host information and explicitly distinguishes CPU sensitivity tests from real reference hardware. Current-host scheduling observations and sampled memory are evidence, not certification. See [the hardware report](docs/reference-benchmark.md).


### Daily-use alpha and selected-folder agent bridge — approved November 3, 2026

Redley explicitly authorized the four proposed roadmap items and requested folders of notes available to an agent on demand. The implemented first slice provides reversible individual-note Trash/Restore, cycle/stale-checked folder rename/move, keep-both conflict recovery with assets, a combined schema/layout preset gallery with rendered preview and shared Undo, an offline daily original-note review feed, and an optional agent-assisted formatting request/reply workflow.

The practical integration is a local stdio MCP companion. Selected exact folder IDs are opt-in, descendants require separate selection, retrieval is read-only and revocation is checked live. Explicit one-note formatting requests expire after 24 hours and allow only validated presentation proposals, never automatic canonical changes. Agent account configuration, provider spending, external transmissions and installation into the current hosted chat are not implicit in building the feature. No credentials, global/client configuration changes, remote listeners or model calls were created during implementation. Portable restore cannot reactivate access.

The local protocol and native request → reply → rendered preview → accept → Undo flow are tested with disposable notes and a deterministic reply. External model generation and hosted-chat/Dot plugin connection remain unverified/unconfigured. A concrete user choice of client and folders is needed to connect personal notes. Actual inexpensive-hardware acceptance remains blocked independently. Current behavior and evidence supersede older historical prototype omissions: [daily-use alpha](docs/daily-use-alpha.md), [agent integration](docs/agent-integration.md).


### Migration idea assessed — November 3, 2026 (proposal only)

Redley suggested transitioning notes from Obsidian and Logseq. The assessment recommends a shared staged importer with explicit source profiles, two-pass identity/link mapping, local asset copying, retained source bytes and per-item loss reports. Noted currently has Markdown typing shortcuts and its own backup restore, but no general note-library importer. Cross-note heading/block targets and backup-aware archival provenance are necessary dependencies for reliable block-reference and attachment migration. Obsidian, Logseq file graphs, Logseq DB exports and Markdown Mirror must not be treated as identical formats.

Recommended order: block targets/provenance → generic Markdown and Obsidian → Logseq file graphs → versioned DB/EDN/Mirror adapters. First publication should open a separate migrated workspace, preserve sources, and leave agent sharing disabled. This is a documented proposal only: no importer was implemented and no personal vault was inspected or changed. See [migration design, primary references and acceptance tests](docs/migration-plan.md).


### Local registration and hosted-chat request — November 3, 2026

After the user chose local Codex/ChatGPT desktop, the installed client's supported MCP command registered `noted` for the existing default Noted workspace. No note-sharing policy was enabled or note content transmitted. Session refresh/discovery remains distinct from configuration registration.

The user also requested this hosted chat. The existing stdio server is suitable for a separately approved private Secure MCP Tunnel. A default-off hosted audience permission and `--audience hosted` now prevent local folder selections from implicitly authorizing that transport. A handshake-only readiness checker reads no notes, creates no credentials and makes no network calls. The hosted chat remains unconnected pending the user's chosen account/tunnel/runtime credential and plugin approval. See [setup and verification boundaries](docs/hosted-chat-setup.md). This is not authorization to create credentials, accept agreements or publish a remote endpoint.

### Offline migration and real model verification — November 3, 2026

The approved milestone implementation now adds staged Markdown/Obsidian/Logseq file-graph imports, explicit loss review, native heading/block targets, separate-workspace publication, source checksum verification, archived originals and backup-aware provenance. No personal source was inspected. DB/EDN/Mirror and import-into-existing-library remain future adapters. See docs/migration-plan.md for actual supported behavior and limits, superseding the earlier proposal-only status.

A real GPT-6.1 Sol/medium test used the official Codex CLI's existing ChatGPT sign-in and only synthetic notes. The unselected synthetic note was refused; a proposal was queued without modifying canonical content; native rendered preview, acceptance and Undo preserved wording. Inference was at OpenAI, not on-device. The personal default sharing policy remains disabled. Hosted-chat access still needs a supported account/tunnel/plugin setup, and real inexpensive-hardware acceptance remains unavailable. The earlier subscription UI pause was resolved by clarification that the deferral concerned Afterglow. See docs/milestone-verification.md.


### Subscription controls resumed after scope clarification

The later deferral applied to Afterglow, not Noted. The authorized Noted controls are now implemented: explicit **Send this saved note using ChatGPT**, existing official Codex ChatGPT sign-in only, fixed GPT-6.1 Sol/medium, one temporary static-note snapshot (64 KiB maximum), one running job, cancellation and a three-minute timeout. The model has only the temporary formatting-request/proposal tools; no other notes or personal sharing policy are copied. No API-key fallback, credentials or hosted-chat access is added. Proposals still require rendered preview and explicit acceptance; nothing auto-applies.

Passive polling checks local job/proposal status while its dialog is open and does not initiate model calls. Transport heartbeat is separate from sharing policy and never claims this hosted chat is verified. Hosted-chat activation still requires its separate account/tunnel/plugin setup and approval. Earlier references to deferral describe the prior checkpoint, superseded by this clarification.

Current validation: 160 frontend tests and 83 desktop/native tests pass (four optional model/corpus tests skipped). The Windows release and matching agent companion build successfully. Live native subscription evidence is retained in ignored `output/subscription-live-start.log` and `output/subscription-live-finish.log`.

### Approved AI workflow simplification — November 3, 2026

Delivered default flow: Describe change → Generate proposal → automatically validated visual comparison → Apply / Reject, with visible Undo. External-agent queue controls and technical operation JSON move under Advanced. Exact active requests and cached proposals are reused, single-job execution is idempotent, history distinguishes expired/outdated/duplicate states, and MCP discovery omits legacy duplicates non-destructively. Close retains a proposal; explicit Reject leaves notes unchanged. Cancellation removes the owned one-note request. Consent, one-note scope, static-note limits, reading-order/content protection, multi-theme/width rendering, stale-preview rejection and shared editor history remain enforced. No automatic transmission, persistent credentials or access expansion is enabled. See docs/ai-formatting.md.

### Development companion compatibility repair

The reported Windows path error was traced to a stale debug agent rejecting `allowHosted`, followed by a missing-proposal file check. Debug and release hooks now build a matching companion. Jobs preflight protocol capabilities before transmission, and missing/incompatible companion and missing-proposal outcomes are explained directly. The user's existing development binary passed a real synthetic generation after rebuilding its companion, without personal-note access or credential changes. Native regression suite: 87 passed, four optional tests ignored.


### 2026-11-04: Free-placement schemas and per-request document guidance

Implemented schema format 2 with optional free-placement policy and a complete static Noted document as immutable guidance. Added Free Placement builtin; local example capture; rules-only defaults; explicit per-request full-guide consent; schema-specific request identity; formal adherence enforcement in MCP/native replies and frontend review; rendered schema previews and undoable layout application. Typography-only schema format 1 remains compatible. Guidance is descriptive presentation data, not executable instructions or automatically inferred constraints. Full-guide cap is 128 KiB; dynamic components, direct Word/PDF guides and image-byte transmission are unsupported. No automatic transmission, additional folder sharing or hosted-chat access is enabled.

Verified on Windows with 173 frontend / 91 native tests, actual rendered preview and saved Undo, native definition reopening, and a live synthetic full-guide Codex proposal followed by Apply / Undo. Four optional model-pack tests remain ignored. No personal-note transmission or additional sharing was enabled.


### 2026-11-04: initial AI component suggestions and hosted setup metadata

Implemented tool-free one-note component generation through the existing signed-in Codex route; inert request-scoped definitions; explicit exact-hash sandbox preview with temporary state; disabled insertion and Undo. No ambient execution, saved approvals or folder-access expansion is granted. Existing static formatting/widget-layout restrictions remain. Verified with 175 frontend / 93 native checks, Windows UI lifecycle and a live synthetic model proposal. Added a copyable hosted-audience launch command and rechecked official tunnel requirements; hosted activation remains pending account/runtime/client/plugin approval, not deployed. The Logseq SQLite export was examined by file metadata only; no database was opened/imported. A separate public-format/synthetic-fixture adapter investigation is now authorized under an importer-only content boundary.


### 2026-11-04: importer-only SQLite compatibility foundation

Implemented a bounded immutable SQLite/Transit EAVT snapshot reader with public-format schema aliases, ordered pending-transaction replay, sanitized counts-only diagnostics and synthetic integrity/non-disclosure tests. It neither publishes notes nor calls AI. Under the user's importer-only authorization, the selected export restored structurally but stopped on unmapped authored-node attribute values; generated counts remain in ignored local diagnostics. Original bytes, size, modification time and sidecar presence were verified unchanged; no graph content was exposed to an AI.

SQLite conversion/publication is still blocked on a fidelity adapter and a deny policy covering every AI path, including explicit one-note requests, schema guidance and local embeddings. No personal import, private destination folder, access-policy change or exclusion guarantee has been completed. Existing app import supports exported Markdown/Obsidian/Logseq file graphs only. See [SQLite status and publication gates](docs/logseq-sqlite.md).


### 2026-11-04: private SQLite conversion and comprehensive AI denial

Implemented a supported static-graph converter, local raster materialization, original database/image archives, native count reconciliation and lock-owned recoverable publication into a new private folder. Hard note/folder denial covers local/hosted MCP, explicit requests, subscription/component jobs, schema provenance and embeddings. It survives moves, recovery, asset copies and backup restore; malformed policy fails closed. A compatibility fence prevents older installed clients from ignoring the policy. Private notes show a clear disabled AI state. Protocol 5 requires a matching privacy-aware companion.

Synthetic end-to-end publication, both MCP audiences, interruption/recovery, source recovery and source integrity pass. The real software-only preflight remains blocked on missing local asset files plus unsupported source constructs; nothing was published or shared, no personal access policy changed, and source bytes/mtime/sidecars remained unchanged. Complete asset input and remaining fidelity gates are required; this is not a claim that the personal migration succeeded. See [SQLite status](docs/logseq-sqlite.md) and [AI exclusion](docs/ai-privacy.md). Hosted credentials/activation remain pending user setup and approval.
