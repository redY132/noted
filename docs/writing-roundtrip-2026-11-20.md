# Writing round-trip and recovery focus

The ordinary generated workflow passed before changes: create a note in a
nested folder, title Enter, type Unicode, switch through Quick open, Back,
continue typing, save and reload. Latest text, title, folder and editor focus
survived. Floating graph opening also matches its existing tests: it keeps the
graph available around the new source. That established behavior is retained.

Two failure/recovery focus defects were reproduced using disposable revisions:

1. A generated external save caused New note's pre-navigation save to fail.
   The original draft correctly remained open, but newNote unconditionally
   selected its old title (range 0–28), inviting typing in the wrong field.
2. Keep both preserved both versions and opened the new recovered copy, but
   left keyboard focus outside the editor.

Creation now selects the new title only after navigate returns success. On
failure it restores the original connected control or the editor's own focus
method, without overriding newer user focus, a modal or a detached editor.
Keep both restores the recovered editor after the library refresh, provided
the editor is still current, no modal is open and focus is otherwise on body.
This also runs when the refresh itself fails; the existing error remains.
Recovery focus is scheduled on the next animation frame so native dialog
focus restoration finishes first. It checks editor identity/destruction,
modal state and whether focus is on body or an inactive/hidden control;
newer intentional focus remains untouched.

Inert unit fixtures verify success, failure, retained title selection, newer
focus and detached-editor safety. The guarded native writing-roundtrip flow
verifies actual nested creation, Unicode persistence before switching, history,
reopen, failed-create focus/selection/draft, Undo/Redo, external-version safety,
Keep both identity separation and recovered-editor focus. All original gates
remain. Exact results, hashes and owned-process cleanup are recorded in output.

No original notes, imports/assets, AI visibility, account or hosted connection
is accessed or changed. No live model, desktop control, push or deployment.
