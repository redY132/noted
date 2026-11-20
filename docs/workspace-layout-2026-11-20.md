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
