import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { initializeFolderPrivacy, type FolderPrivacy, type PrivacyChange } from './folder-privacy.ts';
import { agentAccessMarkup, initializeAgentAccess } from './agent-access.ts';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const courses: FolderPrivacy = {
  folderId: 'courses', private: true, privateAncestor: null,
  subfolders: 7, privateSubfolders: 7, notes: 3, privateNotes: 3,
  nestedNotes: 4, nestedPrivateNotes: 4, revision: 'reviewed',
};

function setup() {
  const dom = new JSDOM(agentAccessMarkup);
  const host = dom.window.document.body;
  Object.assign(dom.window.HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) { this.open = true; },
    close(this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new dom.window.Event('close')); },
  });
  const calls: PrivacyChange[] = [];
  const api = {
    folderPrivacy: async (id: string) => ({ ...courses, folderId: id } as FolderPrivacy),
    setFolderPrivacy: async (change: PrivacyChange) => { calls.push(change); },
  };
  const panel = initializeFolderPrivacy(host, api, id => id, async () => {});
  const field = (key: string) => host.querySelector<HTMLInputElement>('[data-privacy-' + key + ']')!;
  const dialog = host.querySelector<HTMLDialogElement>('.folder-privacy')!;
  return { host, dialog, calls, api, panel, field };
}

test('Privacy defaults to folder only, previews the count, and requires confirmation', async () => {
  const { panel, field, calls } = setup();
  await panel.open('courses');
  assert.ok(field('private').checked && field('apply').disabled);
  field('eligible').click();
  assert.match(field('summary').textContent!, /1 folder and 0 notes/);
  field('apply').click();
  assert.equal(calls.length, 0);
  field('back').click();
  field('notes').click();
  assert.match(field('summary').textContent!, /1 folder and 3 notes/);
  field('children').click();
  assert.match(field('summary').textContent!, /8 folders and 7 notes/);
  field('apply').click();
  field('apply').click();
  await tick();
  assert.deepEqual(calls, [{
    folderId: 'courses', revision: 'reviewed', private: false, includeNotes: true, includeSubfolders: true,
  }]);
  assert.match(field('status').textContent!, /Agent access/);
});

test('An inherited exclusion requires reviewing its parent and Cancel never changes access', async () => {
  const { panel, field, api, calls } = setup();
  api.folderPrivacy = async id => ({ ...courses, folderId: id, privateAncestor: id === 'lab' ? 'courses' : null });
  await panel.open('lab');
  assert.ok(field('options').hidden && field('apply').hidden);
  field('parent').click();
  await tick();
  assert.equal(field('name').textContent, 'courses');
  field('eligible').click();
  field('apply').click();
  field('close').click();
  assert.equal(calls.length, 0);
  await panel.open('courses');
  assert.ok(field('private').checked && !field('notes').checked && !field('children').checked);
});

test('Making a folder private protects the tree, and failure does not report success', async () => {
  const { panel, field, api, dialog } = setup();
  api.folderPrivacy = async () => ({ ...courses, private: false, privateNotes: 0 });
  let requested: PrivacyChange | undefined;
  api.setFolderPrivacy = async change => { requested = change; throw new Error('Permissions changed'); };
  await panel.open('courses');
  field('private').click();
  assert.ok(field('scope').hidden);
  field('apply').click();
  field('apply').click();
  await tick();
  assert.ok(requested?.private && requested.includeSubfolders && requested.includeNotes);
  assert.match(field('status').textContent!, /Permissions changed/);
  assert.ok(dialog.open && field('apply').hidden);
});

test('Agent access refreshes after a privacy change without granting or discarding draft selections', async t => {
  const { panel, field, host, calls } = setup();
  const agentDialog = host.querySelector('dialog')!;
  t.after(() => agentDialog.close());
  const folders = ['public', 'courses'].map(id => ({ id, name: id, parentId: null }));
  let grants = 0;
  const agent = initializeAgentAccess(agentDialog, {
    agentAccess: async () => ({ enabled: false, folderIds: [] }),
    agentShareableFolders: async () => calls.length ? ['public', 'courses'] : ['public'],
    setAgentAccess: async access => { grants++; return access; },
    agentConnectionStatus: async () => ({ localTransportActive: false, hostedTransportActive: false, hostedChatVerified: false }),
    agentConfiguration: async () => 'fixture',
    hostedAgentLaunch: async () => ({ program: '', arguments: [], commandLine: '', liveConnectionVerified: false }),
    cancelSubscription: async () => {},
  }, () => folders, id => id, action => void action(), panel.open);
  await agent.open();
  const box = (id: string) => host.querySelector<HTMLInputElement>('input[value="' + id + '"]')!;
  box('public').click();
  assert.ok(box('courses').disabled);
  host.querySelector<HTMLButtonElement>('[aria-label="Privacy for courses"]')!.click();
  await tick();
  field('eligible').click();
  field('apply').click();
  field('apply').click();
  await tick();
  assert.equal(grants, 0);
  assert.ok(box('public').checked && !box('courses').disabled && !box('courses').checked);
  assert.equal(host.ownerDocument.activeElement, box('courses'));
});
