# Overnight document and customization work

Requested window: November 12, 2026, until 14:00 UTC (9 AM Eastern).
Starting revision: 6ac7a24, clean checkout. No user-facing progress messages
before the requested morning report; progress is recorded here instead.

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
