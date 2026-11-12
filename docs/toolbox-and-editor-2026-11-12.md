# Writing toolbox and interaction refinement

Authorized continuation, November 12, 2026. Starting checkout `34273fe`, clean;
389 frontend and 483 guarded native checks passed in its saved reports. No
pending generation or uncertain application mutation is resumed. Commits stay
local: the user explicitly says not to push.

## Intended result

Keep frequent text/note actions in one persistent, customizable icon-first
hotbar. Reuse real existing controls when pinned so selection, pressed/disabled
state, editing and Undo do not acquire a second implementation. Offer local
command search and frequency-based categories for everything else; no note
content is indexed by this search. Pin/unpin and keyboard-reorder preferences
belong to this device, with independent reset and storage-failure fallback.

Move infrequent presets, schemas, Document API, interactive components and note
motion into named tool/settings categories. Explain each before opening its
full controls. Keep Copy block link and Trash as clearly named icon actions;
Trash must remain deliberate and recoverable. Reveal labels on hover/focus,
retain touch-readable pinned commands and 44px primary targets. Preserve the
continuous progressive explorer, force graph and selectable note/editable text.

Schema selection should show a generated example document using the chosen
formal rules without changing the open note or transmitting a guide. Keep the
actual-note Preview/Apply/Undo workflow distinct. Popups need clear purposes,
reachable Close/actions, keyboard/focus handling and reduced-motion behavior.

Constrain all graph-camera mutation paths so a pan, zoom, coast, layout update
or resize cannot leave every graph node outside the reachable viewport. Keep
node coordinates untouched by camera correction. Diagnose the first gesture on
a newly created text panel and make its move handle usable immediately, with
preview-only pointer movement, one commit/Undo, keyboard and cancel paths.

## Implementation sequence

1. Reproduce and fix graph bounds and fresh-panel movement with focused model
   and real-editor regressions; retain existing drag, zoom and cancellation.
2. Add a command catalog, local hotbar preferences, actual-source control
   pinning, tool search/categories and accessible customization. Keep optional
   full text/layout inspectors reachable without primary advanced-button rows.
3. Add schema example rendering and grounded popup/tool descriptions; verify
   sample lifetime and that choosing a version does not edit the note.
4. Run full frontend/type/build checks and browser/native synthetic workflows:
   persistence/reset, pin/unpin/reorder/search, selection and Undo, touch/focus,
   narrow/short themes, graph bounds and immediate drag/save/reopen. Build and
   independently verify a matching local Windows preview. Inspect screenshots.

## Boundaries

Generated or explicitly synthetic fixtures only. No AI reads of original
Logseq SQLite, imported private note contents or source assets; do not modify
them or AI visibility. No real model, Codex client, sign-in, generation,
credential, account setup, deployment or remote push. Fresh test profiles have
runner and sharing disabled. Native system dialogs still require their
mandated tooling; do not bypass it. Record passed, failed, never-run and
uncertain stages separately and preserve unrelated changes.

## Inspection findings

The current camera applies raw translation for pointer panning, inertial coast
and cursor-centered zoom; Reset/Fit is the only recovery. The final view path
will enforce camera reachability rather than altering force positions.

`insertPanel` and wrapping create guided-flow panels by default, but the move
handle is hidden for flow placement and its pointer/key handlers return unless
placement is already free. A regression will test that exact fresh-node path,
plus a newly created free panel, before changing its gesture contract.

The existing app has several rows of text/layout/note actions and no complete
command palette. The hotbar will preserve their handlers and the existing
optional full inspectors; source buttons will be moved, not duplicated.
Schemas currently offer rule fields and a current-note proposal preview, but no
immediate generated example when choosing a saved definition.

## Implemented behavior

The shallow writing hotbar starts with Bold, Italic, Highlight, Paragraph
appearance, Text color, Link, New text panel and AI formatting. Tools opens
command search (`Ctrl+Shift+P`); the topbar writing-tools button is available
even when no note or hotbar is visible. Recommended sorts by local command-use
counts. Explicit pin order never changes automatically. Pin, Unpin, Move
earlier/later, visibility and Reset hotbar persist on this device. A malformed
or unavailable storage value falls back safely. Search examines fixed command
metadata only, never saved note contents or folder names.

Pinned buttons are the original controls, preserving pressed/disabled state,
selection and editing handlers. Optional full Text formatting and Layout tools
inspectors remain under View. Field commands reveal and focus the appropriate
inspector; contextual component fields explain when a selection is required.
Hover/focus reveals labels; coarse-pointer labels remain visible. The hotbar
scrolls horizontally inside its own strip, with 44px button targets. Focus mode
hides it temporarily without overwriting its preference.

Copy block link keeps its icon and announces completion separately. Trash
opens a cancellable confirmation with the note title before moving it; the
existing Trash/Restore workflow preserves identity, assets and connections.

Settings contains note-motion control and connection settings. Layout contains
presets and reusable schemas. Advanced contains Document API and interactive
components. Explanations appear in search results and the advanced dialogs:

- **Document API:** permission-scoped batches of structured JSON edits. Preview
  before Apply, with Undo. Local JSON editing requires no AI account.
- **Note motion:** device-level pause/resume for note animations and GIFs.
  Reduced motion takes precedence. It does not pause AI work. GIF playback
  resumes from its beginning.
- **Interactive components:** local scripted note blocks, such as counters or
  checklists. The readable fallback works while disabled; enabling an exact
  code version runs it in the restricted worker, without page, network or file
  access. This is not general application-plugin access.
- **Presets:** ready-made layouts for this note, with rendered preview, Apply
  and Undo. They preserve original wording and reading order.
- **Schemas/layouts:** versioned formal typography and optional free-placement
  rules. Selection shows a generated, read-only example document; it does not
  edit this note. Whole-document guides are descriptive local snapshots and
  require fresh consent before transmission. Actual-note Preview/Apply remains
  separate from the generated example.

Graph cameras now retain at least one actual node inside a reachable area,
including sparse graphs, zoom, coast, force updates and resize. The camera
correction does not change force coordinates. Panning uses incremental deltas,
so returning from a boundary does not require undoing a hidden overscroll.

Fresh text panels had two concrete problems: they defaulted to guided flow,
whose handle was hidden and whose gesture handlers returned immediately; their
new content also joined reading order only during later serialization. Panels
now expose their handle immediately and promote to free placement on the first
completed move. Pointer moves preview without document writes; release is one
Undo step. Cancel/Escape/blur restore the current model. Keyboard arrows and
Undo/Redo work while the handle has focus. New panel/content IDs and logical
order are established in the insertion transaction, preserving exact reopen.
Read-only document previews do not expose edit handles.

## Verification checkpoint

Focused real-editor regressions and generated browser workflows exercise
pinning/order/visibility/reset/reopen, source-button identity, search, disabled
commands, selected formatting/Undo, fresh drag/keyboard/cancel/save/reopen,
four schema examples, sample disposal, both themes at 1280×900, 640×600,
390×640 and 800×360, AA interface contrast, reachable Close, keyboard scrolling,
touch-emulated labels/44px targets/opening, motion settings, advanced dialogs,
scoped synthetic clipboard interception, bounded graph pan/zoom/resize and
confirmed Trash/Restore. Clipboard content is not read or modified: the test
temporarily intercepts `writeText` inside its disposable page and restores it.

The matching native gate is `Test-ProgressiveExplorer.ps1 -WritingCustomization
-Toolbox`; it retains all prior assertions and adds this pass. Native source,
archive identity and actual results are saved in ignored `output` reports.
This checkpoint document does not itself certify a later build or test run.
Physical touch/IME/screen-reader, original private data, live AI, entry-level
hardware budgets and native system-dialog gates remain outside these tests.
No remote push is authorized or attempted in this pass.
