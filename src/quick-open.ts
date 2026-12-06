import type { Folder, NoteSummary, Page } from './model.ts';

import { createSearchGraph, type SearchGraph } from './search-graph.ts';

interface Options {
  graph?(query: string): Promise<SearchGraph>;
  search(query: string, cursor: number): Promise<Page<NoteSummary>>;
  indexing?(): Promise<boolean>;
  folders(): Folder[];
  current(): string | null;
  open(id: string): Promise<boolean>;
  focusEditor(): void;
}
export function initializeQuickOpen(host: HTMLElement, options: Options) {
  host.innerHTML = `<dialog class="quick-open-dialog" aria-labelledby="quick-open-title">
    <header><h2 id="quick-open-title">Search notes</h2><button type="button" data-quick-close aria-label="Close search">Esc</button></header>
    <input id="quick-open-search" type="search" autocomplete="off" aria-label="Search all saved notes" aria-describedby="quick-open-status" placeholder="Search titles, text or tags">
    <p id="quick-open-status" role="status" aria-live="polite"></p><div data-quick-results aria-label="Matching saved notes"></div>
    <div class="quick-open-actions"><button type="button" data-quick-more hidden>Show more notes</button><button type="button" data-quick-retry hidden>Retry search</button></div>
    <figure data-search-graph hidden><figcaption><span>Note graph</span><span data-graph-count></span></figcaption><canvas aria-label="Note connections"></canvas></figure>
  </dialog>`;
  const $ = <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  const dialog = $<HTMLDialogElement>('dialog'), input = $<HTMLInputElement>('#quick-open-search'), results = $('[data-quick-results]');
  const more = $<HTMLButtonElement>('[data-quick-more]'), retry = $<HTMLButtonElement>('[data-quick-retry]');
  const figure = $('[data-search-graph]'), count = $('[data-graph-count]');
  const canvas = $<HTMLCanvasElement>('canvas');
  const graph = options.graph ? createSearchGraph(canvas) : null;
  let graphRequest = 0;
  async function refreshGraph(query: string) {
    if (!graph || !options.graph) return;
    const request = ++graphRequest;
    figure.hidden = false;
    count.textContent = 'Updating…';
    try {
      const data = await options.graph(query);
      if (request !== graphRequest || !dialog.open) return;
      const size = data.nodes.length;
      count.textContent = String(size) + (size === 1 ? ' note' : ' notes');
      canvas.setAttribute('aria-label', count.textContent + ', ' + data.edges.length + ' connections');
      graph.update(data, Boolean(query));
    } catch {
      if (request !== graphRequest || !dialog.open) return;
      graph.clear(); count.textContent = 'Graph unavailable';
    }
  }
  dialog.inert = true;
  let ticket = 0, timer: ReturnType<typeof setTimeout> | undefined, items: NoteSummary[] = [], cursor: number | null = null, total = 0;
  let searching = false, opening = false, retryPage = false, restoreOnClose = true, returnFocus: HTMLElement | null = null;
  function status(text: string) { $('#quick-open-status').textContent = text; }
  function closeDialog(restore=true) { restoreOnClose=restore; ++ticket; clearTimeout(timer); searching = false; dialog.inert = true; dialog.close(); }
  function folderPath(id: string | null) {
    const path: string[] = [], seen = new Set<string>(), folders = options.folders();
    while (id && !seen.has(id)) { seen.add(id); const folder = folders.find(f => f.id === id); if (!folder) return path.length ? `Folder unavailable / ${path.join(' / ')}` : 'Folder unavailable'; path.unshift(folder.name); id = folder.parentId; }
    return path.length ? path.join(' / ') : 'Unfiled';
  }
  function controls() {
    input.disabled = opening;
    $<HTMLButtonElement>('[data-quick-close]').disabled = opening;
    $<HTMLButtonElement>('[data-quick-more]').disabled = searching || opening;
    $<HTMLButtonElement>('[data-quick-retry]').disabled = searching || opening;
    for (const row of results.querySelectorAll<HTMLButtonElement>('button')) row.disabled = opening;
  }
  function render() {
    const focused = (host.ownerDocument.activeElement as HTMLElement | null)?.dataset.quickNote;
    results.replaceChildren();
    for (const note of items) {
      const button = host.ownerDocument.createElement('button'); button.type = 'button'; button.dataset.quickNote = note.id;
      if (note.id === options.current()) button.setAttribute('aria-current', 'page');
      const title = host.ownerDocument.createElement('strong'); title.textContent = note.title || 'Untitled';
      const location = host.ownerDocument.createElement('span'); location.textContent = folderPath(note.folderId);
      button.append(title, location); results.append(button);
    }
    if (focused) (Array.from(results.querySelectorAll<HTMLButtonElement>('button')).find(row => row.dataset.quickNote === focused) ?? input).focus({ preventScroll: true });
    $('[data-quick-more]').hidden = cursor === null;
    controls();
  }
  async function search(reset = true) {
    if (!dialog.open || opening || !reset && cursor === null) return;
    clearTimeout(timer);
    const request = ++ticket, query = input.value.trim(), pageCursor = reset ? 0 : cursor!;
    if (reset) void refreshGraph(query);
    const originalFocus = host.ownerDocument.activeElement, previousLength = items.length;
    const keepPagingFocus = () => !reset && (originalFocus === more || originalFocus === retry) &&
      (host.ownerDocument.activeElement === originalFocus || host.ownerDocument.activeElement === host.ownerDocument.body);
    retryPage = false;
    searching = true; results.setAttribute('aria-busy', 'true'); retry.hidden = true;
    if (reset) { items = []; cursor = null; results.replaceChildren(); $('[data-quick-more]').hidden = true; }
    status('Searching saved notes.'); controls();
    try {
      const [page, indexing] = await Promise.all([options.search(query, pageCursor), options.indexing?.() ?? false]);
      if (request !== ticket || !dialog.open) return;
      const seen = new Set(reset ? [] : items.map(note => note.id));
      items = [...(reset ? [] : items), ...page.items.filter(note => { if (seen.has(note.id)) return false; seen.add(note.id); return true; })];
      cursor = page.nextCursor; total = page.total; searching = false; results.removeAttribute('aria-busy'); render();
      if (keepPagingFocus()) {
        const rows = results.querySelectorAll<HTMLButtonElement>('button');
        (rows[Math.min(previousLength, rows.length - 1)] ?? input).focus();
      }
      $('[data-quick-retry]').hidden = !indexing; $('[data-quick-retry]').textContent = indexing ? 'Refresh results' : 'Retry search';
      status(indexing ? `${total ? `${items.length} notes found so far. ` : ''}The search index is updating. ${total ? 'Refresh results to check for more notes.' : 'Results will refresh here.'}` : !total ? query ? 'No matching notes. Try another word.' : 'No saved notes yet. Close this dialog and create a note.' : `${items.length} of ${total} ${total === 1 ? 'note' : 'notes'}${query ? ' found' : ', recently written'}.`);
      if (indexing && !items.length) timer = setTimeout(() => void search(), 1000);
    } catch {
      if (request !== ticket || !dialog.open) return;
      retryPage = !reset; searching = false; results.removeAttribute('aria-busy');
      retry.hidden = false; retry.textContent = retryPage ? 'Retry loading more notes' : 'Retry search';
      if (retryPage) more.hidden = true;
      status(retryPage ? 'Could not load more notes. The results already shown are still available.' : 'Notes could not be searched. Your current note is unchanged. Retry the search.');
      controls();
      if (keepPagingFocus()) retry.focus();
    }
  }
  async function openNote(id: string) {
    if (opening || !items.some(note => note.id === id)) return;
    opening = true; searching = false; ++ticket; clearTimeout(timer); results.removeAttribute('aria-busy'); controls(); status('Saving your current draft and opening the note.');
    try {
      if (!await options.open(id)) throw new Error('Navigation refused');
      closeDialog(false); options.focusEditor();
    } catch { status('The note could not open. Your current draft is preserved. Check the save or recovery message, then try again.'); }
    finally { opening = false; controls(); if (dialog.open) Array.from(results.querySelectorAll<HTMLButtonElement>('button')).find(row => row.dataset.quickNote === id)?.focus(); }
  }
  input.oninput = () => {
    ++graphRequest;
    ++ticket; clearTimeout(timer); items = []; cursor = null; searching = true; retryPage = false;
    results.replaceChildren(); results.setAttribute('aria-busy', 'true'); $('[data-quick-more]').hidden = true; $('[data-quick-retry]').hidden = true;
    status('Searching saved notes.'); controls(); timer = setTimeout(() => void search(), 140);
  };
  results.onclick = event => { const id = (event.target as Element).closest<HTMLElement>('[data-quick-note]')?.dataset.quickNote; if (id) void openNote(id); };
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) { event.preventDefault(); event.stopPropagation(); if (!opening) closeDialog(); return; }
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const rows = Array.from(results.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    if (!rows.length) return;
    const at = rows.indexOf(host.ownerDocument.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown') { event.preventDefault(); rows[Math.min(rows.length - 1, at + 1)].focus(); }
    if (event.key === 'ArrowUp') { event.preventDefault(); if (at <= 0) input.focus(); else rows[at - 1].focus(); }
    if (event.key === 'Enter' && event.target === input && !searching) { event.preventDefault(); void openNote(rows[0].dataset.quickNote!); }
    if ((event.key === 'Home' || event.key === 'End') && at >= 0) { event.preventDefault(); rows[event.key === 'Home' ? 0 : rows.length - 1].focus(); }
  });
  $('[data-quick-close]').onclick = () => closeDialog();
  more.onclick = () => void search(false);
  retry.onclick = () => void search(!retryPage);
  dialog.addEventListener('cancel', event => { if (opening) event.preventDefault(); else { ++ticket; clearTimeout(timer); dialog.inert = true; } });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    ++graphRequest; graph?.clear();
    ++ticket; clearTimeout(timer); searching = false; dialog.inert = true;
    if (restoreOnClose) { if (returnFocus?.isConnected && !returnFocus.closest('[hidden],[inert]')) returnFocus.focus({ preventScroll: true }); else options.focusEditor(); }
  });
  return {
    show(returnTo?: HTMLElement) {
      if (dialog.open) { input.focus(); input.select(); return; }
      if (host.ownerDocument.querySelector('dialog[open]')) return;
      restoreOnClose=true;returnFocus = returnTo ?? host.ownerDocument.activeElement as HTMLElement | null; input.value = ''; dialog.inert = false; dialog.showModal(); input.focus(); void search();
    },
    destroy() { ++graphRequest; graph?.destroy(); ++ticket; clearTimeout(timer); if (dialog.open) closeDialog(); host.replaceChildren(); },
  };
}
