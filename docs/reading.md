# Offline reading milestone

Build a built-in Reading tool, discoverable through Writing tools, without
another editor toolbar. Source files are copied, never edited in place. Sources
and annotations stay in a separate local workspace collection excluded from
note indexing and agent retrieval. Only an explicitly inserted citation becomes
ordinary note content, subject to that note's existing access choices.
The linked source note is an empty, generically titled bookmark. Neither the
book title nor its passages/comments enter note indexing merely from import.

The reading tool supports rendered PDF pages with a selectable PDF.js text layer and an accessible,
selectable extracted-text passage view, and text-only reflowable EPUB chapters.
Highlights and comments use the immutable source hash, page/chapter ordinal,
character offsets and exact quote. No text matching across a changed edition.
Verified highlights appear both on the rendered page and in passage text. Page marks are ephemeral overlays, not exported PDF ink. Exact text-run mapping is required; unsupported geometry retains the extracted-text fallback. Scans
without text need OCR, which is not provided. Password/DRM-protected documents,
PDF forms/actions/attachments and EPUB scripting, styling and remote resources
are not supported. Originals and prior previews remain intact.

Annotations can be edited, soft-deleted and restored. A deliberate Insert
citation appends ordinary paragraphs containing the quote, comment and a local
source link, without replacing selected writing. Source links reopen the reader
at the annotation. Annotation backlinks identify notes where citations were
inserted; later text edits do not silently synchronize the copied quote/comment.
Missing/damaged internal source copies retain annotation records and can be
repaired only with byte-identical source data. Moving the external original
does not affect the managed copy. Complete workspace backups include reading
records and copies; draft JSON is not a source-containing backup.

Design read: a quiet reading desk inside Noted's existing neutral writing shell,
ENERGY 1 / RHYTHM 2 / MOTION 1. The source, passage selection and comment form
lead; library/navigation and annotation actions are secondary. Reuse theme
tokens and native labeled 44px controls. Reflow side-by-side reading/comment
areas vertically at narrow widths. No generated artwork or added motion.

Validation uses generated PDF/EPUB documents and isolated stores/profiles only.
No real notes, books, imported vaults, live models, desktop control or publishing.

Filter annotations searches the current source’s saved quotes and comments. It
retains keyboard focus, never changes marks or selection, and clears when a source
is opened. PDF zoom is keyboard-accessible and does not alter stored anchors.

Closing the reader returns to the original writing selection and reading position,
including after inserting a citation at the end of the note. The return selection
maps through document changes and adds no Undo step. Following a backlink to a
different note focuses that note instead of restoring the previous editor. Return
contexts are session-only; saved notes and citations persist through restart.

## Longer EPUBs

Open Chapters, filter chapter titles, choose a numbered result, then Open chapter
(or press Enter in the list). Filtering never changes the open chapter. Duplicate
titles retain separate reading-order numbers. The list uses the supported XHTML
spine entries and their document titles, not a hierarchical publisher TOC.

Within-chapter progress is remembered on this device as a UTF-16 text offset and
line inset, keyed by source UUID, immutable file digest and spine number. Reopening
at a different width restores the same character. The last 128 visited chapter
positions are retained across sources; this device preference is not included in
workspace backups. Saved source records still contain the current chapter. No
book text or title is copied into the progress preference. If device storage is
unavailable, reading and saved annotations still work.

Explicit citation and Open passage jumps reveal their exact chapter/offset ahead
of ordinary resume progress. Repeated titles or matching quotes never determine
identity. Originals remain unchanged and repairs still require identical bytes.
The text-only importer, archive limits, script rejection, blocked network
resources, no DRM and no OCR boundaries are unchanged.

## Review several citations

Select for note chooses saved annotations in the current source. Selection stays
while filtering and clears when closing or changing sources. Review selected
shows the current destination note, complete quotes/comments and source links.
Cancel or Escape adds no citation blocks. Confirm explicitly to copy up to 20
annotations / 64,000 characters in chapter/page and passage order. Source quotes
become blockquotes, comments stay ordinary paragraphs, and each annotation keeps
its own link even when words repeat. The note's existing sharing choices apply.

Flow notes receive blocks at the end. Free-placement notes or notes with free
components receive one new movable panel below existing content; their existing
nodes, coordinates and schema stay unchanged. A changed destination, document,
title, edit permission or source requires a fresh review. No note is created or
selected automatically. Existing citation links are recognized by exact source
and annotation IDs; retries leave existing copied blocks untouched.

One Undo removes the new group and Redo restores it in the current editor
session. Undo does not delete source annotations or historical note backlinks.
Source backlink updates follow the note save separately; if that update fails,
review again after reopening to repair links without duplicating blocks. A note
save failure leaves the inserted group recoverable in the draft. No source text
is sent to a model or service by this workflow.

## Find in an EPUB

Expand Find in book to search the current EPUB's extracted body text, not just
annotation comments or chapter titles. Literal, case-insensitive matches show
chapter numbers/titles and context. Select a candidate and Open result, or use
Previous/Next result (wrapping within the displayed results). Enter opens the
selected result; immediate Enter flushes a pending query. Shift+Enter opens the
previous result. IME composition does not trigger navigation.

Results retain original UTF-16 ranges and exact matched text. Duplicate titles
and repeated phrases never choose the destination by a loose first match. An
opened result is selected in the passage for Highlight selection; saving an
annotation and inserting reviewed citations remain separate explicit actions.
Temporary outlines are not annotation records. Clear removes only search state
and preserves saved marks, comments, citations and note Undo. Dirty annotation
drafts block navigation until saved or canceled.

Queries are limited to 200 characters, results to the first 200 matches, and
scanning to 16,777,216 UTF-16 units / 1,000 chapters. A limit is reported rather
than pretending all text was searched. Matching is literal Unicode case folding,
not regex, stemming or accent normalization; context whitespace is condensed
for display only. Search state is cleared on source change/reader close and
is not persisted. Normal reading progress still resumes the viewed chapter and
character. Everything stays offline; no source text enters notes automatically.

This section describes EPUB search. For PDF search see below. OCR, DRM, scripts and network resources
are not enabled by it. Existing native Windows reader UI remains unverified.


## Find in a text-bearing PDF

Expand Find in PDF inside Reading and annotations. Enter literal text, then
choose an explicit range of at most 25 pages. From page starts a new range;
Through page can shorten it. The initial range is pages 1-25 (or the document's
end). Searches stop after eight seconds, four million extracted UTF-16 units,
or 200 matches. The status names the requested range, completed pages and any
unsearched remainder. A no-match result applies only to that range. Textless
pages are counted; scanned pages are not searchable without OCR, which is not
included. Text extraction order and spacing are the PDF's, not visual guesses.

Results show page numbers and context. Use Previous/Next, select a result and
Open, or press Enter. Repeated passages retain their exact page and offsets.
Before opening, the viewer verifies the full extracted page's SHA-256 and the
selected quote. It refuses a changed extraction rather than moving a result to
a different occurrence. Supported page geometry gets a temporary black/white
outline around the actual text; it remains aligned through zoom and resize.
Saved annotations remain gold. Clear removes the search outline, not saved
highlights. Rotated pages, non-default page units or unverifiable geometry use
exact extracted-text selection with an explicit fallback; no guessed marks.

Search runs in one separate owned PDF.js browser worker at a time. It refuses
main-thread/fake-worker parsing if a real worker is unavailable; the existing
reader can continue. Changing query/source, closing, or reaching the deadline
terminates only that search worker and invalidates stale results. Graceful
cleanup is bounded to 250 milliseconds after extraction. This is a bounded
local search, not a whole-document index or hardware performance certification.
No source content is sent to an AI or network service. Queries, search results
and outlines disappear on close/source change/restart; the existing PDF page
position persists. Search itself never writes into a note. Highlight/comment
and explicitly reviewed citation insertion use the existing annotation workflow
and normal Noted Undo/Redo. Originals and source identities stay unchanged.

Synthetic verification includes real PDF workers, repeated passages, explicit
later ranges, textless/rotated/unit fallbacks, nine viewport/zoom combinations,
query/source cancellation, a controlled worker deadline and startup failure,
actual browser-process restart, citations and grouped Undo/Redo. Existing PDF
and EPUB workflows remain covered. These are headless production-frontend
checks, not native Windows reader interaction or scanned-document certification.


## Finding a source in a larger library

The existing Source library and import section now includes a title-or-ID filter
and a PDF/EPUB type filter. They narrow the existing picker, not a second library.
Filtering never opens another source or changes the open passage or draft.
Enter in the title filter focuses the picker; explicitly choose a source to open
it. No-match results keep the current reading surface intact. Filters reset when
the reading tool opens, including when following an existing citation.

Picker labels show PDF page or EPUB chapter position. Same-name sources include
their immutable source IDs, so copies remain distinguishable and can be filtered
by ID. Positions update after normal navigation and remain saved across restart.
EPUB's existing exact text/scroll resume is retained; PDF resumes its saved page.
There is no new automatic source selection, source relinking or note insertion.

Copy unavailable means the managed local copy is absent or inaccessible at the
last library refresh. Presence is metadata only, not a successful integrity
check: the unchanged byte digest validation still runs when the source opens.
A damaged copy can therefore be listed but will be rejected on opening. Repair
still requires the byte-identical original, retains source and annotation IDs,
and clears the unavailable indicator only after the repaired bytes verify.
No source body is extracted or hashed merely to filter the library. The native
summary adds format, saved position and file presence; browser preview checks
IndexedDB key presence without fetching all source byte arrays. The library
retains its 1,000-source limit. No new AI, network or access permissions.

Verified with a generated 20-source library, duplicate names, mixed formats,
missing-copy repair, dirty annotation filtering, ordinary citations, actual
headless process restart, narrow/normal Dark and Light layouts, and the existing
reader regressions. Native Windows UI remains unverified; core metadata and
matching release binaries are checked separately. Original documents stay intact.

## Precise search filters

Find in book and Find in PDF offer Match case and Whole words. Searches remain
literal: punctuation is never a regular expression. Whole words excludes a match
next to Unicode letters, numbers, combining marks or underscores. This is not a
language-specific word segmenter. Original text and UTF-16 offsets are preserved,
so opening and annotating a filtered result uses the same exact source anchor.

Changing a filter keeps the query, cancels any earlier search or pending result
jump, and recalculates results without navigating. Opening another source resets
both filters. PDF ranges, scan/time/result limits, no-OCR behavior and all privacy
boundaries are unchanged. A blocked result jump now explains that an unsaved
annotation draft may need to be saved or canceled before retrying.

## Review an individual citation

In the normal note editor, Review citation on a saved annotation now uses the
same destination-and-content preview as Review selected. It names the note,
shows the quote, comment, source location and placement before anything is
inserted. Cancel or Escape adds nothing. Confirm explicitly to insert the
reviewed citation. A changed destination or source requires a new review.
Single citations now share the quoted-block, free-placement panel, one-step
Undo and duplicate-safe backlink retry behavior of citation groups.

Reviewing one annotation does not clear other annotations selected for a group.
After confirmation only the inserted annotation is removed from that selection.
No source text is sent to AI or a network service.

## Check a cited passage without losing your place

Following a note citation opens the cited page or chapter in preview. Closing
it or scrolling for context does not change the source's saved page/chapter
or the device's saved EPUB text offset. Open the source normally to return to
where you left off. Explicit reader navigation to another page, chapter, or
search result ends the preview and resumes ordinary position tracking. A failed
navigation or unavailable citation does not change the saved position.
