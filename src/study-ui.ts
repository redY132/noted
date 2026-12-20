import type { Note, NoteSummary } from './model.ts';
import { localCalendarDate } from './review-calendar.ts';
import { INTERVALS, MAX_STUDY_NOTES, dueReviews, enroll, makeTest, matchesAnswer, rateReview, readSchedule, writeSchedule, type Schedule, type Recall, type Question } from './study-model.ts';

type Options = {
  linkedTests?(): void;
  syncDates?(prev: Schedule, next: Schedule, workspace: string, onError: (e: unknown) => void): void;
  workspace(): Promise<string>; notes(): Promise<NoteSummary[]>; load(id: string): Promise<Note>;
  current(): string | undefined; open(id: string): Promise<boolean>; focusEditor(): void; now?(): Date;
};
export function initializeStudy(host: HTMLElement, o: Options) {
  const doc = host.ownerDocument, win = doc.defaultView!, now = o.now ?? (() => new Date());
  host.innerHTML = `<dialog class="review-dialog study-dialog" aria-labelledby="study-title"><header><h2 id="study-title">Study notes</h2><button type="button" data-study-close>Close</button></header>
    <p>Works offline. Tests use the saved text of only the notes you choose. Study schedules stay on this device.</p>
    <nav class="review-actions" aria-label="Study tools"><button type="button" data-study-mode="refresher" aria-pressed="true">Refresher</button><button type="button" data-study-mode="test" aria-pressed="false">Practice test</button></nav>
    <p data-study-status role="status" aria-live="polite"></p>
    <section data-study-setup>
      <label>Find study notes<input type="search" data-study-search placeholder="Title or tag" maxlength="200"></label>
      <div class="review-actions"><button type="button" data-study-current>Select open note</button><button type="button" data-study-clear>Clear selection</button></div>
      <div data-study-picked role="region" aria-label="Selected notes"></div>
      <fieldset data-study-notes><legend>Choose up to 12 notes</legend></fieldset>
      <div data-study-refresher>
        <div class="review-actions"><button type="button" data-study-add>Add selected to refresher</button></div>
        <p>Review a note, then rate how much you recalled. Remembered increases the wait (1, 3, 7, 14, 30, up to 60 days); Hard shortens it; Again brings it back tomorrow.</p>
        <h3>Due for review</h3><div data-study-due></div>
        <details><summary>Upcoming reviews</summary><div data-study-upcoming></div></details>
      </div>
      <div data-study-test-setup hidden><label>Maximum questions<select data-study-count><option>6</option><option selected>12</option><option>24</option></select></label><div class="review-actions"><button type="button" data-study-build>Generate test</button></div></div>
    </section>
    <section data-study-test hidden aria-label="Practice test">
      <p data-study-progress></p><h3 data-study-prompt tabindex="-1"></h3>
      <label>Your answer<textarea data-study-answer rows="3" maxlength="2000"></textarea></label>
      <div class="review-actions"><button type="button" data-study-reveal>Reveal answer</button><button type="button" data-study-skip>Skip</button></div>
      <div data-study-feedback hidden><p data-study-match role="status"></p><p data-study-source></p><p data-study-expected></p><p data-study-passage></p>
      <div class="review-actions"><button type="button" data-study-correct>Got it</button><button type="button" data-study-incorrect>Missed it</button></div></div>
      <div class="review-actions"><button type="button" data-study-return>Back to note selection</button></div>
    </section>
    <section data-study-summary hidden><h3 tabindex="-1">Test complete</h3><p data-study-result></p><div data-study-results></div><div class="review-actions"><button type="button" data-study-retry>Take test again</button><button type="button" data-study-new>Choose notes</button></div></section>
  </dialog>`;
  const $ = <T extends HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
  const dialog = $<HTMLDialogElement>('dialog'), search = $<HTMLInputElement>('[data-study-search]'), answer = $<HTMLTextAreaElement>('[data-study-answer]');
  const setup = $('[data-study-setup]'), test = $('[data-study-test]'), summary = $('[data-study-summary]'), feedback = $('[data-study-feedback]');
  const picked = new Set<string>();
  let notes: NoteSummary[] = [], schedule: Schedule = Object.create(null), workspace = '', scheduleReady = false;
  let mode: 'refresher' | 'test' = 'refresher', busy = false, opening = false, epoch = 0, opener: HTMLElement | null = null;
  let dayTimer: number | undefined, queueDay: string | null = null;
  let questions: Question[] = [], results: ('correct' | 'incorrect' | 'skipped')[] = [], generationInfo = '';
  const report = (s: string) => { $('[data-study-status]').textContent = s; };
  const describe = (e: unknown) => e instanceof Error ? e.message : String(e);
  const valid = (ticket: number) => ticket === epoch && dialog.open;
  const btn = (label: string, act: () => void) => { const b = doc.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = act; return b; };
  const line = (label: string) => { const p = doc.createElement('p'); p.textContent = label; return p; };
  const close = () => { if (!opening) dialog.close(); };
  if (o.linkedTests) $('nav').append(btn('Linked tests', o.linkedTests));
  function select(id: string, wanted: boolean) {
    if (busy) return;
    if (wanted && picked.size >= MAX_STUDY_NOTES && !picked.has(id)) { report('Choose at most 12 notes.'); return; }
    if (wanted) picked.add(id); else picked.delete(id);
    renderSelection(id);
  }
  function renderSelection(focusId?: string) {
    const selected = $('[data-study-picked]'), list = $<HTMLFieldSetElement>('[data-study-notes]');
    selected.replaceChildren(line(`${picked.size} selected`));
    for (const n of notes.filter(n => picked.has(n.id))) {
      const remove = btn(`Remove ${n.title || 'Untitled'}`, () => { select(n.id, false); $<HTMLInputElement>('[data-study-search]').focus(); });
      selected.append(remove);
    }
    const q = search.value.trim().toLocaleLowerCase(), matches = notes.filter(n => !q || [n.title, ...n.tags].some(s => s.toLocaleLowerCase().includes(q)));
    const legend = doc.createElement('legend'); legend.textContent = 'Choose up to 12 notes';
    list.replaceChildren(legend);
    if (!matches.length) list.append(line(notes.length ? 'No notes match that search.' : 'No saved notes yet.'));
    for (const n of matches.slice(0, 40)) {
      const label = doc.createElement('label'), input = doc.createElement('input'); input.type = 'checkbox'; input.checked = picked.has(n.id);
      input.disabled = !input.checked && picked.size >= MAX_STUDY_NOTES;
      input.dataset.studyPick = n.id; input.onchange = () => select(n.id, input.checked);
      label.append(input, doc.createTextNode(` ${n.title || 'Untitled'}`)); list.append(label);
      if (focusId === n.id && !input.disabled) input.focus();
    }
    if (matches.length > 40) list.append(line(`Showing 40 of ${matches.length}. Search to find more.`));
    $<HTMLButtonElement>('[data-study-add]').disabled = busy || !picked.size || !scheduleReady;
    $<HTMLButtonElement>('[data-study-build]').disabled = busy || !picked.size;
    $<HTMLButtonElement>('[data-study-current]').disabled = busy || !notes.some(n => n.id === o.current());
    $<HTMLButtonElement>('[data-study-clear]').disabled = busy || !picked.size;
  }
  function persist(change: (fresh: Schedule) => void) {
    if (!scheduleReady) throw Error('Refresher storage is unavailable.');
    const s = readSchedule(win.localStorage, workspace), before = { ...s };
    change(s); writeSchedule(win.localStorage, workspace, s); schedule = s;
    o.syncDates?.(before, s, workspace, e => report(describe(e)));
  }
  function renderDue() {
    queueDay = localCalendarDate(now());
    const due = $('[data-study-due]'), upcoming = $('[data-study-upcoming]');
    due.replaceChildren(); upcoming.replaceChildren();
    if (!scheduleReady) { due.append(line('Refresher storage is unavailable. You can still generate a test.')); return; }
    const queued = dueReviews(notes, schedule, now()), ids = new Set(queued.map(n => n.id));
    const later = notes.filter(n => schedule[n.id] && !ids.has(n.id)).sort((a,b) => schedule[a.id]!.due.localeCompare(schedule[b.id]!.due) || a.title.localeCompare(b.title));
    function focusAfterReview(list: HTMLElement, position: number) {
      const buttons = list.querySelectorAll<HTMLButtonElement>('article .review-actions > button:first-child');
      if (buttons.length) buttons[Math.min(position, buttons.length - 1)]!.focus();
      else if (upcoming.querySelector('article')) upcoming.parentElement?.querySelector('summary')?.focus();
      else search.focus();
    }
    function row(n: NoteSummary, isDue: boolean, position: number) {
      const a = doc.createElement('article'), title = doc.createElement('h3'); title.textContent = n.title || 'Untitled'; a.append(title, line(`Review date: ${schedule[n.id]!.due}`));
      const controls = doc.createElement('div'); controls.className = 'review-actions';
      const open = btn('Open note', () => void openNote(n.id)); controls.append(open);
      if (isDue) for (const [recall, label] of [['again','Again'],['hard','Hard'],['remembered','Remembered']] as [Recall,string][]) {
        controls.append(btn(label, () => {
          if (busy || !dialog.open) return;
          try {
            persist(s => { if (!s[n.id]) throw Error('This note is no longer scheduled.'); s[n.id] = rateReview(s[n.id]!, recall, now()); });
            renderDue(); report(`${n.title || 'Untitled'} comes back on ${schedule[n.id]!.due}.`); focusAfterReview(due, position);
          } catch (e) { report(describe(e)); }
        }));
      }
      controls.append(btn('Remove from refresher', () => {
        if (busy || !dialog.open) return;
        try { persist(s => { delete s[n.id]; }); renderDue(); report('Removed from refresher. The note was not edited.'); focusAfterReview(isDue ? due : upcoming, position); }
        catch (e) { report(describe(e)); }
      }));
      a.append(controls); return a;
    }
    if (!queued.length) due.append(line('Nothing due. Add notes above to start, or check upcoming reviews.'));
    if (!later.length) upcoming.append(line('No upcoming reviews.'));
    queued.slice(0, 30).forEach((n, i) => due.append(row(n, true, i)));
    if (queued.length > 30) due.append(line(`Showing 30 of ${queued.length} due notes.`));
    later.slice(0, 30).forEach((n, i) => upcoming.append(row(n, false, i)));
    if (later.length > 30) upcoming.append(line(`Showing 30 of ${later.length} upcoming notes.`));
  }
  function setMode(next: 'refresher' | 'test') {
    if (busy) return;
    mode = next; clearRun(); report('');
    setup.hidden = false; test.hidden = summary.hidden = true;
    for (const b of host.querySelectorAll<HTMLButtonElement>('[data-study-mode]')) b.setAttribute('aria-pressed', String(b.dataset.studyMode === mode));
    $('[data-study-refresher]').hidden = mode !== 'refresher'; $('[data-study-test-setup]').hidden = mode !== 'test';
    if (mode === 'refresher') renderDue();
  }
  function clearRun() {
    questions = []; results = []; generationInfo = '';
    for (const sel of ['[data-study-prompt]','[data-study-expected]','[data-study-passage]','[data-study-source]','[data-study-match]','[data-study-results]','[data-study-result]','[data-study-progress]']) $(sel).replaceChildren();
    answer.value = '';
  }
  function locked(on: boolean) {
    busy = on; search.disabled = on;
    $<HTMLFieldSetElement>('[data-study-notes]').disabled = on;
    for (const b of host.querySelectorAll<HTMLButtonElement>('[data-study-mode]')) b.disabled = on;
    renderSelection();
  }
  async function openNote(id: string) {
    if (busy || opening || !dialog.open) return;
    const ticket = epoch; opening = true; locked(true); report('Opening note…');
    try {
      const opened = await o.open(id);
      if (!valid(ticket)) return;
      if (!opened) { report('Could not open this note. Your current draft stays open.'); return; }
      opening = false; opener = null; close(); o.focusEditor();
    } catch (e) { if (valid(ticket)) report(describe(e)); }
    finally { opening = false; if (valid(ticket)) locked(false); }
  }
  function updateSchedule() {
    if (!dialog.open || !workspace || busy) return;
    try { schedule = readSchedule(win.localStorage, workspace); scheduleReady = true; }
    catch { scheduleReady = false; }
    if (mode === 'refresher') {
      // Do not detach focused review controls when the app window regains focus.
      if (!$('[data-study-due]').contains(doc.activeElement) && !$('[data-study-upcoming]').contains(doc.activeElement)) renderDue();
    }
  }
  function step() {
    for (const sel of ['[data-study-expected]','[data-study-passage]','[data-study-source]','[data-study-match]']) $(sel).replaceChildren();
    answer.value = '';
    const question = questions[results.length];
    if (!question) {
      test.hidden = true; summary.hidden = false;
      const correct = results.filter(x => x === 'correct').length, skipped = results.filter(x => x === 'skipped').length;
      $('[data-study-result]').textContent = `${correct} of ${questions.length} correct · ${results.length - correct - skipped} missed · ${skipped} skipped`;
      const detail = $('[data-study-results]'); detail.replaceChildren();
      questions.forEach((q,i) => { if (results[i] !== 'correct') { const row = doc.createElement('article'); row.append(line(q.prompt), line(`Answer: ${q.answer}`), line(`Source: ${q.title} · ${q.source}`)); detail.append(row); } });
      $<HTMLElement>('[data-study-summary] h3').focus(); return;
    }
    setup.hidden = summary.hidden = true; test.hidden = false; feedback.hidden = true;
    $('[data-study-progress]').textContent = `Question ${results.length + 1} of ${questions.length} · ${question.kind === 'blank' ? 'Fill in the blank' : 'Short answer'}`;
    $('[data-study-prompt]').textContent = question.prompt; answer.value = ''; answer.readOnly = false;
    $<HTMLButtonElement>('[data-study-reveal]').disabled = false;
    $('[data-study-prompt]').focus();
  }
  async function generate() {
    if (busy || !picked.size || !dialog.open) return;
    const ticket = epoch, ids = [...picked], count = Number($<HTMLSelectElement>('[data-study-count]').value);
    locked(true); report('Reading the saved text of selected notes…');
    try {
      const loaded = await Promise.allSettled(ids.map(id => o.load(id)));
      if (!valid(ticket)) return;
      const sources = loaded.flatMap((r,i) => r.status === 'fulfilled' && r.value.id === ids[i] ? [r.value] : []);
      questions = makeTest(sources, count); results = [];
      const unreadable = ids.length - sources.length, usable = sources.filter(n => makeTest([n],1).length).length;
      generationInfo = `${unreadable ? `${unreadable} selected note(s) could not be opened. ` : ''}${sources.length > usable ? `${sources.length-usable} opened note(s) had no usable text. ` : ''}`;
      if (!questions.length) { report(generationInfo + 'No questions could be generated. Choose notes with definitions, headings or explanatory paragraphs.'); return; }
      const used = new Set(questions.map(q => q.noteId)).size;
      report(`${generationInfo}${questions.length} questions drawn from ${used} of ${ids.length} selected notes. No review dates changed.`); step();
    } catch (e) { if (valid(ticket)) report(describe(e)); }
    finally { if (valid(ticket)) { locked(false); if (!setup.hidden && doc.activeElement === doc.body) $('[data-study-build]').focus(); } }
  }
  search.oninput = () => renderSelection();
  $('[data-study-close]').onclick = close;
  for (const b of host.querySelectorAll<HTMLButtonElement>('[data-study-mode]')) b.onclick = () => { if (b.dataset.studyMode !== mode) setMode(b.dataset.studyMode as typeof mode); };
  $('[data-study-current]').onclick = () => { const id = o.current(); if (id && notes.some(n => n.id === id)) select(id,true); };
  $('[data-study-clear]').onclick = () => { picked.clear(); renderSelection(); search.focus(); };
  $('[data-study-add]').onclick = () => {
    if (busy || !picked.size || !dialog.open) return;
    try {
      let added = 0; persist(s => { for (const id of picked) if (!s[id]) { s[id] = enroll(now()); added++; } });
      renderDue(); report(added ? `Added ${added} ${added===1?'note':'notes'}. Ready to review today.` : 'The selected notes are already scheduled.');
    } catch (e) { report(describe(e)); }
  };
  $('[data-study-build]').onclick = () => void generate();
  $('[data-study-reveal]').onclick = () => {
    const q = questions[results.length]; if (!q || !feedback.hidden) return;
    const typed = answer.value.trim();
    if (!typed) { report('Try an answer first, or use Skip.'); answer.focus(); return; }
    if (generationInfo) report(generationInfo); else report('');
    answer.readOnly = true; feedback.hidden = false; $<HTMLButtonElement>('[data-study-reveal]').disabled = true;
    $('[data-study-match]').textContent = q.kind === 'recall' ? 'Compare your answer with the note, then grade yourself.' : matchesAnswer(typed,q.answer) ? 'Matches the expected answer. Confirm below.' : 'Not an exact match. Give yourself credit if the meaning is the same.';
    $('[data-study-source]').textContent = `Source: ${q.title}`;
    $('[data-study-expected]').textContent = `Expected answer: ${q.answer}`;
    $('[data-study-passage]').textContent = `From the note: ${q.source}`;
    $(matchesAnswer(typed,q.answer) ? '[data-study-correct]' : '[data-study-incorrect]').focus();
  };
  $('[data-study-correct]').onclick = () => { if (!feedback.hidden && questions[results.length]) { results.push('correct'); step(); } };
  $('[data-study-incorrect]').onclick = () => { if (!feedback.hidden && questions[results.length]) { results.push('incorrect'); step(); } };
  $('[data-study-skip]').onclick = () => { if (questions[results.length]) { results.push('skipped'); step(); } };
  $('[data-study-retry]').onclick = () => { results = []; step(); };
  $('[data-study-return]').onclick = $('[data-study-new]').onclick = () => { setMode('test'); search.focus(); };
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    epoch++; win.clearInterval(dayTimer); dayTimer = undefined; busy = false; clearRun(); picked.clear(); workspace = ''; notes = []; scheduleReady = false;
    $('[data-study-picked]').replaceChildren(); $('[data-study-notes]').replaceChildren(); $('[data-study-due]').replaceChildren(); $('[data-study-upcoming]').replaceChildren(); report('');
    if (opener?.isConnected && !opener.closest('[hidden],[inert]')) opener.focus();
    opener = null;
  });
  win.addEventListener('noted-study-dates', updateSchedule);
  win.addEventListener('focus', updateSchedule); doc.addEventListener('visibilitychange', updateSchedule);
  return {
    async show() {
      if (doc.querySelector('dialog[open]')) return;
      const ticket = ++epoch;
      opener = doc.activeElement instanceof win.HTMLElement ? doc.activeElement : null;
      search.value = ''; setMode('refresher'); dialog.showModal(); locked(true); report('Loading saved notes…'); $('[data-study-close]').focus();
      win.clearInterval(dayTimer); dayTimer = win.setInterval(() => { if (localCalendarDate(now()) !== queueDay) updateSchedule(); }, 60000);
      try {
        const [found, scope] = await Promise.allSettled([o.notes(),o.workspace()]);
        if (!valid(ticket)) return;
        if (found.status === 'rejected') throw found.reason;
        notes = [...found.value].sort((a,b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
        if (scope.status === 'fulfilled') { workspace = scope.value; try { schedule = readSchedule(win.localStorage,workspace); scheduleReady = true; } catch { scheduleReady = false; } }
        if (o.current() && notes.some(n=>n.id===o.current())) picked.add(o.current()!);
        renderDue(); report(scheduleReady ? '' : 'Refresher storage is unavailable. Practice tests still work.');
      } catch (e) { if (valid(ticket)) report(`Could not load saved notes: ${describe(e)}`); }
      finally { if (valid(ticket)) locked(false); }
    },
  };
}
