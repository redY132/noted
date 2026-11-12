# Overnight document and customization work

Requested window: November 12, 2026, until 14:00 UTC (9 AM Eastern).
Starting revision: 6ac7a24, clean checkout. No user-facing progress messages
before the requested morning report; progress is recorded here instead.

## Morning change list

- Added custom text colors with hex/picker input, light/dark contrast examples,
  Cancel, default-color reset and exact Undo/Redo.
- Added Paragraph appearance: system/serif/monospace typeface, size, line height,
  paragraph spacing and named/custom backgrounds. Blank fields keep current
  values; typography and background reset independently. Enabled automatic
  schema rules remain authoritative.
- Added configurable starting table dimensions and header choice. Both custom
  and quick 3x3 insertion preserve selected prose and place the caret in the
  first new cell.
- Added device-only Full/Narrow/Comfortable/Wide writing columns, independent
  persistence/reset and horizontal access to free-placement content.
- Preserved the visible reading passage through width changes, repeated window
  resizing and Back/Forward, without remounting the editor or changing history.
- Made Clear text formatting retain web/note links and paragraph structure;
  Unlink remains the explicit destination-removal action.
- Fixed exact dialog selection, including disjoint table cells, whole-document
  selection and deliberate future typing marks. Paragraph/table dialogs now
  retain their original target even when a pending Find result moves selection.
- Kept Cancel/Apply reachable while dialog options scroll; named the web-link
  dialog; fixed compact toolbar wrapping/sideways overflow in short windows.
- Kept graph DOM targets stable through asynchronous link updates and resize,
  preserving the delivered progressive explorer, graph gestures and chrome
  selection behavior.
- Replaced quadratic bulk paragraph restyling with a bounded-span transaction;
  added real native large-document editing, save/reopen and typing measurements.
- Updated local Help, specification and portable usage instructions. No account,
  model access, sharing permission, private import or note-format migration was
  added or changed.

The latest accepted application checkpoint is `8521382` (details below).
Local commits after `15d3835` have not been pushed: automatic approval review
rejected that action, and it has not been retried. A final documentation/package
checkpoint is recorded separately once independently verified.

Privacy and delivery: only generated fixtures, no private sources or imported
note contents, no models/sign-in, no AI-visibility changes. Preserve current
explorer, graph, editor-space and selection behavior. Follow ordinary verified
commit/push/private-package workflow. Anti-slop During remains active.

## Plan and findings, 05:50 UTC

The document already supports rich text, editable schemas and undoable layouts.
The toolbar exposes palette colors but disables Custom even though the existing
safe-color extension supports normalized hex colors. First improvement: make
custom color an accessible, cancelable selection-aware workflow with exact
Undo/Redo and save/reopen validation. Keep changes narrow and inspect the next
useful document customization gap after this passes.

Current acceptance: pending implementation and synthetic verification. No
completed improvement or hardware certification is claimed by this plan.

## Implementation checkpoint, 05:52 UTC

Custom text-color dialog implemented with normalized hex input, native picker,
light/dark paper samples and measured contrast labels. Three added real-editor
tests pass preview/cancel, Apply/default/Undo/Redo, invalid input, stale or closed
targets, caret-only typing and disabled code-block selection. Type-check passes.
Native persistence/reopen and rendered accessibility checks remain pending.

Next coherent improvement: device-local writing width in Appearance. The
existing editor always stretches across the available document pane. Offer
Full, Narrow, Comfortable and Wide without changing authored layout or history.
Default stays Full. Validate persistence/storage failure and free-placement
scrolling, preserving the explorer and editor identity during width changes.

## Browser checkpoint

All 331 frontend tests pass, including three custom-color and two device-width
regressions. The generated browser writing workflow passes its color preview,
cancel, invalid input, exact Undo/Redo, save/reopen, device preference reopen,
reset and free-canvas scrolling checks, plus eight Light/Dark/viewport/text-size
profiles. Desktop and narrow screenshots were inspected. The test now creates
a fresh generated note each run so a prior color does not make reapplication a
no-op. No production behavior was changed to accommodate the test.

Matching Windows packaging and native workflow remain pending at this checkpoint.

## First verified checkpoint, 06:13 UTC

Committed and pushed `15d383562f80ae82850ebe14fa9e3c858ca15c98`.
Native passed 81 explorer/selection checks over ten profiles, ten cached-proposal
checks over six profiles, and 31 writing-customization checks over eight profiles.
The writing run verifies exact Undo/Redo, cancellation, invalid values, native
save/reopen, device preference reopen/reset and horizontal access to a generated
free-placement panel. Owned native app closed; model runner and sharing disabled.

Verified archive: `Noted-alpha-20261112-011040-15d3835.zip`, 36 payloads.
SHA-256: `b13ff883c7d1233535aa11302edb08b2fbb89001f43f3b79a0658261580fd06b`.
GUI SHA-256: `f9530dd708ef0eed04964e29337ea49f817cb2ce81b0c9387a24f2098e4de02d`.
Reports: ignored `output/overnight-first-status.json`, build/native logs and the
exact writing log recorded in `output/progressive-native-state.json`.

The first foreground build lost its tool session before producing a new binary;
ownership metadata confirmed no remaining Noted build process and the previous
executable timestamp. A hidden owned helper resumed it with explicit status and
completion recording. The verified run completed at 06:11:29 UTC. Nothing was
retried against an uncertain personal workspace or live model.

## Next bounded pass: paragraph typography

Typeface, size, line height and paragraph spacing already exist in the document
schema attributes, but manual selection formatting lacks an accessible direct
control. Add a focused Paragraph appearance dialog using these existing fields:
filled fields change selected paragraphs/headings, blank fields keep them;
inherited typography resets only local type overrides. Preserve words, inline
marks, IDs, reading order, schemas, assets and shared Undo. Refuse unsupported
table/code selections and stale dialogs atomically. Automatic schema rules stay
in control; expose that restriction rather than silently overriding it. Preview
uses clearly labeled example text and changes no note until Apply.

## Paragraph typography browser checkpoint

Implemented direct manual typeface, size, line-height and spacing using existing
schemaStyle attributes. The dialog shows current/mixed hints, previews example
text without editing, and isolates Apply/reset in Undo. Reset preserves color,
indentation and inline marks. Automatic schema fields are disabled/explained;
unsupported table/code and changed documents are refused atomically.

All 336 frontend tests pass. The generated writing/browser workflow passes 62
checks over eight profiles, now including paragraph preview/cancel, invalid
values, exact Apply/Undo/Redo and save/reopen. Interface text in both dialogs
meets measured 4.5:1; authored color examples deliberately show their chosen
color with a readable contrast warning. Dialogs fit, keep 44px controls and
scroll at 200% text. Desktop and narrow paragraph screenshots were inspected.
Matching native verification is pending for this second checkpoint.

The synthetic table fixture initially had a syntax error, corrected before
acceptance. A foreground preview service also ended with its tool session; its
failed reload was recorded, and only the known local synthetic preview was
restarted through an owned hidden helper. No assertion was removed or weakened.

## Second verified checkpoint

Local commit `64be5b6f4802374a022fa2e141912c59956c54eb` passed native
81 explorer/selection checks, ten cached-proposal checks, and 62 writing checks
over eight profiles. The helper completed at 06:28:08 UTC and closed its own app.
All 336 frontend tests pass. The matching 36-payload archive is
`Noted-alpha-20261112-012721-64be5b6.zip`.
SHA-256: `2ad342e99e8141cce7dc64c5ed0ff8b03a8b4117c2edaa877c93ae854ba489c7`.
GUI SHA-256: `45b68f29dec8622bef1f4f217fd415401548439fbcf310476afb8582ab9412b3`.

Publication blocker: automatic approval review denied the ordinary push of
64be5b6 to the remote main branch because it did not accept the repository's
standing workflow as explicit user authorization for this external commitment.
The push did not execute. No retry or indirect push is permitted without new
relevant authorization. The earlier 15d3835 push was confirmed successful.
Local implementation, tests and private preview builds can continue. Defer the
user-facing report/approval question until the requested 9 AM report.

## Next bounded writing pass

Existing table creation is fixed at 3x3, requiring repetitive row/column actions
for other sizes. Add a custom-table insertion option while retaining quick 3x3.
Use the installed table factory and existing document format; preserve selected
prose by inserting after the chosen paragraph rather than replacing words.
Expose starting rows/columns and header-row choice, show an empty-table preview,
and validate cancellation, exact Undo/Redo, persistence and safe context checks.
Keep publication paused; no remote push or deployment is part of this pass.

## Table browser checkpoint

Implemented custom starting dimensions and optional header in the existing Table
actions menu, retaining quick 3x3. The local insertion chooser allows 1–20 rows
and 1–12 columns per insertion; existing row/column actions can grow it later.
These are UI starting limits, not whole-app performance budgets or hardware claims.
Preview is inert and empty; accepted insertion preserves selected words and
places the caret in the first cell. It refuses unsupported/stale contexts.

A synthetic regression demonstrated that the old quick 3x3 action replaced the
selected word "Keep", leaving " these selected words". Both table routes now
insert after the chosen paragraph. The regression passes without weakening the
word-preservation assertion. No personal note was accessed to find this behavior.

All 340 frontend tests pass. The browser writing workflow passes 85 checks over
eight profiles before its additional table Tab/Shift Tab checks. It covers
custom size/header, preview/cancel, invalid dimensions, exact Undo/Redo, native
document-format roundtrip through the browser adapter, responsive dialogs and
measured AA interface text. Matching native table verification remains pending.

The final browser table pass also verifies Tab and Shift Tab in the inserted
table: 87 checks pass over the same eight profiles. Screenshot inspection found
an inherited column direction on the header checkbox label; its explicit row
direction was corrected before the native checkpoint.

## Native table checkpoint and graph stability finding

The `c570e33` package built and passed archive integrity, but its native gate
stopped before the writing stage: an explorer graph node disappeared between
visibility and hit-box inspection while async links arrived. This was a failed
gate, not a passed table acceptance. The owned native fixture app closed and its
exact log remains in `output/overnight-tables-native.log` / the generated trial.

A deterministic regression reproduced replacement of unchanged graph buttons
when links arrived or the canvas resized. The controller now separates graph
physics changes from node markup changes, retaining hit targets and an active
drag when the same nodes remain. A second regression verifies dragging survives
link arrival and does not turn into a note-opening click. Graph data loading now
sets aria-busy; the native interaction waits for completed data as well as settled
physics. Existing drag/open assertions remain unchanged. All 13 graph unit tests
pass, including the two new regressions. Full frontend/browser and matching
native revalidation are pending at this exact work-log checkpoint.

Graph-fix preflight: all 342 frontend tests and the unchanged 80-check browser
explorer gate now pass. The two new graph tests demonstrated the prior DOM
replacement failure and verify stable hit targets, retained dragging and no
accidental opening. The source is ready for matching native revalidation;
publication remains blocked and has not been retried.

## Verified table/graph checkpoint and bulk typography follow-up

Local `62ea3e8f7b63fa20bcea3d23c377175c966e9cb6` passed the complete native gate:
81 explorer/selection checks, ten cached-proposal checks, 87 writing checks over
eight profiles. Owned app closed, no model/shared access enabled. Archive
`Noted-alpha-20261112-015653-62ea3e8.zip` has 36 verified payloads and SHA-256
`15c1ba53aac63d07a5e0052db7a612c34f2f01fa2979be75e9e0c69943e5fde4`.
GUI SHA-256: `9e110ea715a335cf5ba622b42ef1649a80bd1e5477378d528ef29a317d93e42f`.
The prior c570e33 failed gate is superseded by this matching successful run.

A bounded Node/jsdom probe of the new typography workflow found 1,500 selected
paragraphs took about 801ms to style, versus 117ms for 500. Ordinary caret edits
remained around 2–3ms in that isolated harness. These measurements include editor
and toolbar model operations, not native rendering/disk/whole-app performance
or reference hardware. Exact Undo passed at each size. The multi-step formatting
transaction causes changed-range mapping overhead as selection size grows.

The follow-up batches multiple attribute-only changes into one mapping while
preserving immutable content, IDs, root metadata and exact selection type/offsets.
Single-paragraph edits retain the small existing operation. A 200-paragraph
regression checks full-selection preservation, exact Undo and a single mapping;
all prior safety and schema-rule validation remains. Validation is pending.

The optimized isolated probe passed exact Undo at 100/500/1,500 paragraphs.
Observed Apply times changed from 23.9/117.3/800.7ms to 16.9/54.8/193.9ms;
1,500-paragraph Undo/Redo changed from 729/945ms to 153/177ms. These are separate
Node/jsdom probes on this host, not paired statistical claims or native app
acceptance. Caret-operation medians remained around 2ms. Geometry/observers are
stubbed; no workspace, disk saves or model are involved. Reproduce with
`node --experimental-strip-types scripts/benchmark-paragraph-typography.mjs`.
Raw before/after measurements remain in ignored output files.

All 343 frontend tests and 87 browser writing checks pass after batching. The
real browser fixture now has two paragraphs so Apply/Undo/Redo and native-format
roundtrip exercise the multi-paragraph path. Matching native revalidation is
pending for this optimization.

Review refinement: the one-mapping edit is restricted to the changed paragraph
span, including valid nested slices. Replacing the entire document could cause
automatic schema processing in unselected paragraphs. Added regressions verify
automatic rules affect selected paragraphs only, nested container attributes
remain intact, and later content is untouched. This preserves scope as well as
selection/history and still avoids thousands of mapping steps.

## Verified typography scope and reading continuity

The scoped batching checkpoint `a1719007ebd21dba3362ff0069a2551544ab5548`
passed all 345 frontend tests and the matching native gate: 81 explorer checks,
ten cached-proposal checks and 87 writing checks. The 36-payload archive
`Noted-alpha-20261112-022606-a171900.zip` independently verified with SHA-256
`33dad49d857add58d65fcbc25f330ca3343af5d716dbf3bf34f9e8af710f6cd3`.
Its GUI SHA-256 is
`ea128af3f3f811dc1e688004a467d5c424e3698f0579989925914bdf9958680f`.
The owned fixture app closed. This is a verified local checkpoint; remote push
remains denied and was not retried.

A generated 140-paragraph reading probe found a real width-change problem:
Comfortable to Narrow kept the old pixel scroll position while the passage
moved by 4,781.8px. A separate history probe found 2,367.5px drift after opening
another generated note, changing width, and returning with Back. Both results
are isolated synthetic browser observations, not private-note or hardware data.

The fix retains a live reading point through reflow without changing selection,
focus, content or Undo. It follows the dock's width transition within a bounded
600ms/40-frame window and releases DOM references when settled, superseded,
hidden or interrupted by input. Session history stores only numeric positions
and offsets, and uses them only for the same saved revision. Changed revisions
and non-text widgets retain the existing bounded pixel fallback. Modal/popover
occlusion is handled through underlying geometry, without hiding the UI.

The repeated probes measured -0.20px width drift and -0.50px history drift.
The maintained browser regression passes 45 checks across Light/Dark,
1280x900, 800x600, 390x840 and 800x360, with normal/reduced motion, Back/Forward,
repeated visits, dock closing, rapid width changes, input interruption,
selection, exact Undo/Redo and saved-content preservation. Its generated note
is first saved through the normal editor projection: the first harness attempt
compared V1 fixture JSON against canonical V2 after editing and failed that
comparison. This was a fixture-baseline problem, not loss of document content;
the full-projection Undo and exact saved V2 assertions remain in place.
Matching native reading verification is pending at this checkpoint.

Reading-continuity preflight: all 352 frontend tests, strict typecheck,
production frontend build and native-wrapper syntax checks pass. The browser
reading gate passes all 45 checks. The production bundle still emits its
existing large-chunk warning; no warning threshold was changed.

## Verified reading checkpoint and link-preserving cleanup

`b461531bb98222c8b2ced312bc5b07216a6152d1` passed its matching native
gate: 81 explorer checks, ten cached-proposal checks, 87 writing checks and all
45 reading checks across four profiles. Native passage drift was -0.20px in
the 1280px profile and zero in the other three. The owned fixture app closed.
Archive `Noted-alpha-20261112-031000-b461531.zip` has 36 verified payloads,
SHA-256 `8efd16664335aa28b2dc61c677d35f3f3bf830b9be5140d864050c80d36c7e62`;
GUI SHA-256 `c1241daa57226e903c17d498cfd6d22cf731e0455d742ae2d24aa1c17465877c`.

The next concrete editor issue was reproduced on a new synthetic linked note:
Clear text formatting removed its URL destination as well as bold. A regression
with both a web link and a native note/block link failed with an empty link list.
This contradicts the separate Unlink action and the product's link-preservation
goal. Clear now targets only presentation marks, retaining destinations, words,
block styles and structure. It handles disjoint table-cell selections and stored
marks at the caret; no visual marks means the control is disabled. The command
has a separate Undo boundary and keyboard activation returns to note content.
Native verification of this refinement is pending.

The Clear refinement passes all 356 frontend tests, strict typecheck and
production build, plus 97 writing browser checks over eight profiles. Four new
unit regressions cover links/full projection, caret/stored marks, prior typing
and disjoint table cells. The table fixture was corrected to provide stable
generated table/row/cell IDs before its Undo baseline; the exact comparison was
not relaxed. The native/browser selection-state check waits for the actual
selection-change event before testing Unlink availability, rather than assuming
the asynchronous browser event has already reached the editor.

The `dee52b5` native gate passed 81 explorer, ten cached-proposal and all 97
writing checks, including link preservation and explicit Unlink after reopening.
It failed in the separate reading harness's final Redo assertion after 42
checks; every measured reading profile and exact Undo passed. The assertion
assumed Control+Home had put the synthetic insertion at the document start.
The maintained check now captures the actual edited projection and requires
Redo to restore it exactly, plus an explicit generated-insertion assertion.
This is stronger content evidence and does not assume an asynchronous browser
selection event completed at a particular location. The failed state is retained
in `output/overnight-clear-links-failed-native-state.json`; the owned app closed.
No application change was made in response to this harness assertion.

## Next bounded customization improvement

The existing safe `noteBackground` attribute is rendered by the editor and
accepted by native storage, but has no ordinary manual authoring control.
Make it available in the existing Paragraph appearance dialog, alongside type
settings: keep/inherit, named colors and normalized hex. Preview/cancel remains
non-mutating; Apply changes selected paragraphs/headings atomically and shares
the existing scoped batching/Undo path. Typography reset must preserve the
background. This uses the existing document format and renderer, without
imports, private notes, model access or new account/permission changes.

The corrected Redo harness checkpoint `40672d85d8cebd9f2fc59b59a0ac0481bc20532a`
passed the complete native gate: 81 explorer, ten cached-proposal, 97 writing
and 46 reading checks. Archive `Noted-alpha-20261112-032232-40672d8.zip` has
36 verified payloads and SHA-256
`bb5b757c46585b50966161ea87b8b070780e08182d43b6ade0f9d09ab365bba8`.
The owned fixture app closed. The earlier failed gate remains recorded and
superseded; no remote push was retried.

Paragraph backgrounds are now implemented through that existing model. Four
added real-editor regressions cover combined changes/exact Undo, preview/cancel
and short-hex normalization, independent inheritance/reset, invalid inputs and
automatic-rule boundaries. All 42 editor-UI tests and typecheck pass. The first
browser pass passed 100 writing checks across eight profiles, including saved
backgrounds and custom fields in Light/Dark/narrow/200% text. The maintained
workflow now additionally verifies each reset and its exact Undo/Redo.

Background preflight completed: all 360 frontend tests, strict typecheck and
production build pass. All 105 browser writing checks pass, retaining the prior
97 assertions and exercising independent background/typography resets. Matching
native packaging and UI validation are the next gate.

## Verified background checkpoint and exact formatting selections

`c369aab4c5f86e231f8f36428e3dc8f7a232f84a` passed the matching native gate:
81 explorer checks, ten cached-proposal checks, 105 writing checks and 46 reading
checks. The 36-payload archive `Noted-alpha-20261112-033154-c369aab.zip` verified
with SHA-256 `05d9532ad33406072eb0a43639989f2c5b2b0a9f4a226c715273901e858e1954`;
GUI SHA-256 `771b2a53e19e690d2c1352ef484c58dc82229ae928d0175122df47458893423f`.
The owned fixture app closed. Backgrounds, independent resets, exact Undo/Redo
and saved native reopen are verified, not merely browser-adapter behavior.

Three new real-editor regressions exposed a concrete custom-color problem:
the dialog converted whole-document and disjoint table-cell selections to one
text range, and dropped deliberate stored bold/link marks before future typing.
All three failed before the fix; the table case also emitted a TextSelection
endpoint warning. The URL dialog used the same outer-bounds restoration.

Both dialogs now retain a selection bookmark and stored marks, restoring them
only for the same editor and unchanged document. Custom color/default affects
only chosen cells; URL formatting retains the same scope. A newly inserted URL
label inherits current bold/color and other supported inline marks. Five added
unit regressions cover full selection, selected cells, stored marks, selected
URL cells and new-link-label inheritance. All 47 editor-UI tests pass.

The guarded browser workflow passes 26 checks across Light/Dark, using actual
pointer plus Shift selection of a table's middle column. It checks Cancel,
Apply/default color, unchanged outside cells, exact independent Undo/Redo,
selected-cell URL scope, native-format save/reopen and styled label insertion.
Matching native validation remains pending for this selection refinement.

Selection preflight completed: all 365 frontend tests, strict typecheck,
production build and native-wrapper syntax check pass. The pointer-driven
26-check browser selection workflow passes. Previous writer/reading assertions
are retained for the matching native gate.

## Verified selection checkpoint and active window resizing

`8b2ac139302223576f8fcbf85d59299f132b8eea` passed the complete matching native
gate: 81 explorer, ten cached-proposal, 105 writing, 46 reading and all 26
pointer-driven formatting-selection checks. The 36-payload archive
`Noted-alpha-20261112-034435-8b2ac13.zip` verified with SHA-256
`45a3b9158e290fc10096f693a8558d551c49a2951ee034272e01e03bfd11a4d3`.
The owned fixture app closed, with runner/sharing disabled throughout.

A further generated 140-paragraph probe reproduced in-place window-resize drift:
changing 1400x900 to 800x600 left the old scroll pixels and moved the reading
passage 3,613.84px. This is distinct from Back/Forward restoration. The bounded
follow-up samples the visible logical position once per frame and caches only
numbers plus a note/layout-generation stamp. It restores on viewport resize,
then uses the existing bounded settling controller. No note body, editor or
DOM Range is retained in that cache; it is invalidated by edits, navigation,
input interruption, hidden views and disposal. Selection/focus/Undo stay intact.
The repeat probe measured -0.16px drift. Maintained regression/native acceptance
is pending at this checkpoint.

Viewport-continuity browser acceptance passes 58 reading checks across four
Light/Dark/normal/reduced-motion profiles, including narrowing/widening the
active note and returning to the original viewport. Observed passage drift
stays within 0.40px and returns within 0px in those profiles; text selection,
exact Undo/Redo and saved content stay unchanged. Three numeric-cache tests
cover frame coalescing, copied scalars, navigation/edit/input invalidation,
hidden views and disposal. The shared coordinate restore also has an explicit
no-focus/no-selection-transaction assertion. Native acceptance remains pending.

Viewport preflight completed: all 368 frontend tests, strict typecheck and
production build pass. The 58-check browser reading regression passes without
relaxing earlier width/history/Undo assertions. Matching native revalidation
is the next gate.

## Verified viewport checkpoint and visible authoring actions

`fa36c173e52f8da1c5f18c04ddcad885ce5eb988` passed the full matching native
gate: 81 explorer, ten cached-proposal, 105 writing, 58 reading and 26
format-selection checks. Archive `Noted-alpha-20261112-035736-fa36c17.zip`
verified all 36 payloads with SHA-256
`f2a6f82130c3a58f51792b8786ee25c4fe1cc53d6ab8c6854ae7a9c92a8e8491`.
The owned fixture app closed; no models, sharing or personal workspace were used.

Rendered native inspection found Paragraph appearance's Apply below the fold
at 800x560. A browser geometry probe measured Apply at y=605..649 while the
dialog ended at y=548. The three authoring dialogs now keep Cancel, validation
and Apply visible while the named, keyboard-focusable options region scrolls.
The repeat measured Apply at y=483..527 inside the same dialog. The controls,
workflow, note content and Undo remain unchanged.

The expanded keyboard test initially read End's scroll position before native
smooth scrolling settled: it was 0 immediately and 327px after 300ms. The
regression waits for the actual end position and visible focused field; it does
not relax keyboard or document-position assertions. The new 800x360 profile
also exposed real toolbar overflow: inherited flex-column wrapping put rows
sideways and an uncontained screen-reader label extended the root to 819px.
The bar now stays a vertical stack and owns absolute-label positioning. Row
wrapping and all accessible labels remain. Full revalidation is pending.

Authoring-dialog preflight passes all 368 frontend tests, strict typecheck,
production build and 169 browser writing checks over twelve profiles. The
expanded profiles include 800x360 and 390x840 at 200% text in both themes. Every
enabled options field is traversed with Tab and must be fully visible; Cancel,
validation and Apply stay within the dialog while the document's own scroll
position remains unchanged. Browser screenshots were inspected at short and
large-text sizes. The final workflow also exercises each real Cancel button,
native color-input events, keyboard Enter submission and Escape closing.

The completed authoring-actions checkpoint is
`5def74c03e3bf09f685169c26b3fff06a000fc4f`. It passed all 368 frontend tests
and matching native checks: 81 explorer, ten cached proposals, 170 writing over
twelve profiles, 58 reading and 26 formatting-selection checks. Archive
`Noted-alpha-20261112-041920-5def74c.zip` verified all 36 payloads with SHA-256
`195c6d569a8d8d3d575444a34fae0b3d712b12c3b98f59022db66d7efdced2fc`.
The owned fixture app closed. Native color input events are tested; the OS
picker popup itself remains outside the supported automation route.

The same rendered review found the older web-link dialog had no accessible
name and Apply at y=363..396 outside its y=17..343 viewport at 800x360.
It now uses a heading-bound accessible name and the same visible-action layout
and named options region. The redundant uppercase label is removed; URL
validation, selected-cell scope, typing-style inheritance and cancellation are
preserved. A separate generated long-note probe measured zero reading drift for
both the old Cancel and Escape paths, so no cancellation behavior change was
made or claimed. The web-link dialog joins the twelve responsive/theme/text-size
profiles, with every field reached by Tab and no external links followed.

Web-link preflight passes all 368 frontend tests, strict typecheck and production
build. The maintained browser workflow passes 206 writing checks across twelve
profiles, including its accessible dialog name, interface AA contrast, visible
actions, local keyboard scrolling and no document scroll changes. The short
geometry probe now places Apply at y=283..327 inside y=12..348.

## Repeated-resize acceptance refinement

The `b3cb6e8` native run passed 81 explorer, ten cached-proposal and all 206
writing checks, but stopped in the separate reading gate; its owned app closed
and the exact state is retained in
`output/overnight-url-authoring-failed-native-state.json`. That failed full gate
was not treated as delivery acceptance. Formatting-selection checks were not
reached in that run.

Expanded generated tracing showed a strict passage assertion could run before
the corresponding window resize event had even been delivered. The old fixed
200ms delay was therefore not a reliable completion condition. The maintained
gate now requires the actual event, requested dimensions and settled geometry,
then applies the same 3px passage threshold. It also repeats each outward/return
transition twice more; no content, selection or Undo assertion was relaxed.
The scalar-only diagnostic instrumentation has been removed from production.

The controller also keeps one logical point through its own restoration scroll
events rather than choosing another word from the reflowed line. User input,
edits and destination jumps invalidate it. Navigation refresh waits for the
owned restoration rather than cancelling it. Only numeric coordinates survive
settling; DOM ranges release promptly. The 600ms limit uses elapsed time rather
than assuming a display frame rate. New regressions exercise these ownership,
refresh and timing boundaries, including a modeled fast-frame sequence.

The updated browser gate passes all 74 reading checks across four profiles,
with the same strict geometry/content/selection assertions and repeated
transitions. Full matching native revalidation remains pending.

## Bounded large-writing validation plan

After the normal gate, run one native functional assay at 300 and 1,500
generated paragraphs. Apply paragraph appearance, require one exact Undo/Redo,
save/reload the full native document and type a 24-character generated burst in
the middle passage. Require every inserted/original character and stable ID,
then Undo and restore the exact saved document. The optional harness uses the
same exact workspace, disabled runner/sharing and owned-app cleanup guards.

Record same-process profile reload, action-to-two-frame completion, save and
keydown-to-two-frame timings with the method stated. These include harness and
rendering overhead on this desktop, not physical input latency, a calibrated
budget, whole-app resource acceptance or inexpensive hardware certification.
No repeated memory soak, personal workspace or live model is involved.

Stable-resize checkpoint `2fb10f0c279d4b743ab28b94c1fb827de32dd8f5` passed all
373 frontend tests and the complete matching native gate: 81 explorer, ten
cached-proposal, 206 writing, 74 reading and 26 formatting-selection checks.
The 36-payload archive `Noted-alpha-20261112-050848-2fb10f0.zip` verified with
SHA-256 `e4bf2f35a52d8b88638a84adc27f41edeb2d3a78e833265b1d7923d2fc716e5f`.
The owned fixture app closed. The earlier `b3cb6e8` gate is superseded by this
matching successful run. The supplemental large-writing assay is optional and
tracked separately from those already passed functional checks.

## Native large-writing result, 10:18 UTC

Harness revision `98850c7c20ca9e7539ab5e2ba09dc05e994be8bc` (application behavior
unchanged from `2fb10f0`) passed the complete 397-check native gate and 21
supplemental large-writing assertions. Both 300 and 1,500 generated paragraphs
preserved every character and stable ID, exact Apply/Undo/Redo, native
save/reload, the 24-character typing burst and restoration of saved content.
The owned fixture app closed. The verified 36-payload archive is
`Noted-alpha-20261112-051623-98850c7.zip`, SHA-256
`8336fb79c654cf1c9cc003ba3f4771acaf7c0b48d798d5f23071e19c681b000c`.

One native run per size on this desktop measured Apply-to-two-rendered-frames
at 85.6ms / 181ms; profile reload at 164.1ms / 243.9ms; native save completion
at 70.5ms / 269.8ms. The 24-key burst took 578ms / 716.2ms; keydown-to-two-frame
median was 10.5ms / 11.9ms and p95 18.2ms / 18.5ms. These include automation and
render overhead and are not physical input latency, startup benchmarks,
resource budgets or entry-level hardware certification. Exact logs and profile
measurements are in `output/overnight-large-writing-native-state.json`.

## Modal target reliability, 10:36 UTC

Three new real-editor regressions failed before the fix: Paragraph appearance
styled the later selection, Insert table inserted after the later paragraph,
and paragraph styling discarded deliberate bold for subsequent typing. Find's
existing 150ms timer can create this selection-only change after a modal opens.
No document edit is necessary to trigger it. The red evidence is retained in
`output/overnight-modal-target-before.log`.

Both dialogs now capture the exact selection bookmark and stored typing marks,
validate the original editable editor and unchanged document, and restore that
target before Apply. Paragraph-only attribute edits also restore typing marks.
No-op restoration avoids unnecessary transactions in the ordinary path. All
50 editing UI tests pass after the fix. The native regression will deliberately
let a pending Find select the second paragraph while each dialog is open and
require the original target, independent typing Undo and exact content Undo.
The writing fixture now includes accented, Japanese, emoji and combining-mark
text in its existing exact preservation/save/reopen assertions. Matching full
checks and native acceptance remain pending for this change.

## Captured-target acceptance, 10:42 UTC

`85213824a75c6678c7ef005e0749efbd6f9f3698` passed all 376 frontend tests,
strict TypeScript and production build. Both updated JS harnesses pass syntax
checks; the changed package script parses; all 20 portable fixtures pass,
including actual curated documents and rejection of their missing dependency.
The existing >500kB bundle warning remains visible and its limit was unchanged.

The complete matching native gate passed 405 checks: 81 explorer over ten
profiles, ten cached-proposal over six, 206 writing over twelve, 74 reading over
four and 34 exact-selection checks over two. The last eight selection checks
exercise actual pending Find timers, correct original targets, retained bold,
separate typing Undo and exact appearance/table Undo. The Unicode fixture also
passes native exact-content preservation and save/reopen. An additional 21
large-writing assertions passed at 300 and 1,500 paragraphs (426 total).
The owned app closed and no live model was run.

Matching archive: `Noted-alpha-20261112-053950-8521382.zip`, 36 payloads,
SHA-256 `9981a7d64548a9a7b24eae0aa88a1a78b7fd3a3c94969ea4f30b85fac0fa3431`.
GUI SHA-256 `11ab1a048e43672919a145dd28acb59e3621f75a388f543edbb2998cf5693979`.
Durable results: `output/overnight-modal-target-status.json`, its build/native
logs and `output/overnight-modal-target-native-state.json`.

On this final application checkpoint the single native 300 / 1,500 paragraph
assay measured Apply-to-two-frame completion at 77.5 / 180.8ms, native save at
66.6 / 265.1ms and same-profile reload at 178.1 / 238.8ms. The 24-key burst took
566 / 700.9ms, with keydown-to-two-frame p95 18.5 / 19ms. These retain the method
and limitations stated above; no performance budget or hardware acceptance is
inferred. No repeated memory soak was added.

## Design delivery gate

Scope: overnight writing controls and their existing shell integrations.
Evidence: the 376-test frontend suite, matching 405-check native workflow and
21-check large-writing assay above, plus generated screenshot inspection at
Light/Dark desktop, short and narrow/200%-text sizes. This is an application
DOM/UI gate, not native OS-popup, physical IME or screen-reader certification.
User-authored colors are previewed honestly with contrast warnings; arbitrary
note presentation is not claimed to meet interface AA.

- R-02 PASS: new authoring copy has no em dashes; source/help copy reviewed.
- R-03 PASS: twelve native authoring profiles enforce viewport bounds and no root overflow, including 390px/200% text and 800x360.
- R-17 PASS: performance numbers identify the actual generated assay and method; no invented adoption or uptime statistics.
- R-18 PASS: no testimonials, people, avatars or endorsements added.
- R-23 PASS: no visual assets or navigation structure invented; existing controls and authorized writing routes reused.
- R-24 PASS: help/spec links resolve through actual-curated-documents packaging fixtures and independent archive verification.
- R-25 PASS: authoring interface text meets 4.5:1 in every native Light/Dark profile; deliberately chosen text-color examples display measured warnings.
- R-26 PASS: custom color, typography/background, table, reset, Cancel, Apply and Undo routes exercised; no dead controls added.
- R-27 PASS: invalid hex/range, unchanged/closed editor, unsupported code/table and automatic-rule states have validation or disabled controls, covered in real-editor tests.
- R-28 PASS: no FAQ or generic filler added; Help describes actual local workflows.
- R-32 PASS: native Tab/Enter/Escape, scroll-region focus, visible focus, exact editor selection and Undo checks pass.
- R-33 PASS: production edits use source patches; no external rewriting or generated CSS injection scripts.
- R-34 PASS: all four authoring dialogs pass Light and Dark at six viewport/text configurations each.
- R-35 PASS: production app built and native application controls exercised with recorded guarded fixtures; OS picker popup remains explicitly outside this DOM automation coverage.
- R-36 PASS: no security/hardware certification or unmeasured speed claims; resource budgets remain unresolved.
- R-37 PASS: DESIGN.md declares the existing Noted direction and During rules before implementation.
- R-38 PASS: all test content is explicitly generated; no invented product proof or realistic customer content.
- R-39 PASS: labeled native fields/buttons, 44px targets, named dialogs/regions and disabled/error states verified; retained shell reduced-motion checks pass.
- R-40 PASS: no new media or third-party rendering scripts; reported timings come from the guarded native assay.
- R-01 PASS: no gradient/glow added; neutral surfaces keep attention on authored text (DESIGN.md).
- R-04 PASS: no generic decorative icons added; existing editing controls keep their semantic names.
- R-06 PASS: system interface type retained; serif/monospace are explicit authored choices, not decorative interface labels.
- R-07 PASS: only the literal empty table uses a grid; no background pattern added.
- R-08 PASS: no decorative arrows added; existing Find/history arrows retain navigation functions.
- R-09 PASS: no promotional badges or capsules added.
- R-10 PASS: no glass/translucent layers added; one native dialog is open at a time.
- R-12 PASS: existing dialog elevation retained; no per-control shadow treatment added.
- R-13 PASS: no glow effects added.
- R-14 PASS: controls follow editing tasks rather than repeated feature cards; no card grid added.
- R-19 PASS: no new authoring animation; explorer motion retains interruption and reduced-motion coverage.
- R-22 PASS: no generic illustration added.
- Dials PASS: DESIGN.md fixes ENERGY 1 / RHYTHM 2 / MOTION 2 for sustained writing.
- Dial consistency PASS: quiet authoring dialogs reuse the shell; only existing navigation uses fluid motion.
- Focal point PASS: the document is primary; when editing a setting, the single named dialog becomes the focus.
- Whitespace PASS: centered writing widths and separated option/action areas serve reading and keyboard access.
- Accent PASS: the existing interface accent marks interaction; extra colors appear only as deliberate authored content/examples.
- Motif PASS: continuous explorer-to-document surface and authored page typography remain intact in native screenshots.
- Design Read PASS: DESIGN.md's opening overnight section records audience, visual language and dials.
- C-1 PASS: type, layout, spacing, selection and reset decisions have written task-specific reasons in DESIGN.md.
- C-2 PASS: every new route has functional native/real-editor assertions and an explicit outcome.
- C-3 PASS: dialogs contain only editing controls, literal examples and relevant guidance; no template sections added.
- C-4 PASS: native theme/viewport/200%-text, keyboard, stale-context and cancellation checks pass; unsupported OS-popup conditions remain listed separately.
- C-5 PASS: all claimed counts/timings reference actual logs; no fabricated proof.
- R-05 PASS: existing application composition preserved; no landing-page or feature-card template added.
- R-11 PASS: existing field/button/dialog shapes retained; no uniform pill styling added.
- R-15 PASS: concrete actions name Apply appearance, Insert table, Use inherited typography and Use default color.
- R-16 PASS: new controls/help describe behavior without AI marketing slogans.
- R-20 PASS: Noted's continuous dock, saved-link graph and expressive document remain the product structure; no replacement visual identity.
- R-21 PASS: existing System/Light/Dark choices retained and both explicit modes tested.
- R-29 PASS: neutral chrome plus existing accent retained; custom colors are authored note data rather than competing interface accents.
- R-30 PASS: no other product's layout, assets or branding copied.
- R-31 PASS: DESIGN.md records one-line reasons for width, typography, table preview, contrast examples, actions and selection/reading ownership.

## Preview and remaining acceptance gates

Extract the entire latest accepted archive into a local folder and run
`noted.exe`; keep its companion executables beside it. There is no launcher
script or installer. Windows x64 and WebView2 are required. A normal launch uses
the ordinary workspace; all automated validation instead used a fresh generated
workspace and separate profile with runner/sharing disabled. Do not run two
writers on one workspace. The portable README explains the explicit disposable
workspace/profile environment options. No public deployment or automatic update
was performed.

Still unverified: actual inexpensive reference hardware and agreed whole-app
resource budgets; native OS dialog cancellation/destination/write failure and
the platform color-picker popup (mandated node_repl route unavailable); physical
IME/screen-reader behavior; live model/account/hosted integration. No private
source import or private-note behavior was accessed or certified. Rust core
tests have not been rerun in this writing-only pass; matching Rust companions
were rebuilt and native editing/persistence flows passed. Earlier failed gates
remain recorded above and are superseded only by the specified complete passes.
The pre-existing production bundle-size warning remains open.

At this checkpoint there is no demonstrated remaining defect in the completed
writing flow that warrants another speculative feature or repeated soak. Keep a
stable checkpoint and the existing privacy boundary for the morning handoff.

## Reconnection recovery and next bounded pass, 16:10 UTC

The resumed checkout is clean at `cf7c99f`. Contrary to the incomplete handoff,
the saved final build/native reports record a completed run, not an uncertain
export or build. Independently reverified the existing 36-payload archive and
SHA-256 `6fa248b1445a95b853fcb196174c169cdc2ac75c5bd9b154e3f659d8484693a6`.
The matching final native report confirms 426 passed checks and owned-app
cleanup. No uncertain mutation or generation was repeated. The former report
timer is no longer running, and the expired deadline is not reused.

The next concrete source finding is in Note presets: closing while flush is
pending still starts rendering; superseded render attempts share one host and
can overwrite a newer preview; stale completions surface irrelevant errors.
Apply also ignores the false return from a newly read-only editor. Scope the
continuation to this existing customization workflow: own and invalidate each
preview, suppress duplicate work, preserve error/retry and original content,
and keep the named dialog's actions reachable while options/preview scroll.
Use real-editor deferred-controller regressions, then actual preset
Preview/Cancel/Apply/Undo/Redo/save/reopen and responsive keyboard checks in a
new guarded native fixture. Keep all prior assertions and privacy boundaries.
Remote push remains denied and has not been retried.

Preset controller evidence: six of seven new real-editor tests failed before
the behavioral fix (`output/resume-presets-before.log`), including close during
flush, duplicate work, stale host replacement, success-status invalidation,
read-only Apply and late errors. All seven passed after the fix; three further
tests cover note switching while saving, edits during render and successful
retry. The controller now captures the starting note and preset, gives each
render an isolated host, drops superseded continuations silently and checks
editability/content/view again before accepting or applying a result. Closing
does not claim to abort a native save or an already-running renderer; its late
result is disposed rather than accepted. No live renderer behavior or geometry
is inferred from jsdom. Matching native checks remain pending.

Preset preflight passes all 386 frontend tests, TypeScript and production build,
all ten deferred real-editor controller tests, JS/PowerShell syntax checks and
all 20 curated portable fixtures. The matching Windows gate now includes all
three real rendered presets, exact Undo/Redo, native persistence, immediate
Close, stale viewport rejection and ten Light/Dark/viewport/text-size profiles.
No expired deadline is used by the new owned checkpoint helper. This checkpoint
is local; no remote push was attempted.

The first new native gate at `88cdc0c` passed all existing 405 checks, then
rejected the first real preset preview with `A container clips authored text`.
This full gate is a failure, retained in
`output/resume-presets-failed-native-state.json`; its owned app closed. It is
not a validated replacement for the prior accepted package.

A separate fresh generated browser fixture reproduced it and recorded only
scalar geometry. The offending one-pixel hidden span is Tiptap's assistive
checkbox label, confirmed in the installed task-item source, not authored text.
Validation now derives ranges from every nonblank document text run and checks
that each DOM range exactly matches its source string. Every existing contrast,
visibility, opacity, clipping, reachability and overlap check remains in place.
Checkbox accessibility labels stay intact. Added regressions require a changed
DOM projection to fail closed, and native negative cases deliberately hide and
clip authored text and require rejection without content changes. The browser
diagnostic wrappers are scoped and restored; no production tracing is added.

The same positive browser check then exposed the existing completed-task
paragraph opacity of 0.7, which correctly violates the validator's authored-text
opacity requirement. Removed that inherited display fade, retaining the checked
box, strike-through, words and authored colors. No note data changes. Added a
third deliberate translucent-authored-text negative case; the strict opacity
rule remains unchanged rather than excluding completed task bodies.

The generated browser recheck now passes Lecture, Project and Journal across
their four distinct Light/Dark width profiles (the current width equals the
wide reference, so duplicate widths are deduplicated). All three deliberate
hidden/clipped/translucent authored-text cases are rejected. Original content
is unchanged. UI copy now describes different widths rather than claiming every
run necessarily has three distinct widths. Matching native acceptance is still
pending and the failed `88cdc0c` artifact remains unaccepted.

The corrected `00ef963` native run again passed the existing 405 assertions,
immediate Close and all six authored-text negative assertions, then completed a
real Lecture preview. Its next composite Apply assertion failed because the
test searched for `data-type=taskItem`; the installed live node view exposes
`li[data-checked]` and does not add that serializer-only `data-type`. Saved the
exact failed run in `output/resume-preset-render-failed-native-state.json`.
The owned app closed. This is a harness defect, not evidence of changed words.
The corrected assertion now requires the exact stable task ID and checked model
state plus the actual checked input and its accessible label. No word/link or
history assertion is removed. Responsive profiles now load a real checked
preview before inspecting scrolling/actions instead of only the empty gallery.

`37e249a` then passed all three real native preset previews, Apply, exact
Undo/Redo, preserved checked task models/visible controls/labels, six negative
authored-text checks and stale-viewport rejection. It stopped on save/reopen;
the exact report is retained in
`output/resume-preset-acceptance-failed-native-state.json`, with app cleanup.
The generated v2 file's schema-policy keys are ordered `enabledRules, mode`,
whereas the in-memory projection creates `mode, enabledRules`. JSON objects do
not carry member ordering. The persistence check now compares a canonical tree,
sorting only object keys and preserving every value and array order. Exact
Undo/Redo comparisons remain unchanged. Added preset round-trip assertions
through the real document adapter and native-style key ordering; any material
tree change still fails. Also restrict radio navigation to the preset group so
the checked task inside the preview is not mistaken for a selected preset.
The new authored-range tests additionally cover code, nested panels, hard
breaks and table cells, without including node-view controls.

The extra round-trip unit initially failed because its raw Editor fixture left
`readingOrder` empty, unlike the application's migrated canonical document.
The diff shows only initialization to its three existing IDs. Initialize this
fixture's reading metadata through the same adapter before taking its original
snapshot; exact tree and Undo assertions are retained. The actual generated
native file has the expected 19 objects in order and one column root, with no
extra trailing block (the editor disables the trailing-node extension).
No application serialization change is made to satisfy a fixture mismatch.

## Resumed preset acceptance, 17:06 UTC

`e1315f87e34cd9126002ea38dad8517ea79baf03` passed the complete matching native
gate: 405 existing checks plus 68 preset checks (473 total). All three presets
pass real Preview/Apply, complete-tree save/reopen, exact Undo/Redo, preserved
words/links/task state and accessible checkbox labels. All three authored-text
negative cases remain rejected. Ten responsive Light/Dark profiles include
800x360, 390px width, 200% text, normal/reduced motion, actual checked previews,
keyboard choice, local scrolling, cancellation, unchanged editor selection and
preview release. Minimum interface text contrast was 12.758:1 Light and
10.809:1 Dark. The owned fixture app closed. No live model or personal workspace
was used. The diagnostic browser and its exact owned Vite process also closed.

The accepted intermediate 36-payload archive is
`Noted-alpha-20261112-120351-e1315f8.zip`, SHA-256
`66d2a304ec0554ca3f512fdcf84b9d3f7a64d4e456499a83cc46c6e8478cae8a`;
GUI SHA-256 `b18c62ee378cb663cc7a3e337b7ca1e22f66f2ef402ff02d5a89edf728b32684`.
Exact durable evidence: `output/resume-preset-complete-status.json` and
`output/resume-preset-complete-native-state.json`. Earlier failed gates are
retained above and superseded by this complete pass, not erased.

Visual inspection of the actual generated native screenshots found a final
selected-card outline contrast issue: the raw Graphite accent gives 2.10:1 on
the Dark surface. The same app contrast formula measures its existing readable
accent token at 5.04:1. The preset outline now uses that token, and the native
gate adds a 3:1 / 2px selection-indicator assertion to every profile. Final
matching package revalidation is pending for that scoped color change.

Resumed design gate, extending the detailed gate above:

- R-03 PASS: real checked previews and persistent actions fit all ten measured native viewport/theme/text profiles, including 800x360 and 390px at 200% text.
- R-25 PASS: measured interface text minima exceed 4.5:1 in both themes; selected-outline color uses the measured readable token rather than the 2.10:1 raw accent.
- R-26 PASS: all three actual preset routes pass Preview/Apply/Undo/Redo, native save/reopen and rejection/cancel paths; no inert mock preview is presented as working.
- R-27 PASS: saving/checking, validation failure/retry, stale note/view and read-only states are exercised in ten deferred controller tests and native negative cases.
- R-32 PASS: named dialog/options/preview/status regions, native radio choice, Preview/Apply keyboard activation, End scrolling and Escape preserve the original note and selection.
- R-34 PASS: Light/Dark layouts use the same tested controls, including enlarged-text and short/narrow windows.
- R-35 PASS: production Windows companions were rebuilt and their actual UI exercised; the exact matching run and artifact are recorded above, with final outline revalidation gated separately.
- R-36 PASS: no new performance/security/hardware claim; native large-writing measurements remain attributed to their earlier tested revision and are not rerun here.
- R-39 PASS: native labeled controls, 44px actions, perceivable status and preserved task accessibility labels; existing reduced-motion behavior remains tested.
- C-1 PASS: DESIGN.md explains ownership, pinned actions, real preview, completed-task readability and selected-state color decisions.
- C-2 PASS: actual native interactions and complete-tree assertions replace no behavior with stubs; injected controller renderers are identified as unit fixtures only.
- C-4 PASS: delayed/superseded results, note changes, read-only state, failure/retry and cancellation have explicit regressions; no check is claimed for the unavailable native OS-dialog route.
- C-5 PASS: counts, contrast and artifact identities above come from durable generated-fixture reports, not estimates.
- R-01 PASS: no gradient/glow added; existing neutral authoring surface retained.
- R-04 PASS: plain named radio choices use no new decorative icons or icon library.
- R-06 PASS: existing system interface typography retained; authored serif/mono options remain note properties.
- R-07 PASS: no background pattern or decorative grid added.
- R-08 PASS: no decorative arrows added; radio-key navigation uses native behavior.
- R-09 PASS: no badges/capsules added; real status is plain text.
- R-10 PASS: one native modal, without new translucent surfaces or glass layers.
- R-12 PASS: existing modal elevation retained; no repeated card shadows.
- R-13 PASS: no glow effects added.
- R-14 PASS: the three parallel named choices are alternatives for one editing action, not generic feature cards.
- R-19 PASS: no new animation; normal/reduced-motion native profiles pass.
- R-22 PASS: no illustration or generated visual asset added.
- R-05 PASS: existing document application composition retained without a page template.
- R-11 PASS: native control/dialog shapes retained; no uniform pill styling.
- R-15 PASS: actions explicitly name Preview, Apply preview and Close.
- R-16 PASS: source/help copy describes measured editing behavior without marketing slogans.
- R-20 PASS: the continuous explorer and expressive document remain the product structure in native screenshots.
- R-21 PASS: existing System/Light/Dark choice retained; both explicit modes tested.
- R-29 PASS: existing neutral palette and readable accent token reused.
- R-30 PASS: no other product's layout, assets or brand copied.
- R-31 PASS: DESIGN.md records reasons for ownership, layout, typography, preview and selected-state color.
- R-02 PASS: reviewed new preset/source/help copy contains no em dashes.
- R-17 PASS: only measured test/contrast results are reported, with exact source and logs.
- R-18 PASS: no testimonial, avatar or endorsement added.
- R-23 PASS: no new logo, image, navigation structure or unapproved asset created.
- R-24 PASS: actual curated-document dependencies pass package fixtures and archive verification.
- R-28 PASS: no generic FAQ added; Help documents the implemented workflow.
- R-33 PASS: production changes are direct source patches; diagnostic wrappers are temporary and restored.
- R-37 PASS: DESIGN.md declares During mode, audience, visual direction and dials before this pass.
- R-38 PASS: native/browser data is explicitly generated; no realistic customer proof fabricated.
- R-40 PASS: no new media/network script; no unmeasured performance number reported.
- Dials PASS: ENERGY 1 / RHYTHM 2 / MOTION 2 remain explicit in DESIGN.md.
- Dial consistency PASS: quiet authoring surfaces and existing interruptible navigation motion retained.
- Focal point PASS: the original document or its single real checked preview leads each view.
- Whitespace PASS: options/preview and persistent actions are separated by task, not filler sections.
- Accent PASS: existing readable accent identifies selected state and focus without another palette color.
- Motif PASS: the existing continuous explorer and authored page typography remain visible in native evidence.
- Design Read PASS: the existing document-editor read and the continuation's written direction precede implementation.

The continuation adds no Rust source, storage migration, credential, model call,
hosted connection or permission change. Rust core tests and the optional
large-writing assay are not rerun in this preset-only pass; matching release
companions and all existing native writing/navigation gates are rebuilt/run.
Entry-level hardware/resource-budget acceptance, physical IME/screen-reader and
native OS-dialog gates remain as previously listed. The bundle warning remains.
Remote push is still denied and has not been retried. The final accepted source,
archive hashes and cleanup state will be recorded in ignored output alongside
the final native report, without changing this tested implementation afterward.
