import { Editor, getSchema } from '@tiptap/core';
import 'katex/dist/katex.min.css';
import 'mathlive/fonts.css';
import './markup-preview.css';
import { closeHistory } from '@tiptap/pm/history';
import { isMapImage } from './mind-map-image';
import { createEditorExtensions } from './editor-extensions';
import { editingMarkup, initializeEditingUI } from './editing-ui';
import { api, browserPreview } from './api';
import { NoteSession, type Folder, type Note, type NoteSummary, type SchemaId } from './model';
import { installMetrics } from './metrics';
import { openUrl } from '@tauri-apps/plugin-opener';
import { noteLinkTarget } from './note-links';
import {currentBlockId,focusBlock} from './block-links';
import { componentMarkup, initializeComponentUI } from './component-ui';
import { documentFromEditor, documentToEditor } from './document-model';
import { initializeSchemaUI } from './schema-ui';
import { SchemaRegistry } from './document-schema';
import { builtinComponentDefinitions } from './component-runtime-examples';
import { ComponentRuntimeHost, installComponentDefinition } from './component-runtime';
import {initializeBackupUI} from './workspace-backup-ui';
import {openImportedAttachment} from './migration-attachment';
import {initializeMigrationUI} from './migration-ui';
import './migration.css';
import {validateRenderedDocument} from './render-validation';
import { initializeDocumentTools } from './document-tools-ui';
import type { DocumentSchema } from './document-schema';
import type { ComponentDefinition } from './component-runtime-types';
import {initializeLibrary} from './library-ui';
import {initializePresets} from './presets-ui';
import {initializeReading} from './reading-ui';
import {captureEditorReturn} from './editor-return';
import {prepareReadingInsertion} from './reading-insertion';
import {readingCitation} from './reading-model';
import './presets-ui.css';
import './library.css';
import './style.css';
import './editing.css';
import './components.css';
import './component-motion.css';
import { connectionHandle, connectionsMarkup, initializeConnectionsUI } from './connections-ui';
import './connections-ui.css';
import { initializeSemanticControls } from './semantic-controls';
import { initializeAppearance } from './appearance';
import { applyLayoutPreferences, initializeShell, readLayout, shellTopbar, shellPopovers } from './shell-ui';
import './shell-ui.css';
import './shell-motion.css';
import './theme.css';
import { initializeNoteTitle } from './note-title';
import './note-title.css';
import './error-banner.css';
import './workspace-backup.css';
import { initializeNavigation, navigationMarkup } from './navigation-panel';
import './navigation-panel.css';
import { initializeDashboard, dashboardMarkup } from './dashboard';
import { settingsMarkup } from './workspace-settings';
import { noteTile, iconButton } from './dashboard-model';
import './note-link-picker.css';
import './ai-request-summary.css';
import { NavigationHistory, type HistoryTarget } from './navigation-history';
import { captureNoteView, restoreNoteView, captureNoteReadingPoint, restoreNoteReadingPoint } from './note-view-state';
import { initializeNoteHistory } from './note-history-ui';
import './note-history.css';
import './ai-activity.css';
import { initializeNoteActions } from './note-actions-ui';
import './note-actions.css';
import { initializeDocumentOutline } from './document-outline-ui';
import './document-outline.css';
import { localCalendarDate } from './review-calendar';
import { initializePreviousSave } from './previous-save-ui';
import './previous-save.css';
import { initializeHelp } from './help-ui';
import './help.css';
import './selection.css';
import './text-color.css';
import { initializeWritingWidth } from './writing-width';
import { initializeWritingPosition } from './writing-position';
import { initializeReadingResize } from './reading-resize';
import './writing-width.css';
import './paragraph-typography.css';
import './table-insert.css';
import './authoring-dialog.css';
import { initializeMarketplace } from './tool-marketplace';
import { initializeThemeStudio } from './theme-studio';
import { initializeVimControls } from './vim-controls';
import { insertLocalImage as insertSketchImage, replaceMapImage, selectedComponent } from './note-components';
import './customization.css';
import { initializeToolbox } from './toolbox-ui';
import './toolbox.css';
import {createNoteWithFocus} from './note-creation-focus';
import './note-location.css';
import './dashboard.css';
import {createNoteLocator,type NoteLocation} from './note-location';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const escape = (text: string) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const appearance = initializeAppearance();
const initialLayout = readLayout();
applyLayoutPreferences(initialLayout);
const schemaControl = editingMarkup.match(/<label class="schema-control">[\s\S]*?<\/label>/)?.[0] ?? '';
const formattingMarkup = editingMarkup.replace(schemaControl,'').replace('<div class="formatbar"','<div id="formatting-tools" class="formatbar"');
$('#app').innerHTML = `
  ${navigationMarkup}
  <main class="workspace">
    ${shellTopbar}
    <div id="ai-activity-host"></div>
    <div id="error-banner" class="error-banner" role="alert" hidden><span id="error-message" role="region" aria-label="Error details" tabindex="0"></span><div><button id="retry-save">Retry save</button><button id="recover-draft">Recover draft / keep both</button><button id="download-draft">Download draft</button><button id="dismiss-error" aria-label="Dismiss message">×</button></div></div>
    <section id="empty-state" class="empty-state"><div>${iconButton('empty-new','plus','New note (Ctrl+N)')}${iconButton('empty-search','search','Search all notes (Ctrl+K)')}${iconButton('empty-folder','folder','File explorer (Ctrl+Shift+E)')}${iconButton('empty-settings','settings','Settings (Ctrl+,)')}</div></section>
    <section id="note-pane" class="note-pane" hidden>
      <div class="note-product-actions"><button id="insert-mind-map" type="button">Mind map</button><button id="open-presets">Note presets</button><button type="button" id="edit-schema" title="Free Placement, reusable schemas and full document guides">Schemas &amp; layout</button><button id="open-ai-formatting">Format with AI</button><button id="copy-block-link">Copy block link</button><button id="trash-current">Move note to Trash</button></div>${formattingMarkup}
      ${componentMarkup.replace('<div class="component-toolbar"','<div id="layout-tools" class="component-toolbar"')}
      <div class="document-scroll"><article class="document" data-schema="default"><div id="note-kicker" class="document-kicker"><span id="note-date"></span></div><textarea id="note-title" class="note-title" aria-label="Note title" aria-describedby="note-title-hint" placeholder="Untitled" maxlength="300" rows="1"></textarea><span id="note-title-hint" hidden>Press Enter to move into the note body.</span><div id="note-details" class="note-properties">${schemaControl}<label><span>Folder</span><select id="note-folder" aria-label="Move note to folder"></select></label><label class="tag-field"><span>Tags</span><input id="note-tags" aria-label="Note tags, separated by commas" placeholder="Add tags, separated by commas" /></label></div><div id="editor"></div></article></div>
      <footer id="note-footer" class="editor-footer"><span id="word-count">0 words</span><span id="revision-label"></span></footer>
    </section>
  </main>
  ${connectionsMarkup}
  ${shellPopovers}
  ${dashboardMarkup}
  ${settingsMarkup}
  <div id="library-ui-host"></div><div id="presets-ui-host"></div><div id="schema-ui-host"></div><div id="interactive-ui-host"></div><div id="document-api-host"></div><div id="note-history-host"></div><div id="document-outline-host"></div><div id="previous-save-host"></div><div id="help-host"></div>
  <dialog id="folder-dialog"><form id="folder-form"><h2>New folder</h2><label>Folder name<input id="folder-name" required maxlength="100" autocomplete="off" /></label><label>Inside<select id="folder-parent"></select></label><div class="dialog-actions"><button type="button" data-close="folder-dialog">Cancel</button><button type="submit" class="primary">Create folder</button></div></form></dialog>
  <dialog id="link-dialog" aria-labelledby="link-dialog-title"><h2 id="link-dialog-title">Link to a note</h2><p class="dialog-description">Links keep their destination when notes are renamed or moved.</p><label class="search-box"><input id="link-search" type="search" aria-label="Find a note to link" placeholder="Find a note…" /></label><div id="link-results" class="link-results" role="group" aria-label="Matching notes" tabindex="0"></div><div class="dialog-actions"><button type="button" data-close="link-dialog">Cancel</button></div></dialog>
  <dialog id="workspace-dialog" aria-labelledby="workspace-title"><header class="workspace-header"><h2 id="workspace-title">Workspace</h2><button type="button" data-close="workspace-dialog">Close</button></header><div id="workspace-backup-host"></div><div id="workspace-migration-host"></div><p id="workspace-path" class="workspace-path"></p><p class="dialog-description">Core editing and keyword search work offline. Generate proposal sends the approved saved note and instructions to OpenAI through your signed-in Codex client. Permitted agents can read explicitly shared folders or active one-note requests and may send that text to their model provider. Full-document guidance requires per-request consent. The desktop search index can be rebuilt from your note files.</p><div class="dialog-actions"><button id="rebuild-index">Rebuild search index</button></div></dialog>`;

let folders: Folder[] = [];
let notes: NoteSummary[] = [];
let workspaceTotal = 0;
let navigationUI: ReturnType<typeof initializeNavigation> | null = null;
let dashboard: ReturnType<typeof initializeDashboard> | null = null;
const noteHistory = new NavigationHistory();
let historyUI: ReturnType<typeof initializeNoteHistory> | null = null;
let outlineUI: ReturnType<typeof initializeDocumentOutline> | null = null;
let previousSaveUI: ReturnType<typeof initializePreviousSave> | null = null;
let selectedFolder: string | null | 'all' = 'all';
let session: NoteSession | null = null;
let editor: Editor | null = null;
const noteTitleUI = initializeNoteTitle($<HTMLTextAreaElement>('#note-title'), () => { editor?.view.focus(); });
let navigating = false;
let noteLocator:ReturnType<typeof createNoteLocator>|null=null,noteLocationTicket=0;
let readingPositionEpoch = 0;
let readingLayoutVersion = 0;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let countTimer: ReturnType<typeof setTimeout> | undefined;
let searchTimer: ReturnType<typeof setTimeout> | undefined;
let searchGeneration = 0;
let saveError = false;
let workspaceWarningKey = '';
let linkSelection: { from:number; to:number; editor:Editor; doc:Editor['state']['doc']; noteId:string } | null = null;
let listCursor: number | null = null;
let loadedList: NoteSummary[] = [];
let listRefreshTimer: ReturnType<typeof setTimeout> | undefined;
let deferredListReset = false;
let indexPollTimer: ReturnType<typeof setTimeout> | undefined;
let inlineLinkNotes = new Map<string, NoteSummary>();
let inlineSearchGeneration = 0;
const editorExtensions = () => createEditorExtensions(() => session?.note.presentation.schemaId ?? 'default');
const editingUI = initializeEditingUI({ getEditor: () => editor, getSchema: () => session?.note.presentation.schemaId ?? 'default', error });
const componentUI = initializeComponentUI({ getEditor: () => editor, getNoteId: () => session?.note.id ?? null, importAsset: (id, file) => api.importAsset(id, file), error });
const schemaRegistry = new SchemaRegistry([], async definitions => { for (const definition of definitions) await api.saveDocumentDefinition('schema', definition); });
const schemaUI = initializeSchemaUI($('#schema-ui-host'), {getFolder:()=>folders.find(f=>f.id===session?.note.folderId),getEditor:()=>editor,getNote:()=>session?.note??null,askAI:()=>library.open('ai-schema'), registry:schemaRegistry,validate:async (target,content,previewHost)=>{const note=session?.note;if(!note)throw new Error('Open a note first.');const candidate=documentFromEditor(content,note.id,note.document);const rendered=await validateRenderedDocument({editor:target,document:candidate,content,noteId:note.id,schemaId:note.presentation.schemaId,resolveAsset:id=>api.assetUrl(note.id,id),releaseAsset:api.releaseAssetUrl,previewHost});if(previewHost)return rendered;rendered.dispose();}, getLegacySchema:()=>session?.note.presentation.schemaId??'default',error});
$('#schema-ui-host').querySelector<HTMLElement>('[data-schema-open]')!.hidden = true;
$('#edit-schema').onclick = () => schemaUI.open();
const documentTools=initializeDocumentTools($('#document-api-host'),{getEditor:()=>editor,getNote:()=>session?.note??null,getRuntime:()=>componentRuntime,flush,error,persistDefinition:async definition=>{await api.saveDocumentDefinition('component',definition);}});
$('#interactive-library').onclick=()=>documentTools.openComponents();
$('#document-operations').onclick=()=>documentTools.openOperations();
const presets=initializePresets($('#presets-ui-host'),{editor:()=>editor,note:()=>session?.note??null,flush,error,assetUrl:api.assetUrl,releaseAssetUrl:api.releaseAssetUrl});
async function refreshLibrary(){const page=await api.pageNotes('',undefined,0,80);notes=page.items;folders=await api.folders();renderFolders();await renderList();if(session)refreshMetadata();connectionsUI.changed();}
const library=initializeLibrary($('#library-ui-host'),{schemaDefinitions:()=>schemaRegistry.list(),activityHost:$('#ai-activity-host'),schema:()=>schemaRegistry.get(editor?.state.doc.attrs.schemaReference??{id:session?.note.presentation.schemaId??'default',version:1}),note:()=>session?.note??null,editor:()=>editor,folders:()=>folders,flush,open:openNote,adopt:note=>{clearTimeout(saveTimer);captureCurrentVisit();showNote(note);noteHistory.record(note);historyUI?.sync();resetReadingPosition();$('#error-banner').hidden=true;},closed:()=>{clearTimeout(saveTimer);clearTimeout(countTimer);captureCurrentVisit();if(session)noteHistory.unavailable(session.note.id);editor?.destroy();editor=null;componentRuntime?.destroy();componentRuntime=null;releaseAssets();session=null;saveError=false;$('#note-pane').hidden=true;$('#empty-state').hidden=false;updateSaveState();historyUI?.sync();},restored:note=>{noteHistory.restored(note);historyUI?.sync();},refresh:refreshLibrary,error,proposal:(ops,settings)=>documentTools.openProposal(ops,settings)});
$('#manage-folders').onclick=()=>library.open('folders');$('#open-trash').onclick=()=>library.open('trash');$('#open-review').onclick=()=>library.open('review');$('#open-study').onclick=()=>library.open('study');$('#open-agent').onclick=()=>library.open('agent');$('#recover-draft').onclick=()=>library.open('conflict');$('#open-presets').onclick=()=>presets.open();$('#open-ai-formatting').onclick=()=>library.open('ai');$('#trash-current').onclick=()=>library.trashCurrent();
const readingHost=document.createElement('div');document.body.append(readingHost);
const readingUI=initializeReading(readingHost,{focusEditor:()=>editor?.view.focus(),captureReturn:()=>{const restore=editor?captureEditorReturn(editor,$('.document-scroll'),()=>editor):null;return()=>{if(!restore?.())editor?.view.focus();};},prepareBatch:(source,ids)=>prepareReadingInsertion(()=>editor&&session?{editor,id:session.note.id,title:session.note.title,freePlacement:schemaRegistry.get(editor.state.doc.attrs.schemaReference??{id:'default',version:1})?.layout==='free'}:null,flush,source,ids),refresh:refreshLibrary,openNote,insert:async(source,annotation)=>{
 const target=editor,note=session?.note;if(!target||!note||!target.isEditable)throw Error('Open a writable note before inserting a citation.');
 await flush();if(target!==editor||session?.note.id!==note.id)throw Error('The open note changed. Insert again.');
 const href=`noted://note/${source.id}#block=reading-${annotation.id}`;let exists=false;target.state.doc.descendants(node=>{if(node.marks.some(mark=>mark.type.name==='link'&&mark.attrs.href===href))exists=true;});
 if(!exists){target.view.dispatch(closeHistory(target.state.tr));target.commands.insertContentAt(target.state.doc.content.size,readingCitation(source,annotation));target.view.dispatch(closeHistory(target.state.tr));await flush();}
 return note.id;
}});

const trashConfirmation=document.createElement('dialog');trashConfirmation.className='authoring-dialog';trashConfirmation.id='trash-confirmation';trashConfirmation.setAttribute('aria-labelledby','trash-confirmation-title');
trashConfirmation.innerHTML='<form method="dialog"><header><h2 id="trash-confirmation-title">Move note to Trash?</h2><button value="cancel">Cancel</button></header><div class="authoring-dialog-body"><p id="trash-confirmation-note"></p><p>The saved note and its assets remain recoverable from Tools → Trash. This does not permanently delete them.</p></div><footer><button type="button" id="confirm-trash-note">Move to Trash</button></footer></form>';document.body.append(trashConfirmation);
let trashTarget:string|null=null;
$('#trash-current').onclick=()=>{if(!session||navigating||document.querySelector('dialog[open]'))return;trashTarget=session.note.id;$('#trash-confirmation-note').textContent=session.note.title||'Untitled';trashConfirmation.showModal();trashConfirmation.querySelector<HTMLButtonElement>('[value=cancel]')!.focus();};
$('#confirm-trash-note').onclick=()=>{const target=trashTarget;trashConfirmation.close();if(target&&session?.note.id===target&&!navigating)void library.trashCurrent();};
trashConfirmation.addEventListener('close',()=>{trashTarget=null;});
initializeBackupUI($('#workspace-backup-host'),{native:!browserPreview,api,flush,error});
initializeMigrationUI($('#workspace-migration-host'),{native:!browserPreview,api,flush,error});
const shell = initializeShell({appearance,getEditor:()=>editor,newNote:()=>void newNote(),quickOpen:()=>{if(!navigating)dashboard?.show();},showNoteFolder:()=>void showNoteInFolder(),workspace:()=>$<HTMLDialogElement>('#workspace-dialog').showModal(),closeTransient:()=>{connectionsUI.close();dashboard?.hide();},navigationChanged:open=>{if(!open)noteLocationTicket++;navigationUI?.setOpen(open);if(open)navigationUI?.choose(selectedFolder);dashboard?.explorerChanged(open);}},initialLayout);
const connectionsUI = initializeConnectionsUI({api,current:()=>session?.note ?? null,open:async id=>{await openNote(id);return session?.note.id===id;},folder:folderPath,error});
navigationUI = initializeNavigation($('#navigation-panel'), {
  select: collection => {
    noteLocationTicket++;
    selectedFolder = collection;
    clearTimeout(searchTimer);
    $<HTMLInputElement>('#search').value = '';
    void renderList();
  },
  open: async id => { await openNote(id); return session?.note.id === id; },
  close: () => shell.setPanel('navigation', false),
  focusEditor: () => editor?.view.focus(), edges: ids => api.dashboardEdges(ids),
  parentNotes: (folder, cursor) => api.pageNotes('', folder, cursor, 80),
});
navigationUI.setOpen(shell.isOpen('navigation'));
noteLocator=createNoteLocator({current:()=>session?{id:session.note.id,folderId:session.note.folderId}:null,blocked:()=>navigating,version:()=>noteLocationTicket,save:flush,reveal:revealNoteInFolder,changed:syncNoteLocation,error});
const writingPosition=initializeWritingPosition({scroll:$('.document-scroll'),current:()=>editor&&!editor.isDestroyed?{root:editor.view.dom,version:editor.state.doc,epoch:readingPositionEpoch}:null});
const readingResize=initializeReadingResize({
  scroll:$('.document-scroll'),
  stamp:()=>editor&&!editor.isDestroyed&&session&&!navigating?`${session.note.id}:${readingPositionEpoch}:${readingLayoutVersion}`:null,
  capture:()=>editor?captureNoteReadingPoint(editor,$('.document-scroll')):null,
  settling:writingPosition.settling,restoredScroll:writingPosition.restoredScroll,interrupt:writingPosition.cancel,
  restore:point=>{if(!editor)return;writingPosition.cancel();if(restoreNoteReadingPoint(editor,$('.document-scroll'),point)){writingPosition.capture();writingPosition.restore();}},
});
initializeWritingWidth($('#appearance-popover'),{beforeChange:writingPosition.capture,afterChange:writingPosition.restore});
historyUI = initializeNoteHistory($('#note-history-host'), {
  history: noteHistory, busy: () => navigating, folder: folderPath,
  go: target => navigate(() => api.load(target.id), target), focusEditor: () => editor?.view.focus(),
});
initializeNoteActions($('.workspace'), $('#view-popover'));
outlineUI = initializeDocumentOutline($('#document-outline-host'), { menu: $('#view-popover'), editor: () => editor, noteId: () => session?.note.id ?? null, title: () => session?.note.title ?? '', busy: () => navigating, scroll: () => $('.document-scroll'), beforeJump: () => { readingPositionEpoch++;readingResize.changed(); } });
previousSaveUI = initializePreviousSave($('#previous-save-host'), {
  menu: $('#view-popover'), current: () => session?.note ?? null, busy: () => navigating,
  snapshot: () => { if (!session || !editor) throw new Error('Open a note first.'); const note = structuredClone(session.note); note.document = documentFromEditor(editor.getJSON(), note.id, note.document); note.content = documentToEditor(note.document); note.formatVersion = 2; return note; },
  previous: api.previousNote, flush, recover: api.recoverDraft, changed: refreshLibrary,
  open: async id => { await openNote(id); return session?.note.id === id; }, focusEditor: () => editor?.view.focus(),
});
initializeHelp($('#help-host'), { menu: $('#view-popover'), focusEditor: () => editor?.view.focus() });
const writingToolbox=initializeToolbox({setPanel:(panel,open)=>shell.setPanel(panel,open),beforeChange:writingPosition.capture,afterChange:writingPosition.restore});
initializeThemeStudio($('#appearance-popover'));
const vimControls=initializeVimControls($('#view-popover'),()=>editor);
const marketButtons=[$('#appearance-popover'),$('#toolbox-dialog header')].map(host=>{const button=document.createElement('button');button.type='button';button.textContent='Tool marketplace';host.append(button);return button;});
initializeMarketplace({getEditor:()=>editor,report:error,core:writingToolbox.tools(),runCore:writingToolbox.runIncluded,canRunCore:writingToolbox.canRun,update:writingToolbox.setAddons,openButtons:marketButtons,
  async saveSketch(target,file){
    const noteId=session?.note.id;if(!noteId || editor!==target || !target.isEditable)throw Error('Reopen the original note to insert the drawing.');
    const asset=await api.importAsset(noteId,file);
    if(editor!==target || target.isDestroyed || session?.note.id!==noteId || !target.isEditable)throw Error('The note changed while saving the drawing.');
    insertSketchImage(target,asset.id,file.name);target.view.focus();
  }});
dashboard=initializeDashboard({
  current:()=>session?.note??null,open:openNote,focus:()=>editor?.view.focus(),
  explorer:()=>shell.isOpen('navigation'),setExplorer:open=>shell.setPanel('navigation',open),
  blocked:()=>navigating,closeConnections:()=>{if(connectionsUI.isOpen())connectionsUI.close();},
  dragging:connectionsUI.isDragging,refreshEdges:()=>navigationUI?.refreshEdges(),
});
let mapWindow:ReturnType<typeof import('./mind-map').openMindMap>|undefined;
let openingMap=false;
async function launchMap(existing?:{position:number;assetId:string}){
  const target=editor,noteId=session?.note.id;
  if(!target||!noteId||!target.isEditable||mapWindow||openingMap||navigating)return;
  const doc=target.state.doc,selection=target.state.selection;
  const valid=()=>editor===target&&!target.isDestroyed&&target.isEditable&&session?.note.id===noteId&&!navigating&&target.state.doc.eq(doc);
  openingMap=true;
  try{
    const [{openMindMap},saved]=await Promise.all([import('./mind-map'),existing?api.readAsset(noteId,existing.assetId):null]);
    if(!valid()||document.querySelector('dialog[open]'))throw Error('The note changed. Open the map again.');
    mapWindow=openMindMap({
      bytes:saved?.bytes,
      async save(file,alt){
        if(!valid())throw Error('The note changed. Export the map before closing and reopen the note.');
        const asset=await api.importAsset(noteId,file);
        if(!valid())throw Error('The note changed while the map was being saved. Export the map to keep your changes.');
        if(!existing&&!target.state.selection.eq(selection)){
          target.view.dispatch(target.state.tr.setSelection(selection.getBookmark().resolve(target.state.doc)));
        }
        const applied=existing?replaceMapImage(target,existing.position,existing.assetId,asset.id,alt):insertSketchImage(target,asset.id,alt);
        if(!applied)throw Error('Cannot insert the map here. Export the map before closing.');
        // The note owns the change now. Keep a failed disk save in the normal draft recovery workflow.
        target.view.dispatch(closeHistory(target.state.tr));
        void flush().catch(()=>{});
      },
      closed(){mapWindow=undefined;if(editor===target&&!target.isDestroyed)target.view.focus();},
    });
  }catch(reason){error(reason);}finally{openingMap=false;}
}
$('#insert-mind-map').onclick=()=>{
  if(!editor)return;
  const selected=selectedComponent(editor);
  if(selected?.node.type.name==='localImage'&&isMapImage((editor.view.nodeDOM(selected.position) as HTMLElement|null)?.querySelector('img')?.src??'')){
    void launchMap({position:selected.position,assetId:selected.node.attrs.assetId});
  }else void launchMap();
};
$('#customize-folder').onclick = () => library.open('folders', selectedFolder && selectedFolder !== 'all' ? selectedFolder : undefined);
initializeSemanticControls({current:()=>session?.note.id??null,changed:()=>void connectionsUI.refresh(),error});
let releaseAssets = () => {};
let componentRuntime: ComponentRuntimeHost | null = null;
const documentSchema = getSchema(editorExtensions());
function validateEditorDocument(note: Note) {
  const checkAttributes = (node: import('@tiptap/core').JSONContent) => {
    const type = documentSchema.nodes[node.type ?? ''];
    if (!type) throw new Error(`Unsupported document element: ${node.type}. The existing note is kept open.`);
    for (const name of Object.keys(node.attrs ?? {})) {
      if (!(name in (type.spec.attrs ?? {}))) throw new Error(`Unsupported ${node.type} attribute: ${name}. This file needs a compatible editor.`);
    }
    for (const mark of node.marks ?? []) {
      const markType = documentSchema.marks[mark.type];
      if (!markType) throw new Error(`Unsupported formatting: ${mark.type}.`);
      for (const name of Object.keys(mark.attrs ?? {})) if (!(name in (markType.spec.attrs ?? {}))) throw new Error(`Unsupported ${mark.type} attribute: ${name}.`);
    }
    for (const child of node.content ?? []) checkAttributes(child);
  };
  if (note.content.type !== 'doc') throw new Error('The note has no valid document root. It has not been changed.');
  checkAttributes(note.content);
  documentSchema.nodeFromJSON(note.content).check();
}

if (browserPreview) { $('#preview-badge').hidden = false; $('#workspace-label').textContent = 'Browser preview'; }
function error(reason: unknown, saving = false) {
  saveError ||= saving;
  $('#error-message').textContent = String(reason instanceof Error ? reason.message : reason);
  $('#error-banner').hidden = false;
  $('#retry-save').hidden = !session?.dirty;
  $('#recover-draft').hidden = !session || !saveError;
  $('#download-draft').hidden = !session;
  updateSaveState();
}
function updateSaveState() {
  syncNoteLocation();
  $('#save-state').textContent = saveError ? 'Not saved · draft kept open' : session?.saving ? 'Saving…' : session?.dirty ? 'Unsaved changes' : session ? '✓ Saved on this device' : 'Ready';
  $('#save-state').title=$('#save-state').textContent??'';
  $('#save-state').classList.toggle('save-error', saveError);
  if (session) $('#revision-label').textContent = `Revision ${session.note.revision}`;
  outlineUI?.sync();
  previousSaveUI?.sync();
}
function syncNoteLocation(){const button=$<HTMLButtonElement>('#shell-show-note-folder');if(button)button.disabled=!session||navigating||Boolean(noteLocator?.pending);}
function showNoteInFolder(){return noteLocator?.run();}
async function revealNoteInFolder({id,folderId:folder}:NoteLocation,ownsNote:()=>boolean){
    connectionsUI.close();selectedFolder=folder;clearTimeout(searchTimer);$<HTMLInputElement>('#search').value='';
    shell.setPanel('navigation',true);navigationUI?.choose(folder);renderFolders();
    const ownsLocation=()=>ownsNote()&&selectedFolder===folder&&shell.isOpen('navigation');
    const row=()=>[...$('#note-list').querySelectorAll<HTMLButtonElement>('[data-note]')].find(button=>button.dataset.note===id);
    if(!await renderList())return;
    while(ownsLocation()&&!row()&&listCursor!==null){const cursor=listCursor;if(!await renderList(false)||listCursor===cursor)break;}
    if(!ownsLocation())return;
    const target=row();
    if(target){target.scrollIntoView({block:'nearest'});target.focus({preventScroll:true});}
    else{$('#collection-status').hidden=false;$('#collection-status').textContent='This note is not in the folder listing. Your open draft is unchanged.';$<HTMLInputElement>('#search').focus();}
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void flush().catch(() => {}); }, 650);
}
async function flush() {
  clearTimeout(saveTimer);
  if (!session) return;
  const wroteChanges = session.dirty || session.saving;
  try {
    await session.flush();
    saveError = false;
    updateSaveState();
    const changed = upsertSummary(session.note);
    if (changed || (wroteChanges && $<HTMLInputElement>('#search').value.trim())) await renderList();
  } catch (reason) { error(reason, true); throw reason; }
  // A committed note remains saved if derived-index work or diagnostics fail.
  // Status is cheap metadata, and is fetched only after an actual save.
  if (wroteChanges) { connectionsUI.committed(); await refreshWorkspaceWarnings(); }
}
async function refreshWorkspaceWarnings() {
  try {
    const status = await api.status();
    $('#workspace-path').textContent = status.path;
    const key = status.warnings.join('\n');
    if (key && key !== workspaceWarningKey) error(key);
    workspaceWarningKey = key;
  } catch (reason) {
    error(`Your note was saved, but workspace diagnostics could not be refreshed: ${String(reason instanceof Error ? reason.message : reason)}`);
  }
}
function watchIndex() {
  clearTimeout(indexPollTimer);
  indexPollTimer = setTimeout(async () => {
    try {
      const status=await api.status();
      await renderList();
      if (!session && !navigating && loadedList.length) await openNote(loadedList[0].id);
      if (status.indexing) {
        $('#list-description').textContent='Indexing saved notes…';
        watchIndex();
      } else {
        $('#rebuild-index').textContent='Rebuild search index';
        connectionsUI.changed();
      }
    } catch (reason) { error(reason); }
  },1000);
}
function edit(update: (note: Note) => void) {
  if (!session || navigating) return;
  noteLocationTicket++;
  session.edit(update);
  scheduleSave();
}
function upsertSummary(note: NoteSummary) {
  const { id, title, folderId, tags, revision, createdAt, updatedAt } = note;
  const summary = { id, title, folderId, tags: [...tags], revision, createdAt, updatedAt };
  const index = notes.findIndex(n => n.id === id);
  const previous = notes[index];
  const changed = !previous || previous.title !== title || previous.folderId !== folderId || previous.tags.join('\0') !== tags.join('\0');
  if (index < 0) notes.push(summary); else notes[index] = summary;
  noteHistory.update(summary);
  return changed;
}
function folderPath(id: string | null): string {
  const names: string[] = [];
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id); const folder = folders.find(f => f.id === id); if (!folder) break;
    names.unshift(folder.name); id = folder.parentId;
  }
  return names.join(' / ') || 'Unfiled';
}
function folderOptions() { return `<option value="">Unfiled</option>${folders.map(f => `<option value="${escape(f.id)}">${escape(folderPath(f.id))}</option>`).join('')}`; }
function renderFolders() {
  navigationUI?.setFolders(folders, selectedFolder);
  $('#note-folder').innerHTML = folderOptions();
  if (session) $<HTMLSelectElement>('#note-folder').value = session.note.folderId ?? '';
}
async function renderList(reset = true) {
  if (connectionsUI.isDragging()) {
    deferredListReset ||= reset;
    clearTimeout(listRefreshTimer);
    listRefreshTimer = setTimeout(() => { const pendingReset=deferredListReset; deferredListReset=false; void renderList(pendingReset); },100);
    return;
  }
  const generation = ++searchGeneration;
  const query = $<HTMLInputElement>('#search').value.trim();
  navigationUI?.loading();
  let page;
  try {
    page = await api.pageNotes(query, selectedFolder === 'all' ? (query?'':undefined) : selectedFolder ?? '', reset ? 0 : listCursor ?? 0, 80);
    const countPage = !query && selectedFolder === 'all' ? page : await api.pageNotes('',undefined,0,1);
    if(generation===searchGeneration) {workspaceTotal=countPage.total;$('#total-count').textContent=String(workspaceTotal);}
  }
  catch (reason) { if (generation === searchGeneration) { navigationUI?.failed(); error(reason); } return; }
  if (generation !== searchGeneration) return;
  if (connectionsUI.isDragging()) { void renderList(reset); return; }
  loadedList = reset ? page.items : [...loadedList, ...page.items];
  listCursor = page.nextCursor;
  for (const note of page.items) upsertSummary(note);
  $('#list-count').textContent = String(page.total);
  $('#collection-title').textContent = selectedFolder === 'all' ? (query?'Workspace root':'All notes') : selectedFolder === null ? 'Unfiled' : folders.find(f => f.id === selectedFolder)?.name ?? 'Folder';
  $('#list-description').textContent = query ? 'Matching notes' : 'Recently written';
  $('#note-list').innerHTML = loadedList.map(n => `<div class="note-card-shell" data-note-target="${escape(n.id)}">${noteTile(n,undefined,session?.note.id===n.id,true)}${connectionHandle(n.id,n.title)}</div>`).join('') || `<div class="list-empty"><p>${query ? 'No matching notes.' : 'No notes.'}</p></div>`;
  void dashboard?.decorateExplorer(loadedList);
  if (listCursor !== null) $('#note-list').insertAdjacentHTML('beforeend', `<button class="show-more" id="show-more">Show more notes</button>`);
  navigationUI?.setNotes(loadedList, page.total, session?.note.id ?? null, page.nextCursor);
  return true;
}
function refreshMetadata() {
  if (!session) return;
  const note = session.note;
  noteHistory.update(note); historyUI?.sync();
  noteTitleUI.set(note.title);
  $<HTMLInputElement>('#note-tags').value = note.tags.join(', ');
  $<HTMLSelectElement>('#note-folder').value = note.folderId ?? '';
  $<HTMLSelectElement>('#schema').value = note.presentation.schemaId;
  $('.document').dataset.schema = note.presentation.schemaId;
  $('.document').dataset.noteTarget = note.id;
  $('#breadcrumb').textContent = `${folderPath(note.folderId)}  /  ${note.title || 'Untitled'}`;
  $('#breadcrumb').dataset.noteTarget = note.id;
  $('#note-date').textContent = new Date(note.createdAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();
}
function wordCount() {
  const text = editor?.getText().trim() ?? '';
  const count = text ? text.split(/\s+/u).length : 0;
  $('#word-count').textContent = `${count.toLocaleString()} ${count === 1 ? 'word' : 'words'}`;
}
function showNote(note: Note) {
  note.document = note.document ?? documentFromEditor(note.content, note.id);
  note.content = documentToEditor(note.document);
  validateEditorDocument(note);
  readingResize.cancel();writingPosition.cancel();
  editor?.destroy();
  componentRuntime?.destroy(); componentRuntime = new ComponentRuntimeHost();
  releaseAssets();
  const assetURLs = new Map<string, Promise<string>>();
  let disposed = false;
  releaseAssets = () => { disposed = true; for (const url of assetURLs.values()) void url.then(value => api.releaseAssetUrl(value), () => {}); assetURLs.clear(); };
  const resolveAsset = (assetId: string) => {
    let url = assetURLs.get(assetId);
    if (!url) { url = api.assetUrl(note.id, assetId).then(value => { if (disposed) api.releaseAssetUrl(value); return value; }); assetURLs.set(assetId, url); }
    return url;
  };
  session = new NoteSession(note, api.save, updateSaveState, n => {
    if (editor) { n.document = documentFromEditor(editor.getJSON(), n.id, n.document); n.content = documentToEditor(n.document); n.formatVersion = 2; }
  });
  saveError = false;
  $('#empty-state').hidden = true;
  $('#note-pane').hidden = false;
  $('#linked-test-open')?.remove();
  if (!browserPreview && note.tags.includes('practice-test')) {
    const launch = document.createElement('button');
    launch.id = 'linked-test-open';
    launch.type = 'button';
    launch.textContent = 'Open interactive test and attempts';
    launch.onclick = () => void import('./linked-tests').then(m => m.showLinkedTests(note.id)).catch(error);
    $('#editor').before(launch);
  }
  refreshMetadata();
  editor = new Editor({
    element: $('#editor'), content: note.content,
    extensions: createEditorExtensions(() => session?.note.presentation.schemaId ?? 'default', { resolveAsset, editMap:(position,assetId)=>void launchMap({position,assetId}), runtime:componentRuntime,noteId:note.id,importAsset:api.importAsset,copyAsset:api.copyAsset,error }, vimControls.deepenOnEnter), editable: !navigating,
    editorProps: { attributes: { 'aria-label': 'Note content', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true' } },
    onSelectionUpdate: ({ editor: current }) => { editingUI.sync(current); componentUI.sync(); },
    onTransaction: ({ editor: current, transaction }) => { vimControls.refresh(current); if(transaction.docChanged){readingLayoutVersion++;readingResize.changed();} editingUI.sync(current, transaction.docChanged); componentUI.sync(); schemaUI.sync(); },
    onUpdate: () => { edit(() => {}); clearTimeout(countTimer); countTimer = setTimeout(wordCount, 500); },
  });
  vimControls.attach(editor);
  dashboard?.visit(note.id);
  wordCount(); updateSaveState(); editingUI.sync(); editingUI.reset(); componentUI.sync(); schemaUI.sync(); connectionsUI.changed();
  // Keep the explorer's current page and its DOM scroll anchor when reading through
  // a folder. Refresh the listing only when this visit changes its contents.
  const listed=loadedList.find(n=>n.id===note.id);
  if(listed&&listed.revision===note.revision){
    const list=$('#note-list');
    for(const card of list.querySelectorAll<HTMLElement>('[data-note]')){
      const current=card.dataset.note===note.id;
      card.classList.toggle('active',current);
      if(current)card.setAttribute('aria-current','page');else card.removeAttribute('aria-current');
    }
    navigationUI?.setActive(note.id);
    void dashboard?.decorateExplorer(loadedList);
  }else void renderList();
}
function captureCurrentVisit() {
  if (session && editor) noteHistory.capture(session.note.id, captureNoteView(editor, $('.document-scroll'), session.note.revisionToken));
}
function resetReadingPosition() {
  const currentEditor = editor, ticket = ++readingPositionEpoch;
  readingResize.changed();
  $('.document-scroll').scrollTo(0, 0);
  requestAnimationFrame(() => { if (editor === currentEditor && ticket === readingPositionEpoch) $('.document-scroll').scrollTo(0, 0); });
}
function focusDestinationBlock(id: string) {
  // An explicit destination wins over an earlier deferred note-start/history scroll.
  readingPositionEpoch++;
  readingResize.changed();
  return editor ? focusBlock(editor, id) : false;
}
async function navigate(action: () => Promise<Note>, target?: HistoryTarget) {
  if (navigating || (target && !noteHistory.valid(target))) return false;
  writingPosition.cancel();
  readingResize.cancel();
  navigating = true;
  noteLocationTicket++;syncNoteLocation();
  historyUI?.sync();
  outlineUI?.sync();
  previousSaveUI?.sync();
  $('#note-pane').inert = true;
  editor?.setEditable(false, false);
  try {
    await flush(); captureCurrentVisit();
    // A repeated visit to the open note restores its view without discarding editor Undo.
    const note = target && session && target.id === session.note.id ? session.note : await action();
    if (!target && note === session?.note) { navigationUI?.noteOpened(); return true; }
    if (note !== session?.note) { upsertSummary(note); showNote(note); }
    if (!target || !noteHistory.commit(target, note)) noteHistory.record(note);
    if (target && editor) {
      const scroll = $('.document-scroll');
      $('#note-pane').inert = false;
      readingPositionEpoch++;
      restoreNoteView(editor, scroll, note.revisionToken, target.view);
      writingPosition.capture();
    } else resetReadingPosition();
    navigationUI?.noteOpened();
    writingPosition.restore();
    return true;
  }
  catch (reason) { error(reason); return false; }
  finally { navigating = false;syncNoteLocation(); $('#note-pane').inert = false; editor?.setEditable(true, false); editingUI.sync(); componentUI.sync(); historyUI?.sync(); outlineUI?.sync(); previousSaveUI?.sync(); readingResize.refresh(); }
}
async function openNote(id: string) { if (session?.note.id === id) { navigationUI?.noteOpened(); return; } await navigate(() => api.load(id)); }
async function newNote() { await createNoteWithFocus(()=>navigate(() => api.createNote('Untitled', selectedFolder === 'all' ? null : selectedFolder)),$<HTMLTextAreaElement>('#note-title'),()=>editor?.view.focus()); }
async function dailyNote() {
  const now = new Date(), date = localCalendarDate(now)!;
  const title = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  await navigate(async () => {
    const note = await api.openDailyNote(date, title);
    if (note.folderId && !folders.some(f => f.id === note.folderId)) {
      folders = await api.folders();
      renderFolders();
    }
    if (session?.note.id === note.id && session.note.revisionToken === note.revisionToken) return session.note;
    return note;
  });
}
async function linkResults() {
  const context=linkSelection, dialog=$<HTMLDialogElement>('#link-dialog');
  if(!context || !dialog.open || session?.note.id!==context.noteId || editor!==context.editor) return;
  const generation = ++inlineSearchGeneration;
  inlineLinkNotes.clear(); $('#link-results').textContent='Searching saved notes…'; $('#link-results').setAttribute('aria-busy','true');
  try {
    const page = await api.picker(context.noteId, $<HTMLInputElement>('#link-search').value, 0, 40);
    if (generation !== inlineSearchGeneration || !dialog.open || linkSelection!==context) return;
    if(session?.note.id!==context.noteId || editor!==context.editor || !editor?.isEditable){closeInlineLink();error('The note changed or is no longer editable. Reopen the note-link picker and choose the text again.');return;}
    inlineLinkNotes = new Map(page.items.map(entry=>[entry.note.id,entry.note]));
    $('#link-results').innerHTML = page.items.map(({note:n}) => `<button data-link="${escape(n.id)}" data-note-target="${escape(n.id)}"><span>${escape(n.title || 'Untitled')}</span><small>${escape(folderPath(n.folderId))}</small></button>`).join('') || '<p class="dialog-description">No other notes found. Try another title, folder, or tag.</p>';
  } catch(reason) { if(generation===inlineSearchGeneration && dialog.open){$('#link-results').textContent='Notes could not be searched. Change the search or reopen this picker to try again.';error(reason);} }
  finally {if(generation===inlineSearchGeneration)$('#link-results').removeAttribute('aria-busy');}
}

// ProseMirror's handleClick can run from its mouseup processing, before the
// browser dispatches the actual anchor click. Cancel that DOM click itself so
// WebView2 never attempts to launch a noted:// URL in an external application.
// Leave mousedown untouched: caret positioning and drag selection remain native.
function interceptEditorLink(event: MouseEvent) {
  const anchor = (event.target instanceof Element ? event.target : null)?.closest('a');
  if (!anchor || !$('#editor').contains(anchor)) return;
  event.preventDefault();
  // The image node handles enlargement. Ctrl/Cmd-click follows its link.
  if (anchor.closest('.local-image') && !event.ctrlKey && !event.metaKey) return;
  event.stopPropagation();
  if (event.type !== 'click' || event.button !== 0 || event.shiftKey || navigating) return;
  if (window.getSelection()?.isCollapsed === false) return;
  const target = noteLinkTarget(anchor.getAttribute('href'));
  if (!target) { error('This link is not a supported note or web address.'); return; }
  if (target.kind === 'attachment') {
    void openImportedAttachment(target, api).catch(error);
    return;
  }
  if(target.kind==='note'&&target.blockId?.startsWith('reading-')){void flush().then(()=>readingUI.open(target.destination,target.blockId!.slice(8))).catch(error);return;}
  if (target.kind === 'note') void openNote(target.destination).then(()=>{if(target.blockId&&session?.note.id===target.destination&&editor&&!focusDestinationBlock(target.blockId))error('The linked block is missing. The note remains open.');});
  else if (browserPreview) window.open(target.destination, '_blank', 'noopener,noreferrer');
  else void openUrl(target.destination).catch(error);
}
$('#editor').addEventListener('click', interceptEditorLink, { capture: true });
$('#editor').addEventListener('auxclick', interceptEditorLink, { capture: true });

$('#copy-block-link').onmousedown=e=>e.preventDefault();
$('#copy-block-link').onclick=()=>{const id=editor&&currentBlockId(editor),note=session?.note;if(!id||!note||!noteLinkTarget(`noted://note/${note.id}#block=${id}`)){error('Place the caret in a saved block to copy its link.');return;}void flush().then(()=>navigator.clipboard.writeText(`noted://note/${note.id}#block=${id}`)).then(()=>{$('#hotbar-status').textContent='Block link copied.';}).catch(error);};
$('#new-note').onclick = () => { void newNote(); };
$('#empty-search').onclick = () => dashboard?.show();
$('#empty-folder').onclick = () => shell.setPanel('navigation',true);
$('#empty-new').onclick = () => { void newNote(); };
$('#daily-note').onclick = () => { void dailyNote().catch(error); };
$('#all-notes').onclick = () => { noteLocationTicket++;selectedFolder = 'all'; $<HTMLInputElement>('#search').value=''; navigationUI?.choose('all'); void renderList(); };
$('#note-list').onclick = event => { if ((event.target as HTMLElement).closest('#show-more')) { void renderList(false); return; } const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-note]'); if (button) void openNote(button.dataset.note!).then(() => { if (session?.note.id === button.dataset.note) navigationUI?.noteOpened(); }); };
$('#search').oninput = () => { noteLocationTicket++;navigationUI?.filterFolders();clearTimeout(searchTimer); searchGeneration++; searchTimer = setTimeout(() => { void renderList(); }, 180); };
$('#note-title').oninput = () => { const title = $<HTMLTextAreaElement>('#note-title').value; edit(n => { n.title = title; }); if(session){noteHistory.update(session.note);historyUI?.sync();} $('#breadcrumb').textContent = `${folderPath(session!.note.folderId)}  /  ${title || 'Untitled'}`; };
$('#note-tags').oninput = () => { const tags = [...new Set($<HTMLInputElement>('#note-tags').value.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean))]; edit(n => { n.tags = tags; }); };
$('#note-folder').onchange = () => { edit(n => { n.folderId = $<HTMLSelectElement>('#note-folder').value || null; }); if(session){noteHistory.update(session.note);historyUI?.sync();} $('#breadcrumb').textContent = `${folderPath(session!.note.folderId)}  /  ${session!.note.title || 'Untitled'}`; };
$('#schema').onchange = () => { const schemaId = $<HTMLSelectElement>('#schema').value as SchemaId; edit(n => { n.presentation.schemaId = schemaId; }); $('.document').dataset.schema = schemaId; editingUI.sync(); };
$('#add-folder').onclick = () => { $('#folder-parent').innerHTML = `<option value="">Workspace root</option>${folders.map(f => `<option value="${escape(f.id)}">${escape(folderPath(f.id))}</option>`).join('')}`; $<HTMLSelectElement>('#folder-parent').value = selectedFolder === 'all' ? '' : selectedFolder ?? ''; $<HTMLInputElement>('#folder-name').value = ''; $<HTMLDialogElement>('#folder-dialog').showModal(); };
$('#folder-form').onsubmit = async event => {
  event.preventDefault();
  const button = $<HTMLButtonElement>('#folder-form button[type="submit"]'); button.disabled = true;
  try { folders.push(await api.createFolder($<HTMLInputElement>('#folder-name').value.trim(), $<HTMLSelectElement>('#folder-parent').value || null)); renderFolders(); $<HTMLDialogElement>('#folder-dialog').close(); }
  catch (reason) { error(reason); }
  finally { button.disabled = false; }
};
function clearInlineLink() {linkSelection=null;++inlineSearchGeneration;inlineLinkNotes.clear();$('#link-results').replaceChildren();$('#link-results').removeAttribute('aria-busy');}
function closeInlineLink() {clearInlineLink();$<HTMLDialogElement>('#link-dialog').close();}
$('#link-dialog').addEventListener('close',()=>{if(!$<HTMLDialogElement>('#link-dialog').open)clearInlineLink();});
$('#link-dialog').addEventListener('cancel',()=>clearInlineLink());
$('#link-dialog').addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopPropagation();closeInlineLink();}});
$('#insert-link').onclick = () => {
  if(!editor || editor.isDestroyed || !editor.isEditable || !session || navigating || document.querySelector('dialog[open]'))return;
  if(!editor.can().setMark('link')){error('Choose ordinary text to add a link.');return;}
  clearInlineLink();
  linkSelection={from:editor.state.selection.from,to:editor.state.selection.to,editor,doc:editor.state.doc,noteId:session.note.id};
  $<HTMLInputElement>('#link-search').value='';$<HTMLDialogElement>('#link-dialog').showModal();$('#link-search').focus();void linkResults();
};
$('#link-search').oninput = linkResults;
$('#link-results').onclick = event => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-link]');
  const note = inlineLinkNotes.get(target?.dataset.link ?? '');
  const context=linkSelection;
  if(!note || !context)return;
  if(!editor || editor.isDestroyed || editor!==context.editor || session?.note.id!==context.noteId || !editor.isEditable || !editor.state.doc.eq(context.doc)){
    closeInlineLink();error('The note changed or is no longer editable. Reopen the note-link picker and choose the text again.');return;
  }
  const href = `noted://note/${note.id}`;
  const range={from:context.from,to:context.to};
  editor.view.dispatch(closeHistory(editor.state.tr));
  if (range.from === range.to) editor.chain().focus().insertContentAt(range, { type: 'text', text: note.title || 'Untitled', marks: [{ type: 'link', attrs: { href } }] }).run();
  else editor.chain().focus().setTextSelection(range).setLink({ href }).run();
  editor.view.dispatch(closeHistory(editor.state.tr));closeInlineLink();
};
document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(button => { button.onclick = () => {if(button.dataset.close==='link-dialog')closeInlineLink();else $<HTMLDialogElement>(`#${button.dataset.close}`).close();}; });
$('#dismiss-error').onclick = () => { $('#error-banner').hidden = true; };
$('#retry-save').onclick = () => { void flush().then(() => { $('#error-banner').hidden = true; }).catch(() => {}); };
$('#download-draft').onclick = () => {
  if (!session) return;
  if (editor) {session.note.document=documentFromEditor(editor.getJSON(),session.note.id,session.note.document);session.note.content=documentToEditor(session.note.document);session.note.formatVersion=2;}
  const url = URL.createObjectURL(new Blob([JSON.stringify(session.note, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${session.note.id}.draft.json`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#workspace-info').onclick = () => { $<HTMLDialogElement>('#workspace-dialog').showModal(); };
const exportConnectionsButton=document.createElement('button');
exportConnectionsButton.type='button';exportConnectionsButton.id='export-connections';exportConnectionsButton.textContent='Export connections';
$('#workspace-dialog .dialog-actions').prepend(exportConnectionsButton);
exportConnectionsButton.onclick=async()=>{
  exportConnectionsButton.disabled=true;
  try {
    const snapshot=await api.exportRelations();
    const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='noted-connections.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  } catch(reason) {error(reason);} finally {exportConnectionsButton.disabled=false;}
};
$('#rebuild-index').onclick = async () => {
  const button = $<HTMLButtonElement>('#rebuild-index'); button.disabled = true; button.textContent = 'Rebuilding…';
  try { const status = await api.rebuild(); $('#workspace-path').textContent = status.path; const page=await api.pageNotes('',undefined,0,80); notes=page.items;workspaceTotal=page.total;$('#total-count').textContent=String(workspaceTotal); renderFolders(); await renderList(); button.textContent = status.indexing ? 'Indexing in background…' : 'Index rebuilt'; if(status.indexing)watchIndex(); }
  catch (reason) { error(reason); button.textContent = 'Retry rebuild'; }
  finally { button.disabled = false; }
};
document.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's') { event.preventDefault(); if (!event.repeat) void flush().catch(() => {}); }
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'n') { event.preventDefault(); if (!event.repeat && !document.querySelector('dialog[open]')) void newNote(); }
  if (event.key === '/' && !(event.target as HTMLElement).closest('input,textarea,[contenteditable],dialog')) { event.preventDefault(); shell.setPanel('navigation',true); navigationUI?.showNotes(); $('#search').focus(); }
});
window.addEventListener('beforeunload', event => { if (session?.dirty || session?.saving || mapWindow?.dirty()) { event.preventDefault(); event.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) void flush().catch(() => {}); });

async function start() {
  try {
    const [schemas,components] = await Promise.all([api.listDocumentDefinitions<DocumentSchema>('schema').catch(reason=>{error(reason);return [];}),api.listDocumentDefinitions<ComponentDefinition>('component').catch(reason=>{error(reason);return [] ;})]);
    schemaRegistry.import(schemas);
    for(const definition of components)try{installComponentDefinition(definition);}catch(reason){error(reason);}
    // Shipped definitions are inert data. Their exact code remains disabled until enabled by the user.
    for(const definition of builtinComponentDefinitions)try{await api.saveDocumentDefinition('component',definition);}catch(reason){error(reason);}
    const result = await Promise.all([api.pageNotes('',undefined,0,80), api.folders(), api.status()]);
    notes = result[0].items; workspaceTotal=result[0].total; folders = result[1];
    dashboard?.storage(result[2].path);
    $('#workspace-path').textContent = result[2].path;
    $('#total-count').textContent = String(workspaceTotal);
    renderFolders(); await renderList();
    if (result[2].indexing) watchIndex();
    workspaceWarningKey = result[2].warnings.join('\n');
    if (workspaceWarningKey) error(workspaceWarningKey);
    if (notes.length) await openNote([...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0].id);
    if (!browserPreview) {
      const study = await import('./linked-tests');
      void study.installStudyBridge(result[2].path, async () => {
        if (navigating) throw Error('Finish opening the current note before saving.');
        await flush();
      }, async id => {
        const canReload = () => !!id && session?.note.id === id && !session.dirty && !session.saving && !navigating;
        if (id && canReload()) {
          const fresh = await api.load(id);
          if (canReload()) showNote(fresh);
        }
        await refreshLibrary();
      }, error).catch(error);
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const window = getCurrentWindow();
      await window.onCloseRequested(async event => {
        event.preventDefault();
        if(mapWindow){mapWindow.requestClose();return;}
        if (navigating) { error('Please wait for the note to finish opening before closing.'); return; }
        navigating = true; $('#note-pane').inert = true; editor?.setEditable(false, false);
        try { await flush(); await study.waitForStudy(); await window.destroy(); }
        catch (reason) { navigating = false; $('#note-pane').inert = false; editor?.setEditable(true, false); editingUI.sync(); componentUI.sync(); error(reason); }
      });
    }
  } catch (reason) { error(reason); }
}
void start();
installMetrics();
