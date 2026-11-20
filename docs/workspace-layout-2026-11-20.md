# Continuous dark workspace navigation

Starting checkpoint: verified 96c37e8. Before changing source, rendered a fresh
105-note, nested-folder workspace in Light/Dark at normal and narrow sizes.
The open dock left only 281.61px of editor at 1280px and 280px at 1000px.
Light mode also made the entire navigation white, contrary to the requested
continuous dark navigation surface.

Navigation now owns a scoped ink palette in both editor themes. Folders,
directory and graph retain transparent surfaces on that one background.
Editor colors, authored formatting, dialogs and global theme remain separate.
The existing accent hue is lifted against ink for focus and node boundaries;
the primary action uses its readable foreground for its focus outline.

The dock reserves 360px of writing width and caps at 1120px on large monitors.
At 1280px the graph stays 453.17px wide versus 467.19px before, while the editor
gains about 78px. At 1400px the editor gets 392px; at 1600px it gets 480px.
The graph remains the largest navigation region. These are layout measurements,
not hardware performance budgets.

There are three deliberate states with the same existing surfaces:

- Wide: parent directory, current directory, graph; editor on the right.
- 800–999px: directory stages above/below each other on the left, graph
  full-height on their right, editor in its own full-height column. The
  flowing branch ray follows the directory's below placement.
- Narrow or large interface text: retain the existing dock-above-editor
  reflow, with directories above their full-width graph.

The initial collapsed directory, progressive folder transitions, scrolling,
keyboard navigation, hover/focus graph linking, node dragging and note-open
closure remain. No extra panel, asset or divider/card treatment was added.

Before/after screenshots and geometry are in ignored output/nov20-layout-*.
Browser checks include 12 widths from 390 to 1920px. The expanded explorer
gate checks 16 theme/size/large-text profiles, 44px controls, computed text
contrast, dark continuous backgrounds, reserved writing width, graph bounds,
push rather than overlap, no page horizontal overflow, and unchanged document
JSON. Existing busy-graph, deep navigation and writing/recovery gates remain.
Exact matching native results, hashes and cleanup are recorded separately in
output; this document does not certify a later untested build.

Synthetic notes and isolated test profiles only. No private source/import
read, AI access change, live model, desktop control, push or publication.

## Directory and graph connection preview

Follow-up from 8190957: a title's pointer or keyboard preview traces its visible
saved links and neighboring graph nodes using the existing accent. Pointer
exit from a title into the directory gutter now clears that preview, instead
of leaving an old title highlighted until the whole list is exited. Leaving
with the pointer restores any keyboard target, otherwise the open note.
Summary refresh preserves a still-valid focused title. The open note has an
independent aria-current marker; preview never opens or selects it.
When an older preview occupies the bounded graph's spare slot, leaving it
restores the open note to that slot instead of permanently displacing it.
Keyboard scrolling can move another title beneath a stationary pointer. Those
layout-induced hover events cannot steal the keyboard preview; real pointer
movement resumes pointer preview.

No automatic scrolling, camera pan or zoom was introduced. The existing bounded
graph still includes late focused/hovered titles when needed and maintains its
normal force behavior. Previewing an already visible node does not relayout it.
The same caption, directory highlight and continuous ink layout remain.

Synthetic regression coverage now includes both directions of pointer preview,
keyboard departure, rapid switching, ordinary/reduced motion at 1280, 900 and
390px, unchanged content/scroll/camera, and actual graph activation by keyboard
and pointer. Opening from the graph already closes the explorer and displays
the note's folder/title breadcrumb; reopening the current directory marks the
open note. These working behaviors were retained rather than replaced with
automatic folder changes. Exact matching native results remain recorded in
ignored output/nov20-graph-* and output/resume-nov20-graph-*.

## Explicit recovery of the open note in the floating graph

Follow-up from 1dd83c1: Reset graph view still fits all visible notes, including
changing zoom. The new target-shaped Reveal open note action uses the existing
point-reveal helper to pan only as far as necessary, keeping zoom and editor
position. It is an explicit action, never a hover effect. If the editor's note
is missing from another note's graph, Reveal adds its already-available summary
to the temporary bounded graph without changing the source or saving relations.
Manual pan/zoom cancels any reveal following an in-flight force layout.

Reveal returns List view to the graph. View controls have 44px targets, and
their existing groups wrap on narrow windows with the hint kept above them.
No extra setting or panel is added. The unified navigator is unchanged.
At this checkpoint busy graph labels could still crowd at high zoom. Reveal
deliberately preserved that zoom; the separate label improvement below addresses
readability without changing Reveal or Reset.

The guarded graph-navigation smoke creates a generated 100-paragraph note with
45 saved connections. It tests a 46-note graph in ten Light/Dark, size and motion
profiles: real pointer hover, pan, zoom, explicit pointer/keyboard Reveal,
repeated Reveal, Reset, List view, reachable controls, icon contrast, connected
note actions, actual opening and Back reading-position restoration. A separate
case starts in another note's graph and verifies temporary addition of the open
note without saved relation changes. Exact native results and artifacts are
recorded in ignored output/nov20-reveal-* and output/resume-nov20-reveal-*.

Native validation exposed two harness timing races. Preset geometry was sampled
during the existing 360ms entrance scale, giving a transient 43.38px measurement
for a 44px button. The geometry check now waits for finite animations owned by
that dialog before retaining the same exact fit and 44px assertions. The graph
paging loop waits until each native request finishes before checking whether
the More button still exists. All original behavior, contrast and geometry
assertions remain; application motion and paging behavior were not changed.

## Readable graph labels without moving the graph

The floating Connections graph now draws labels in a screen-space layer above
its circles. Titles stay at 12px while pan, zoom, force positions and all node
targets retain their existing behavior. Long names wrap into at most two lines;
the second line retains a distinct ending when shortened. Full names remain in
each node's accessible name, native tooltip and the existing List view.

Open, source, keyboard-focused, hovered and selected note labels take priority.
Other titles appear only where they avoid labels, circles and graph controls.
Priority labels use nearby free positions, with additional rows available when
the ordinary anchors collide near an edge. Hover cannot reposition earlier open
or focused labels, change the camera, scroll the editor or open a note. The
noninteractive label layer leaves every circle and keyboard target available.
The hint explains that hover or focus reveals titles; no new controls are added.

The guarded native label smoke uses 45 generated connections with repeated and
long names, Unicode and distinct endings. It compares Light/Dark at 1280x900 and
390x640, both fitted and zoomed. The preserved 721a62d native baseline had 19
overlapping title pairs at desktop fit and 23 at narrow fit; narrow fit text
shrunk to 5px and desktop high-zoom text grew to roughly 69px. The regression
requires readable screen-space titles, no incidental title overlap, preserved
priority labels and zero title overlap in the generated priority views. It
checks native Tab, rapid pointer changes, unchanged node/camera/editor state,
normal/reduced motion, and List/resize/Reveal. Exact before/after IDs and metrics
are retained in ignored output/nov20-label-* evidence. This is bounded synthetic
desktop validation, not a guarantee that arbitrary dense graphs can display
every full title at once or an entry-level hardware acceptance test.

The first full native run also caught a test comparison defect after List,
resize and Reveal: one translation changed from 61.72756538214661 to
61.72756538214662, with exactly the same zoom and readable labels. The camera
assertion now compares all three numeric coordinates within 1e-9 rather than
requiring identical serialized SVG strings. No application behavior or other
assertion changed for that correction.

A second fresh profile caught an asynchronous motion-preference test race: the
old reduced-motion graph still reported settled before the new force update
started. All 48 nodes then moved during a check meant to isolate focus. The
normal-motion case now closes the old graph, changes motion, reopens and reloads
all connections, then waits for that new simulation to finish. Assertions still
require stable open/focused labels and unchanged nodes/camera/editor during the
actual focus/hover trial. The return to reduced motion also flushes its media
event before waiting for settlement. No application force behavior changed.

## Find a note after renaming or moving it

Rename the open note by editing its title; move it using the existing Folder
field under Note details or Writing tools. Both operations retain the same note
ID, Unicode draft content, inline link targets and saved relationship strength.
Inline links keep their authored labels. Quick Open finds the saved new name and
shows the updated nested folder path. Browse remains an independent location.

View and searchable Notes tools now include Show note in folder. This action
saves the current draft, opens its current folder in the existing navigator,
clears an old collection filter, loads later pages when needed and focuses the
note's row. It uses the existing Pin workflow as well. The editor, selection,
Undo/Redo and graph-label work remain intact; no primary toolbar item or setting
is added. A revision conflict keeps the draft open and leaves Browse unchanged.
Later typing, folder/search navigation, closing Browse or opening another note
cancels ownership of a pending location request, preventing late focus changes.

The native organization regression covers the original rename/move workflow,
links and exact drafts, Light/Dark, normal/reduced motion, normal/narrow/short
windows, View keyboard activation, palette and pin routes, a note beyond the
first 80 rows, and genuine native save-conflict refusal plus Keep both recovery.
The packaged Tauri invoke property is read-only; an artificial delayed-native-
read injection did not run. Deferred save/read ownership, duplicate requests,
later edits/navigation and retry are tested through the actual frontend request
coordinator with isolated dependencies, without changing the native bridge.
Exact native outputs and before/after screenshots are retained in ignored
output/nov20-organization-* evidence. Private data and sharing settings are
outside these generated fixtures.

The first full native organization gate sampled the existing normal-motion
View-menu entrance at scale .975, measuring its 44px action as 42.9px. Contrast
was already 13.78:1. The geometry check now waits only for that menu's finite
transitions before retaining the same 44px, fit and AA assertions. Application
motion and target sizing were unchanged for this harness correction.

The short-window check then found a real existing popover defect: navigation's
56px top offset still used the old 40px-offset height limit. At 800x360 the menu
ended at y=368 and the focused action at y=364, outside the 360px viewport. Its
height limit now subtracts the current 56px offset plus an 8px bottom margin.
The same scrollable View/Appearance surfaces remain; no control or assertion is
removed to fit the window.

## Resume writing after Quick Open or recent visits

The native repeated-title fixture contains 55 notes in distinct nested folders
with shared leaf names and long paths. Existing Quick Open results and recent
visits display the full paths needed to distinguish them. Keyboard scrolling,
40-to-55 result paging and changed-query protection already passed in both
themes at normal, narrow and short sizes. These search semantics and layouts
remain unchanged; no search mode or preference is added.

Native reopening exposed a focus race in both dialogs. The intended document
loaded correctly, but a later native close event saw the old opening flag reset
and restored Appearance or View instead of leaving focus in the editor. Both
dialogs now record whether closure means successful navigation or cancellation.
Success retains writing focus; Close/Escape still restore the original opener.
Queued-close regressions cover both dialogs, and an additional query-change
during paging test retains the existing stale-result protections.

The guarded native search/reopen gate verifies full folder context, scrolling,
query replacement followed by Enter, keyboard paging and selecting the intended
note. After the actual queued close event it checks editor focus, types a
generated continuation and verifies that it saves into that exact note. Recent
visits receive the same writing-continuation check. Exact before/after native
focus diagnostics and results are retained in ignored output/nov20-search-*.
