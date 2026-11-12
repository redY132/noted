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
