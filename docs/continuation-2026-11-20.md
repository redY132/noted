# November 20 checkpoint

Started at 06:20 UTC from clean c988789. User cutoff: 13:00 UTC;
no push, deployment, private note access or desktop screen control.

Observed gap: Writing tools search had no arrow-key route into results and no
direct execution for a unique match. Added Down to the first enabled command,
Up back to the query, and Up/Down between enabled commands. Enter from a
nonempty query runs only its single enabled result. Empty/ambiguous queries,
composition, held-key repeats and modifier chords do not execute a command.
Pin buttons keep normal Tab behavior. Original command handlers and destructive
confirmations remain authoritative. No new panel or visual redesign.

Synthetic unit coverage and the guarded native toolbox workflow include the
new keyboard path and cancellation without document changes. Exact final
results and preview identity are recorded in output/nov20-checkpoint.json.
The Antislop skill package was unavailable through skills.read; existing
DESIGN.md direction and previously loaded During rules remain applicable.

Next bounded passes: (1) inspect hotbar behavior with large pinned sets and
keyboard scrolling; (2) inspect deep directory back-navigation focus; (3)
review empty-note onboarding using generated data. Choose only demonstrated
problems. Physical hardware, real account integration and private-data tests
remain outside this checkpoint. If the execution turn ends early, this is the
handoff rather than a claim of continuous work until the cutoff.

## Second checkpoint: customization focus

Deep-folder ArrowLeft already restores the parent folder target; existing
synthetic navigation tests pass. A confirmed customization defect was fixed:
Unpin replaced the focused row and left keyboard focus outside the workflow.
It now focuses the next row's Unpin control, the previous row when removing
the last entry, or Customize hotbar when the list becomes empty. First/last/
empty removal are covered by a real DOM regression. The guarded native pass
also fills the hotbar to its 24-pin capacity and traverses enabled controls in
a narrow viewport, checking that each focused target remains visible.

Antislop became available again as package e6/skills/antislop. The user's
During mode and the existing design direction continue; this pass adds no
visual treatment or panel. No empty-note defect has been established: the
existing empty state already provides Create note.

The 24-pin native check exposed actual clipping rather than an incorrect
assertion: at 390px, the paragraph tool extended to x=319.55 while its strip
ended at x=233.08. Labels grew after the browser's initial focus scroll.
Added owned observation of the focused tool and its strip, coalesced to one
animation frame. Only strip.scrollLeft changes. Focus exit and controller
teardown disconnect observation. A generated browser trial checks all enabled
targets with normal and reduced motion and verifies unchanged document scroll.
The original strict native visibility assertion remains intact. The first
native attempt failed and is retained in output/resume-nov20-focus-status.json;
the corrected matching run is separately recorded as resume-nov20-scroll.
