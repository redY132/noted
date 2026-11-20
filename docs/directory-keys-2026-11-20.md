# Note-directory keyboard checkpoint

Observed with a generated nested folder containing 80 loaded notes: Arrow Down
on a title left focus on the same title, although folder rows already offered
arrow navigation. Reaching another note required tabbing through the title and
its connection control for every row.

Existing directory rows now support Up/Down and Home/End: note-title lists,
child folders, and the mixed parent directory's folders/files. Normal Tab
still reaches connection controls and pagination. Native Enter/click opening,
folder Left/Right, graph controls and search-input behavior remain unchanged.
No range selection or new panel is introduced. Modifier chords and composing
input remain outside the new note-key handler; held arrows can repeat.

Synthetic regressions cover 95-note traversal, bounds, mixed rows, search and
modifiers. The native explorer flow verifies first/next/last focus, actual last
row visibility in its scroll region, and parent-directory transitions before
using the existing open-note checks. This follows separately verified graph
checkpoint 2dc8d85. Exact final results and artifact are recorded in output.
