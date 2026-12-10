import type { Folder } from './model';

export const agentAccessMarkup = `
<dialog class="document-tool-dialog" data-library="agent" aria-label="Agent access">
  <div class="tool-heading"><h2>Agent access</h2>
  <button data-library-close>Close</button></div>
  <p>Select folders an agent may search and read while you use it. Subfolders are separate selections. Agents can read saved text only. Trash, images, executable components and other folders stay private.</p>
  <p>The connected agent may send retrieved text to its model provider. Revoking access stops future reads. It cannot recall copies already read. Enabling this bridge does not install it in an agent or send notes by itself.</p>
  <label><input type="checkbox" data-agent-enabled> Enable local agent bridge</label>
  <label><input type="checkbox" data-agent-hosted> Also allow these folders and active formatting requests through an approved hosted-chat connection</label>
  <p>Hosted chats need a private tunnel and plugin approval. Local registration does not connect a hosted chat. Leave this off until you have reviewed that connection.</p>
  <div class="agent-health" role="status">
  <p data-agent-local-health>Local tool transport: not yet checked.</p>
  <p data-agent-hosted-health>Hosted-chat connection: unverified.</p>
  <button data-agent-health-refresh>Refresh connection status</button></div>
  <div data-agent-folders></div>
  <button data-agent-save>Save access choices</button>
  <button data-agent-revoke>Revoke all access</button>
  <p role="status" data-agent-status></p>
  <details><summary>Connect a local Codex / MCP client</summary>
  <p>Add this server in your client's MCP settings, then restart it. Keep noted-agent.exe beside Noted.exe. No token or network port is needed. Web chats need a separate approved remote integration.</p>
  <pre data-agent-config></pre>
  <button data-agent-copy>Copy configuration</button></details>
  <details><summary>Connect this hosted chat</summary>
  <p>Use a private Secure MCP Tunnel associated with your ChatGPT workspace. The command below serves the hosted audience and keeps Noted's folder and revocation checks. Copying it does not start a tunnel, create credentials, install a plugin or send notes.</p>
  <pre data-agent-hosted-command></pre>
  <button data-agent-hosted-copy>Copy hosted server command</button>
  <p>A restricted runtime key, tunnel/workspace association and explicit custom-plugin approval must be completed in the official account interface. This connection is unverified until a tool call succeeds from the hosted chat. Keep runtime keys out of chat and configuration text.</p></details>
</dialog>`;

type AgentAPI = Pick<typeof import('./api').api, 'agentAccess' | 'agentShareableFolders' |
  'setAgentAccess' | 'agentConnectionStatus' | 'agentConfiguration' | 'hostedAgentLaunch' | 'cancelSubscription'>;
type Choices = Awaited<ReturnType<AgentAPI['agentAccess']>>;

export function initializeAgentAccess(
  dialog: HTMLDialogElement, api: AgentAPI, folders: () => Folder[], path: (id: string) => string,
  run: (action: () => Promise<void>) => void,
  editPrivacy?: (id: string, saved: () => Promise<void>) => Promise<void>,
) {
  const find = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const enabled = find<HTMLInputElement>('[data-agent-enabled]');
  const hosted = find<HTMLInputElement>('[data-agent-hosted]');
  const list = find('[data-agent-folders]');
  const status = find('[data-agent-status]');
  const save = find<HTMLButtonElement>('[data-agent-save]');
  const revoke = find<HTMLButtonElement>('[data-agent-revoke]');
  const localHealth = find('[data-agent-local-health]');
  const hostedHealth = find('[data-agent-hosted-health]');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let epoch = 0;
  let allowed = new Set<string>();
  let loaded = false;

  function render(access: Choices) {
    enabled.checked = access.enabled;
    hosted.checked = access.allowHosted ?? false;
    const selected = new Set(access.folderIds);
    const rows = folders().map(folder => {
      const label = dialog.ownerDocument.createElement('label');
      const input = dialog.ownerDocument.createElement('input');
      label.className = 'agent-folder';
      input.type = 'checkbox';
      input.value = folder.id;
      input.disabled = !allowed.has(folder.id);
      input.checked = !input.disabled && selected.has(folder.id);
      const name = path(folder.id);
      label.append(input, name + (input.disabled ? ' (Private)' : ''));
      if (input.disabled && editPrivacy) {
        const row = dialog.ownerDocument.createElement('div');
        row.className = 'agent-private-row';
        const button = dialog.ownerDocument.createElement('button');
        button.type = 'button';
        button.textContent = 'Privacy';
        button.setAttribute('aria-label', 'Privacy for ' + name);
        button.onclick = () => void editPrivacy(folder.id, async () => {
          const draft = choices();
          save.disabled = true;
          try {
            allowed = new Set(await api.agentShareableFolders());
            render(draft);
            status.textContent = 'Privacy updated. Check the folders you want to share and save your access choices.';
          } catch {
            loaded = false;
            list.replaceChildren();
            status.textContent = 'Privacy updated. Reopen Agent access to refresh the folder list.';
          }
          save.disabled = !loaded;
          const updated = Array.from(list.querySelectorAll('input')).find(el => el.value === folder.id);
          if (updated && !updated.disabled) updated.focus();
          else (updated?.closest('.agent-private-row')?.querySelector('button') ?? save).focus();
        });
        row.append(label, button);
        return row;
      }
      return label;
    });
    list.replaceChildren(...rows);
    if (!rows.length) list.textContent = 'Create a folder to share notes here.';
    status.textContent = access.enabled
      ? 'Local bridge enabled. Agents can read checked folders and explicit one-note requests. Private notes stay excluded.'
      : 'Access is disabled.';
  }

  function choices(): Choices {
    return {
      enabled: enabled.checked, allowHosted: hosted.checked,
      folderIds: Array.from(list.querySelectorAll<HTMLInputElement>('input:checked:enabled'))
        .map(input => input.value).filter(id => allowed.has(id)),
    };
  }

  async function update(revoking: boolean) {
    const requested = revoking ? { enabled: false, allowHosted: false, folderIds: [] } : choices();
    if (!revoking && !loaded) return;
    save.disabled = revoke.disabled = true;
    try {
      const saved = await api.setAgentAccess(requested);
      render(saved);
      if (revoking) {
        try { await api.cancelSubscription(); }
        catch { status.textContent = 'Access is disabled. Noted could not stop the current formatting job.'; }
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      if (message === 'AI_PRIVATE_NOTE') {
        try {
          allowed = new Set(await api.agentShareableFolders());
          render(requested);
          status.textContent = 'A selected folder is now private. Nothing was saved. Review the remaining folders and save again.';
        } catch {
          loaded = false;
          enabled.disabled = hosted.disabled = true;
          list.replaceChildren();
          status.textContent = 'Noted could not verify folder privacy. Reopen Agent access to try again.';
        }
      } else {
        status.textContent = 'Noted could not save access choices. ' + message;
      }
    } finally {
      save.disabled = !loaded;
      revoke.disabled = false;
    }
  }

  async function health() {
    const ticket = ++epoch;
    clearTimeout(timer);
    try {
      const connection = await api.agentConnectionStatus();
      if (ticket !== epoch) return;
      localHealth.textContent = connection.localTransportActive
        ? 'Local client connected. Access depends on your saved choices.'
        : 'No active local client detected. Restart your client if you already configured it.';
      hostedHealth.textContent = (connection.hostedTransportActive ? 'Hosted transport detected. ' : '') +
        'This check cannot verify a hosted chat.';
    } catch {
      if (ticket !== epoch) return;
      localHealth.textContent = 'Connection status unavailable. Refresh to try again.';
      hostedHealth.textContent = '';
    } finally {
      if (ticket === epoch && dialog.open) timer = setTimeout(health, 3000);
    }
  }
  dialog.addEventListener('close', () => { epoch++; clearTimeout(timer); });
  find('[data-agent-health-refresh]').onclick = () => void health();
  save.onclick = () => run(() => update(false));
  revoke.onclick = () => run(() => update(true));
  const config = find('[data-agent-config]'), command = find('[data-agent-hosted-command]');
  const copy = find<HTMLButtonElement>('[data-agent-copy]'), copyHosted = find<HTMLButtonElement>('[data-agent-hosted-copy]');
  copy.onclick = () => run(() => navigator.clipboard.writeText(config.textContent ?? ''));
  copyHosted.onclick = () => run(() => navigator.clipboard.writeText(command.textContent ?? ''));

  async function open() {
    loaded = false;
    allowed.clear();
    save.disabled = enabled.disabled = hosted.disabled = true;
    enabled.checked = hosted.checked = false;
    list.replaceChildren();
    status.textContent = 'Checking access choices…';
    const [access, shareable, local, remote] = await Promise.allSettled([
      api.agentAccess(), api.agentShareableFolders(), api.agentConfiguration(), api.hostedAgentLaunch(),
    ]);
    copy.disabled = local.status !== 'fulfilled';
    copyHosted.disabled = remote.status !== 'fulfilled';
    config.textContent = local.status === 'fulfilled' ? local.value : 'Local configuration unavailable.';
    command.textContent = remote.status === 'fulfilled' ? remote.value.commandLine : 'Hosted command unavailable.';
    if (access.status === 'fulfilled' && shareable.status === 'fulfilled') {
      allowed = new Set(shareable.value);
      loaded = true;
      render(access.value);
      save.disabled = enabled.disabled = hosted.disabled = false;
    } else {
      status.textContent = 'Noted could not load access choices. Reopen the panel to retry or revoke all access.';
    }
    dialog.showModal();
    void health();
  }
  return { open };
}
