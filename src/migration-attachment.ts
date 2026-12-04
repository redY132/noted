import type {MigrationReport} from './migration-types.ts';
import type {openPdf} from './reading-pdf';

type AttachmentAPI = {
  migrationAttachment(batch: string, file: string): Promise<MigrationReport['files'][number]>;
  migrationPreviewBytes(batch: string, file: string): Promise<ArrayBuffer>;
};
type Pdf = Awaited<ReturnType<typeof openPdf>>;
const loadPreview = async (bytes: Uint8Array, signal: AbortSignal) =>
  (await import('./reading-pdf')).openPdf(bytes, signal);

export async function openImportedAttachment(
  target: {batch: string; file: string; page: number},
  api: AttachmentAPI,
  doc = document,
  load = loadPreview,
) {
  // Only an explicit click on a resolved archive identity can open this dialog.
  const dialog = doc.createElement('dialog');
  dialog.setAttribute('aria-label', 'Imported attachment');
  dialog.innerHTML = `<h2></h2><p data-info></p><p role="status"></p>
    <button data-enable hidden>Enable local PDF preview</button>
    <button data-close>Close</button><section hidden>
    <button data-prev>Previous page</button> <button data-next>Next page</button>
    <div class="reading-pdf-scroll"><div class="reading-pdf-stage"><canvas aria-label="Archived PDF page"></canvas></div></div>
    <p data-text></p></section>`;
  const el = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const status = el('[role=status]'), enable = el<HTMLButtonElement>('[data-enable]');
  const close = el<HTMLButtonElement>('[data-close]'), section = el('section');
  const prev = el<HTMLButtonElement>('[data-prev]'), next = el<HTMLButtonElement>('[data-next]');
  const controller = new AbortController();
  let pdf: Pdf | undefined, layer: Awaited<ReturnType<Pdf['render']>> | undefined;
  let page = target.page, busy = false;
  let kind: 'linked-pdf'|'linked-canvas'|'linked-base' = 'linked-pdf';
  const consentKey = () => 'noted-import:' + kind + ':' + target.batch;
  function remember() {
    try { doc.defaultView?.localStorage.setItem(consentKey(), 'enabled'); } catch { /* The current view stays available. */ }
    enable.hidden = true; close.textContent = 'Close';
  }
  const failure = (error: unknown) => {
    if (!controller.signal.aborted) status.textContent = String(error) + '. The original remains in the import archive.';
  };
  async function showPage() {
    if (!pdf || busy) return;
    busy = true;
    prev.disabled = next.disabled = true;
    try {
      layer?.destroy();
      const content = await pdf.page(page);
      if (controller.signal.aborted) return;
      el('[data-text]').textContent = content.text;
      layer = await pdf.render(page, el<HTMLCanvasElement>('canvas'), 800, el('.reading-pdf-stage'), content.text);
      if (controller.signal.aborted) { layer?.destroy(); return; }
      status.textContent = 'Page ' + page + ' of ' + pdf.count;
    } catch (error) { failure(error); }
    finally { busy = false; prev.disabled = page <= 1; next.disabled = page >= pdf.count; }
  }
  async function preview() {
    enable.disabled = true;
    try {
      const bytes = await api.migrationPreviewBytes(target.batch, target.file);
      if (controller.signal.aborted) return;
      if (kind !== 'linked-pdf') {
        const {showStructure} = await import('./migration-structured');
        if (controller.signal.aborted) return;
        const view=doc.createElement('section');
        await showStructure(view,kind,new TextDecoder('utf-8',{fatal:true}).decode(bytes));
        if (controller.signal.aborted) return;
        dialog.append(view); remember(); status.textContent=''; return;
      }
      const loaded = await load(new Uint8Array(bytes), controller.signal);
      if (controller.signal.aborted) { await loaded.destroy(); return; }
      pdf = loaded;
      remember(); section.hidden = false;
      const requested = page;
      page = Math.min(page, pdf.count);
      await showPage();
      if (requested !== page) status.append(' The requested page is outside this PDF.');
    } catch (error) { failure(error); enable.disabled = false; }
  }
  close.onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    controller.abort(); layer?.destroy(); void pdf?.destroy(); dialog.remove();
  }, {once: true});
  prev.onclick = () => { if (!busy && page > 1) { page--; void showPage(); } };
  next.onclick = () => { if (!busy && pdf && page < pdf.count) { page++; void showPage(); } };
  doc.body.append(dialog);
  dialog.showModal();
  status.textContent = 'Looking up the archived attachment…';
  try {
    const file = await api.migrationAttachment(target.batch, target.file);
    if (controller.signal.aborted) return;
    el('h2').textContent = file.path;
    el('[data-info]').textContent = file.bytes + ' archived bytes. Recover the original through Workspace details → Recover original imported files.';
    status.textContent = '';
    if (file.disposition !== 'linked-pdf' && file.disposition !== 'linked-base' && file.disposition !== 'linked-canvas') return;
    kind=file.disposition;
    const name={'linked-pdf':'local PDF preview','linked-base':'Base definition view','linked-canvas':'Canvas preview'}[kind];
    enable.textContent='Enable '+name;
    let enabled = false;
    try { enabled = doc.defaultView?.localStorage.getItem(consentKey()) === 'enabled'; } catch { /* Ask for this session. */ }
    enable.hidden = false; enable.onclick = () => void preview();
    close.textContent = 'Later'; close.focus();
    status.textContent = 'Use Noted’s '+name+' for matching links in this import? You can return to this link later.';
    if (enabled) await preview();
  } catch (error) { failure(error); }
}
