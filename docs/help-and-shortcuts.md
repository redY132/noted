# Help and shortcuts

**Note presets** keeps Close, Preview and Apply visible while its choices and
checked document scroll. It saves your current draft before checking a preset,
shows progress, and lets you close or choose another preset while that check is
pending. Only the latest unchanged, editable note/view can accept a checked
preview. Failed checks can be retried; closing never applies a preset. Apply is
one Undo step and Redo restores it.

**Text formatting > Table actions > Insert custom table** chooses starting
rows/columns and an optional header row, with a cancelable empty-table preview.
Both custom insertion and quick 3x3 insert after the chosen paragraph instead of
replacing selected words. Insert is one Undo step; Tab/Shift Tab navigate cells.
Start with up to 20 rows and 12 columns, then use existing Table actions to grow,
shrink or edit the table. Select ordinary text outside a table or code block to
insert a new one.

**Text formatting > Paragraph appearance** edits selected paragraphs/headings
using the document's existing typeface, size, line-height and spacing fields.
Blank fields keep current values; the example changes without editing the note.
Apply is one Undo step. Use inherited typography removes local type overrides
while preserving inline marks, color and indentation. Automatic schema rules
remain in control. Table and code selections are intentionally excluded from
this workflow rather than being partially changed.

Paragraph appearance and Insert custom table keep the selection chosen when the
dialog opened, even if a pending Find result moves the editor selection. Apply
checks that the same note is still editable and unchanged. Paragraph styling
also keeps deliberate bold/color for subsequent typing.

The same dialog can keep, clear or choose a paragraph background, using a named
color or hex value. Its example uses an automatically readable default foreground;
authored inline colors remain unchanged and may need adjustment. Typography and
background changes apply together in one Undo step. **Use inherited typography**
leaves backgrounds alone; **Use document background** leaves typography alone.

**Text formatting > Custom color** previews a hex text color on light and dark
paper, with measured contrast labels. Apply changes the chosen text, or what you
type next at the caret. Cancel keeps the note unchanged. Apply and Use default
color participate in editor Undo/Redo; saved colors reopen with the note.
Selected table cells stay scoped to those cells. Choosing a custom color at the
caret retains your other typing styles. New URL labels also inherit the current
inline formatting.

**Clear text formatting** removes inline appearance from selected text while
retaining web/note links, words, paragraph typography, indentation and structure.
At the caret it clears the style for subsequent typing. Use **Unlink** to remove
a destination deliberately; both actions preserve normal editor Undo.

**Appearance > Writing width** chooses Full, Narrow, Comfortable or Wide on this
device. A bounded column is centered and adapts to small windows. This reading
preference does not rewrite note layout or history. Free-placement content stays
scrollable. The current reading passage stays in view when the column changes.
Back and Forward also restore that passage after a width or window change,
provided the saved note revision is unchanged. Resizing the active writing window
also keeps the visible passage and text selection. Reset appearance restores Full width.

Choose **View > Help & shortcuts** to search the local command and workflow reference. Search titles, command routes, keys or words such as `schema`, `previous save` and `subscription`. Exact key chords take priority; `Ctrl+P` and `Ctrl P` find the same command. Clear search restores every entry.

The reference covers navigation, writing, recovery, appearance and optional AI proposals. Key labels follow the platform. Windows uses Alt Left/Right for note history; Mac users are directed to View so word-navigation keys are not overridden. Slash opens library search only outside editable text. Escape then Tab leaves editor indentation behavior for app controls.

Titles wrap within the writing area and retain the existing 300-character
metadata field. Enter moves into the body; composing input is not interrupted.
Pasted line breaks become spaces. The local help also explains Load proposal
and pending cancellation, without starting generation or account discovery.

Global New note, Open note, Save and Focus shortcuts use their documented
modifiers. Browser-reported composing events are left to the input method, and
held-key repeats do not repeat those commands. Composing Escape does not dismiss
Browse search, Help or heading search; ordinary Escape keeps its existing
close-and-return behavior.

Help is static and local. It works before the first note exists and needs no account, workspace scan or network. Opening, searching and closing it do not edit notes, change selection, clear Undo, generate proposals or grant access. Its search field, Clear search, Close and scrollable results are keyboard accessible. Escape closes it once and returns focus to View.

The AI entries explain the actual boundaries: Generate uses the locally installed Codex client and the existing ChatGPT sign-in; inference is hosted by OpenAI and subject to the account's Codex limits. Full guidance documents require fresh per-request consent. Proposals require comparison and Apply; Undo remains available. New component proposals start disabled and need Enable for their exact version. An Advanced external-agent request exposes its one saved note for a limited time to an allowed connected client; it does not wake an agent. A hosted chat needs separate approved setup. Private imported notes remain excluded.

## Verification

Initial verification passed six focused model/controller tests and the then-current 271-test frontend suite. Browser and actual Windows each passed 14 interactions, six Light/Dark window profiles and 200% text. Checks cover keyboard scrolling, modal shortcut exclusion, empty search/Clear, repeated opening, editor selection, saved revision and Undo. Native minimum text contrast was 6.029:1 Light and 7.822:1 Dark; focus/field boundaries passed 3:1 and active targets passed 44px. Screenshots were manually inspected.

The November 7 follow-up passed all 310 frontend tests, 17 rendered shortcut
checks and 17 Help checks across six profiles, including composing Escape and
selection/Undo preservation. These event-driven checks are not physical IME or
screen-reader certification.

Six additional native first-run checks verified availability before a note, disabled note-dependent commands, modal exclusion and unchanged disabled sharing. `help-smoke.js` and `empty-start-smoke.js` require guarded disposable fixtures. They never request generation or use private notes.
