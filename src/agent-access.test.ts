import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { agentAccessMarkup, initializeAgentAccess } from './agent-access.ts';

type AgentAPI = Parameters<typeof initializeAgentAccess>[1];
type Choices = Awaited<ReturnType<AgentAPI['agentAccess']>>;

function setup() {
  const dom = new JSDOM(agentAccessMarkup);
  const dialog = dom.window.document.querySelector('dialog')!;
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new dom.window.Event('close')); };
  const folders = ['public', 'moving', 'private'].map(id => ({ id, name: id, parentId: null }));
  let saved: Choices = { enabled: false, allowHosted: false, folderIds: ['private'] };
  let pending = Promise.resolve();
  const api: AgentAPI = {
    agentAccess: async () => saved,
    agentShareableFolders: async () => ['public', 'moving'],
    setAgentAccess: async choices => saved = choices,
    agentConnectionStatus: async () => ({
      localTransportActive: true, hostedTransportActive: false, hostedChatVerified: false,
    }),
    agentConfiguration: async () => 'local',
    hostedAgentLaunch: async () => ({ program: 'fixture', arguments: [], commandLine: 'fixture', liveConnectionVerified: false }),
    cancelSubscription: async () => {},
  };
  const panel = initializeAgentAccess(dialog, api, () => folders, id => id, action => { pending = action(); });
  const input = (selector: string) => dialog.querySelector<HTMLInputElement>(selector)!;
  const field = (id: string) => input('[data-agent-' + id + ']');
  const folder = (id: string) => input('input[value="' + id + '"]');
  const click = async (name: string) => { field(name).click(); await pending; };
  return { api, dialog, panel, field, folder, click };
}

test('Agent access refreshes private folders after a denied save and keeps the rest of the draft', async t => {
  const { api, dialog, panel, field, folder, click } = setup();
  t.after(() => dialog.close());
  await panel.open();
  assert.equal(folder('private').disabled, true);
  assert.equal(folder('private').checked, false);
  assert.match(folder('private').parentElement!.textContent!, /Private/);
  field('enabled').click();
  field('hosted').click();
  folder('public').click();
  folder('moving').click();
  const save = api.setAgentAccess;
  api.agentShareableFolders = async () => ['public'];
  api.setAgentAccess = async choices => {
    assert.deepEqual(choices.folderIds, ['public', 'moving']);
    throw 'AI_PRIVATE_NOTE';
  };
  await click('save');
  assert.match(field('status').textContent!, /Nothing was saved/);
  assert.equal((await api.agentAccess()).enabled, false);
  assert.equal(folder('moving').disabled, true);
  assert.equal(folder('moving').checked, false);
  assert.equal(folder('public').checked, true);
  assert.equal(field('health-refresh').isConnected, true);
  api.setAgentAccess = save;
  await click('save');
  assert.deepEqual(await api.agentAccess(), { enabled: true, allowHosted: true, folderIds: ['public'] });
  dialog.close();
  await panel.open();
  assert.equal(dialog.open, true);
  assert.equal(folder('public').checked, true);
  await click('health-refresh');
  assert.match(field('local-health').textContent!, /Local client connected/);
});

test('A failed save or unavailable connection status does not break reopening Agent access', async t => {
  const { api, dialog, panel, field, click } = setup();
  t.after(() => dialog.close());
  api.setAgentAccess = async () => { throw new Error('Disk full'); };
  api.agentConnectionStatus = async () => { throw new Error('Offline'); };
  api.hostedAgentLaunch = async () => { throw new Error('Unavailable'); };
  await panel.open();
  await click('save');
  assert.match(field('status').textContent!, /Disk full/);
  dialog.close();
  await panel.open();
  assert.match(field('local-health').textContent!, /status unavailable/);
  assert.ok(field('hosted-health') && field('health-refresh'));
  assert.equal(field('hosted-copy').disabled, true);
  assert.equal(field('save').disabled, false);
});

test('An unreadable policy blocks grants but leaves revocation available even if job cancellation fails', async t => {
  const { api, dialog, panel, field, click } = setup();
  t.after(() => dialog.close());
  await api.setAgentAccess({ enabled: true, allowHosted: true, folderIds: ['public'] });
  api.agentShareableFolders = async () => { throw new Error('AI_PRIVACY_POLICY_INVALID'); };
  api.cancelSubscription = async () => { throw new Error('Cancellation failed'); };
  await panel.open();
  assert.equal(field('save').disabled, true);
  assert.equal(field('enabled').disabled, true);
  await click('revoke');
  assert.deepEqual(await api.agentAccess(), { enabled: false, allowHosted: false, folderIds: [] });
  assert.match(field('status').textContent!, /Access is disabled/);
  assert.equal(field('save').disabled, true);
});
