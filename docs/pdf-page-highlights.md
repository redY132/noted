# PDF page highlight continuation checkpoint

The current reading application remains the verified 4451444 implementation.
Page text selection and painted PDF overlays are not implemented at this
checkpoint. The existing extracted-text highlight workflow remains authoritative.

Implemented foundation: reading-geometry.ts maps canonical page offsets into
ordered PDF text runs. Every str item consumes its actual UTF-16 length and the
one separator already used by reading-pdf.ts. Intersections check the complete
stored quote before returning run slices. Repeated strings are never resolved
by a first-occurrence search. The regression covers repeated, multi-run,
supplementary-character and mismatched text cases. This is not pixel-alignment
or native reader verification.

Next implementation uses the installed PDF.js TextLayer with the exact same
getTextContent stream and PageViewport used for canvas rendering. Its textDivs
and textContentItemsStr must match the canonical runs exactly, including order.
Otherwise clear/disable the page layer and preserve extracted-text fallback.
Map DOM selections through their actual run nodes into canonical offsets; do
not locate them by searching the selected string. Paint each verified run slice
from real DOM Range client rectangles in normalized page coordinates, never
from estimated character widths. Keep highlights pointer-transparent and text
selectable, with no imported PDF actions or annotation scripts.

Rebuild/clear layers on page changes, source changes and close. Own cancellation
with the existing epochs. Reflow/zoom must update the viewport/text layer before
repainting; never leave an old page's rectangles on a new canvas. Annotation
records, immutable source digest, comments, note citations and backlinks remain
unchanged. Scans retain their explicit no-OCR label and passage fallback.

Acceptance: synthetic repeated phrases at distinct locations; multi-line spans;
exact selected range and quote after save, deletion/restore and actual restart;
resize and zoom with measured rectangle bounds; page switching and interrupted
renders; identical-file repair preserving the same occurrence; mismatched bytes
rejected. Run old reader flows alongside new ones in headless production views.
Do not produce a replacement Windows review ZIP until this vertical slice passes.
Native WebView2 interaction remains unverified under the no-visible-app rule.

No concrete environment blocker was encountered. This is a recoverable partial
engineering checkpoint, not completion of the requested page-overlay task.
