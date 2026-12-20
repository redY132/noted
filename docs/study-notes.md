# Study notes

Open **Study notes** in the Notes menu or find it in the toolbox. The existing **Review notes** queue is unchanged.

## Refresher

Choose notes (the saved open note is preselected) and use **Add selected to refresher**. They appear under **Due for review** immediately. Open the note and try to recall what it says before rereading, then return to Study notes and rate it:

- **Again**: due tomorrow.
- **Hard**: moves back one interval, with a minimum of one day.
- **Remembered**: advances through 1, 3, 7, 14, 30 and 60 calendar days; further remembered reviews stay at 60 days.

Dates use the device calendar. Adding a note again leaves its existing schedule in place. Removing it from the schedule keeps the note. The desktop imports existing dates once per workspace into `study/reviews.json`. Noted Study shares these dates for authorized notes. Portable workspace backups include them. There are no out-of-app notifications.

## Linked tests

In the web companion, open a practice test and choose **Save as a linked Noted test**. Choose a folder you have shared in **Agent access**. The saved test appears as a note tagged `practice-test`. Open it and select **Open interactive test and attempts**, or visit **Study notes → Linked tests**.

Use **Practice** for hints, feedback and retries. Use **Exam** to flag questions and submit before seeing feedback. Both modes record the questions and answers as they appeared in that attempt. Editing the wording leaves older attempts intact. A concurrent edit prompts you to review the versions before applying your changes. Refresh the library to see a result from the other app.

Desktop scoring works offline for choices, blanks, numbers and supported polynomial identities. Written responses stay pending until you use **Review grading** with an OpenAI model in the web companion. Unsupported symbolic answers stay pending. Noted Study tracks concept progress separately from whole-note dates. A test result never reschedules an entire note.

Linked tests, attempts and whole-note dates travel in portable backups. The web companion keeps chat, files, annotations, concept progress and unlinked tests in its own local database. Restoring a workspace requires you to grant access again before the companion can use a note.

## Quick practice in the desktop app

Switch to **Practice test** and choose one saved note or up to 12. Generate up to 6, 12 or 24 questions. The generator alternates between notes with usable text, creates fill-in-the-blank and short-answer questions, and can return fewer questions than requested. It reads supported saved rich text, not images, code blocks, or interactive content. Save recent edits first if you want them included.

Type an answer before revealing the source excerpt, then mark **Got it** or **Missed it**. Exact-match feedback on fill-in-the-blank questions is a hint; give yourself credit for equivalent wording. The score separates missed and skipped questions and lists them with excerpts to revisit. A session stays in memory and is discarded when you close it or choose notes again. Taking a test does not alter refresher dates.

There are no AI calls, exports, or note edits. Only selected note bodies are loaded for test generation.
