# Busy folder graph resize checkpoint

Inspected generated nested folders with 95 notes and saved connections at
1400×900, 1280×720, 1000×720, 800×560 and 390×840, with normal and reduced
motion. No private notes/assets, live model, desktop control or publication.

Observed defect: shrinking under reduced motion left graph nodes clamped
together at the canvas boundary after the finite force solve. At 1280×720,
two centers were only 14.47px apart and one button's center hit another note.
At 1000×720 the minimum was 18.64px, again obscuring a center.

Cause: animated layout constrains coordinates on each draw, while reduced
motion ran 140 force ticks without bounds and clamped only afterward. Reused
coordinates from larger windows could remain outside the smaller canvas.
The finite solve now constrains coordinates on each tick, allowing later
collision passes to separate them. Rendering remains one final draw and
reduced motion starts no continuous animation.

Generated browser recheck: zero obscured centers at all ten motion/viewport
profiles; minimum center spacing about 49.98px or more. A real navigation DOM
unit regression covers linked busy graphs shrinking across five canvas sizes.
The native explorer gate preserves existing assertions and adds strict 44px
separation, canvas containment and actual center-hit ownership at five sizes.
Final source, artifact and completed checks are recorded in ignored output.

Preserved: progressive two-directory left dock, document push layout, saved
links, force behavior, graph/list highlighting, keyboard navigation, note-open
closure and reduced-motion behavior. This change does not add a panel or
change authored note layout, graph data or user preferences.
