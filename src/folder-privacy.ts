export interface FolderPrivacy {
  folderId: string;
  private: boolean;
  privateAncestor: string | null;
  subfolders: number;
  privateSubfolders: number;
  notes: number;
  privateNotes: number;
  nestedNotes: number;
  nestedPrivateNotes: number;
  revision: string;
}

export interface PrivacyChange {
  folderId: string;
  revision: string;
  private: boolean;
  includeSubfolders: boolean;
  includeNotes: boolean;
}

type PrivacyAPI = Pick<typeof import('./api').api, 'folderPrivacy' | 'setFolderPrivacy'>;
const count = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's');

export function initializeFolderPrivacy(
  host: HTMLElement, api: PrivacyAPI, path: (id: string) => string, flush: () => Promise<void>,
) {
  const dialog = host.ownerDocument.createElement('dialog');
  dialog.className = 'document-tool-dialog folder-privacy';
  dialog.setAttribute('aria-labelledby', 'folder-privacy-heading');
  dialog.innerHTML = `
    <div class="tool-heading">
      <h2 id="folder-privacy-heading">Folder privacy</h2>
      <button data-privacy-close>Cancel</button>
    </div>
    <h3 data-privacy-name></h3>
    <p data-privacy-current></p>
    <button data-privacy-parent hidden></button>
    <div data-privacy-options hidden>
      <fieldset>
        <legend>AI access</legend>
        <label><input type="radio" name="folder-privacy" data-privacy-private>Private</label>
        <label><input type="radio" name="folder-privacy" data-privacy-eligible>Allow AI features</label>
      </fieldset>
      <div data-privacy-scope>
        <label><input type="checkbox" data-privacy-children><span data-privacy-children-label></span></label>
        <label><input type="checkbox" data-privacy-notes><span data-privacy-notes-label></span></label>
      </div>
    </div>
    <p data-privacy-summary aria-live="polite"></p>
    <p data-privacy-effect></p>
    <p data-privacy-status role="status"></p>
    <div class="tool-actions">
      <button data-privacy-back hidden>Back</button>
      <button data-privacy-apply hidden></button>
    </div>`;
  host.append(dialog);
  const get = <T extends HTMLElement = HTMLElement>(key: string) =>
    dialog.querySelector<T>('[data-privacy-' + key + ']')!;
  const input = (key: string) => get<HTMLInputElement>(key);
  const close = get<HTMLButtonElement>('close');
  const apply = get<HTMLButtonElement>('apply');
  const back = get<HTMLButtonElement>('back');
  const parent = get<HTMLButtonElement>('parent');
  const options = get('options');
  const status = get('status');
  const summary = get('summary');
  const effect = get('effect');
  const protect = input('private'), eligible = input('eligible');
  const children = input('children'), notes = input('notes');
  let current: FolderPrivacy | undefined;
  let review: PrivacyChange | undefined;
  let saved: (() => Promise<void>) | undefined;
  let saving = false;
  let epoch = 0;

  function update() {
    if (!current) return;
    const p = current;
    const all = protect.checked;
    const subfolders = children.checked ? p.privateSubfolders : 0;
    const available = p.privateNotes + (children.checked ? p.nestedPrivateNotes : 0);
    get('scope').hidden = all;
    children.disabled = !p.privateSubfolders && !p.nestedPrivateNotes;
    get('children-label').textContent = 'Include ' + count(p.subfolders, 'subfolder');
    notes.disabled = !available;
    if (!available) notes.checked = false;
    get('notes-label').textContent = 'Include existing private notes (' + available + ')';
    const foldersChanged = all ? 1 + p.subfolders : Number(p.private) + subfolders;
    const notesChanged = all ? p.notes + p.nestedNotes : notes.checked ? available : 0;
    apply.disabled = all ? p.private : !foldersChanged && !notesChanged;
    apply.textContent = 'Review change';
    if (apply.disabled) {
      summary.textContent = '';
    } else {
      const scope = count(foldersChanged, 'folder') + ' and ' + count(notesChanged, 'note');
      summary.textContent = all ? 'Make private · ' + scope : 'Allow AI features · ' + scope;
    }
    effect.textContent = all
      ? 'Private folders block agents, AI formatting and local semantic indexing. This covers all subfolders and existing notes.'
      : 'Eligible notes can use AI formatting and local semantic indexing if enabled. Unchecked private notes and subfolders stay private. Sharing requires a separate choice in Agent access.';
  }

  async function load(id: string) {
    const ticket = ++epoch;
    current = review = undefined;
    close.textContent = 'Cancel';
    parent.hidden = back.hidden = options.hidden = apply.hidden = true;
    summary.textContent = effect.textContent = get('current').textContent = '';
    get('name').textContent = path(id);
    status.textContent = 'Checking folder privacy…';
    try {
      await flush();
      if (ticket !== epoch || !dialog.open) return;
      const p = await api.folderPrivacy(id);
      if (ticket !== epoch || !dialog.open || p.folderId !== id) return;
      current = p;
      status.textContent = '';
      if (p.privateAncestor) {
        get('current').textContent = 'A parent folder keeps this folder private. Change the parent’s privacy first.';
        parent.textContent = 'Review ' + path(p.privateAncestor);
        parent.hidden = false;
        return;
      }
      const protectedNotes = p.privateNotes + p.nestedPrivateNotes;
      get('current').textContent = (p.private ? 'Private' : 'AI features allowed') + ' · ' +
        protectedNotes + ' of ' + count(p.notes + p.nestedNotes, 'note') + ' private, including subfolders';
      protect.checked = p.private;
      eligible.checked = !p.private;
      children.checked = notes.checked = false;
      options.hidden = apply.hidden = false;
      update();
    } catch {
      if (ticket === epoch) status.textContent = 'Could not check the saved folder. Reopen Privacy to try again.';
    }
  }

  async function open(id: string, onSaved?: () => Promise<void>) {
    if (dialog.open) return;
    saved = onSaved;
    dialog.showModal();
    await load(id);
  }

  options.onchange = update;
  parent.onclick = () => {
    if (current?.privateAncestor) void load(current.privateAncestor);
    close.focus();
  };
  dialog.oncancel = event => { if (saving) event.preventDefault(); };
  close.onclick = () => { if (!saving) dialog.close(); };
  back.onclick = () => {
    review = undefined;
    back.hidden = true;
    options.hidden = false;
    status.textContent = '';
    update();
    (protect.checked ? protect : eligible).focus();
  };
  apply.onclick = async () => {
    if (!current || saving || apply.disabled) return;
    if (!review) {
      review = {
        folderId: current.folderId, revision: current.revision, private: protect.checked,
        includeSubfolders: protect.checked || children.checked,
        includeNotes: protect.checked || notes.checked,
      };
      options.hidden = true;
      back.hidden = false;
      apply.textContent = review.private ? 'Make private' : 'Confirm change';
      status.textContent = 'This clears affected agent permissions and expires related formatting requests. It cannot recall text already shared.';
      back.focus();
      return;
    }
    saving = close.disabled = apply.disabled = back.disabled = true;
    status.textContent = 'Saving privacy…';
    try {
      await api.setFolderPrivacy(review);
    } catch (reason) {
      status.textContent = 'Privacy could not be saved. ' + (reason instanceof Error ? reason.message : String(reason));
      back.hidden = apply.hidden = true;
      close.textContent = 'Close';
      return;
    } finally {
      saving = close.disabled = apply.disabled = back.disabled = false;
    }
    if (saved) {
      dialog.close();
      await saved();
    } else {
      back.hidden = apply.hidden = true;
      get('current').textContent = '';
      status.textContent = review.private ? 'Folder is private.' : 'Privacy updated. You can now choose folders in Agent access.';
      close.textContent = 'Done';
      close.focus();
    }
  };
  return { open };
}
