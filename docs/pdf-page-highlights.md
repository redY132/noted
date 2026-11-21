# Rendered PDF text selection and highlights

The reader uses the installed PDF.js TextLayer and the same PageViewport/text
content as canvas rendering. Canonical extracted text must match exactly, and
each ordered textDiv must equal its source run. Rotated pages and non-default PDF user units conservatively retain extracted-text
fallback in this version. Otherwise the layer is disabled
and the extracted-text fallback remains available. Textless scans explicitly
report that OCR is not included.

Selections map actual DOM run nodes to canonical UTF-16 offsets, never by
searching the selected phrase. Highlight rectangles come from actual DOM Range
client rectangles, normalized to the page. Mismatched quotes or out-of-page
rectangles are not painted. Multi-line selections have separate rectangles.
Repeated phrases remain tied to their occurrence, immutable source hash and
page. Repair still requires identical bytes.

Resize updates scale and normalized rectangles through an owned observer;
explicit PDF zoom rerenders the canvas and text layer. Page/source switches and
close destroy the mounted layer, observer and scheduled paint. Epoch checks
reject late mounts. Marks are pointer-transparent and the real page text stays
selectable. Annotation records, comments, ordinary citations/backlinks and EPUB
sanitization are unchanged. No PDF actions/scripts or original-file edits.

Generated headless regression covers selecting the second repeated phrase,
multi-line selection, glyph pixels under the measured rectangles at three
widths and three zoom levels, page switches, scans and reopen. Exact production
restart/repair and package results are recorded in output/pdf-page-review files.
Native Windows WebView2 interaction remains unverified under the no-visible-app
constraint; a Windows review ZIP is not native UI certification.
