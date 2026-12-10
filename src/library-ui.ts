import {agentAccessMarkup,initializeAgentAccess} from './agent-access';
import {initializeFolderPrivacy} from './folder-privacy';
import {initializeComponentSuggestions} from './component-suggestions-ui';
import {initializeAIFormatting} from './ai-formatting-ui';
import {initializeReview} from './review-ui';
import './review-ui.css';
import {folderAppearance,folderIcons,validFolderIcon} from './folder-appearance';
import type {ProposalReview} from './document-tools-ui';
import type {Editor} from '@tiptap/core';import type {Folder,Note} from './model';import {api,browserPreview} from './api';import {documentFromEditor,documentToEditor,type DocumentOperation} from './document-model';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function initializeLibrary(host:HTMLElement,o:{activityHost?:HTMLElement;schema?:()=>import('./document-schema').DocumentSchema|undefined;note:()=>Note|null;editor:()=>Editor|null;folders:()=>Folder[];flush:()=>Promise<void>;open:(id:string)=>Promise<void>;adopt:(note:Note)=>void;closed:()=>void;restored?:(note:Note)=>void;refresh:()=>Promise<void>;error:(e:unknown)=>void;proposal:(ops:DocumentOperation[],settings:ProposalReview)=>Promise<void>}){
 host.innerHTML=`<dialog class="document-tool-dialog" data-library="trash" aria-label="Trash"><div class="tool-heading"><h2>Trash</h2><button data-library-close>Close</button></div><p>Notes stay here until restored. Assets and connections are retained. This version does not permanently delete notes.</p><div data-trash-list></div></dialog>
 <dialog class="document-tool-dialog" data-library="folders" aria-label="Manage folders"><div class="tool-heading"><h2>Manage folders</h2><button data-library-close>Close</button></div><label>Folder<select data-folder-picker></select></label><label>Name<input data-folder-edit-name maxlength="100"></label><label>Icon on this device<select data-folder-edit-icon>${folderIcons.map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label><label>Inside<select data-folder-edit-parent></select></label><button data-folder-save>Save folder</button><p>Folder IDs, note locations and links survive a rename or move. Icons stay on this device. A move does not share notes in subfolders with an agent.</p></dialog>
 <dialog class="document-tool-dialog" data-library="conflict" aria-label="Recover unsaved draft"><div class="tool-heading"><h2>Recover unsaved draft</h2><button data-library-close>Close</button></div><p>Keep both saves your open draft as a separate note, including its local images. The version on disk keeps its original ID and incoming links.</p><div class="conflict-columns"><section><h3>Open draft</h3><pre data-conflict-draft></pre></section><section><h3>Saved on disk</h3><pre data-conflict-disk></pre></section></div><button data-keep-both>Keep both and open recovered draft</button><p role="status" data-conflict-status></p></dialog>
 <div data-review-host></div>
 ${agentAccessMarkup}
`;
 const componentHost=document.createElement('div');host.append(componentHost);const componentSuggestions=initializeComponentSuggestions(componentHost,{editor:o.editor,note:o.note,flush:o.flush,persist:async definition=>{await api.saveDocumentDefinition('component',definition);},error:o.error});
 const aiHost=document.createElement('div');host.append(aiHost);const ai=initializeAIFormatting(aiHost,{api,native:!browserPreview,activityHost:o.activityHost,openNote:o.open,schema:o.schema,note:o.note,editor:o.editor,flush:o.flush,error:o.error,componentProposal:componentSuggestions.open,proposal:o.proposal});
 const $=<T extends HTMLElement>(s:string)=>host.querySelector<T>(s)!;
 const dialog=(id:string)=>$<HTMLDialogElement>(`[data-library="${id}"]`);
 let busy=false;
 const run=(f:()=>void|Promise<void>)=>{
  if(busy)return;
  busy=true;
  void Promise.resolve().then(f).catch(e=>{
   for(const d of host.querySelectorAll<HTMLDialogElement>('dialog[open]')){
    let status=d.querySelector<HTMLElement>('[data-agent-status],[data-conflict-status],[data-library-error]');
    if(!status){
     status=document.createElement('p');
     status.dataset.libraryError='';
     status.setAttribute('role','alert');
     d.append(status);
    }
    status.textContent=e instanceof Error?e.message:String(e);
   }
   o.error(e);
  }).finally(()=>{busy=false;});
 };
 for(const b of host.querySelectorAll<HTMLButtonElement>('[data-library-close]'))b.onclick=()=>b.closest('dialog')!.close();
 const location=(id:string)=>{const names:string[]=[],seen=new Set<string>();let next:string|null=id;while(next&&!seen.has(next)){seen.add(next);const f=o.folders().find(f=>f.id===next);if(!f)break;names.unshift(f.name);next=f.parentId;}return names.join(' / ');};
 const readable=(note:Note)=>{const walk=(value:import('@tiptap/core').JSONContent):string=>(value.text??'')+(value.content??[]).map(walk).join(value.type==='doc'?'\n':'');let text:string;if(note.document){const d=note.document;text=d.readingOrder.map(id=>{const obj=d.objects[id];return obj.kind==='richText'?walk(obj.content):obj.kind==='image'?'[Image: '+obj.alt+']':obj.fallback;}).join('\n\n');}else{text=walk(note.content);}return note.title+'\n\n'+text.slice(0,12000)+(text.length>12000?'\n[Preview shortened; the full note will be preserved.]':'');};
 const folderOptions=(root:string)=>`<option value="">${root}</option>`+o.folders().map(f=>`<option value="${esc(f.id)}">${esc(location(f.id))}</option>`).join('');
 async function trash(){const notes=await api.trash();$('[data-trash-list]').innerHTML=notes.map(n=>`<article class="library-card"><strong>${esc(n.title||'Untitled')}</strong><button data-restore="${esc(n.id)}">Restore</button></article>`).join('')||'<p>Trash is empty.</p>';}
 $('[data-trash-list]').onclick=e=>run(async()=>{const b=(e.target as HTMLElement).closest<HTMLElement>('[data-restore]');if(b){const restored=await api.restoreNote(b.dataset.restore!);o.restored?.(restored);await o.refresh();await trash();}});
 let folderSnapshot:Folder|undefined;
 function chooseFolder(){const f=o.folders().find(f=>f.id===$<HTMLSelectElement>('[data-folder-picker]').value);if(!f)return;folderSnapshot=structuredClone(f);$<HTMLInputElement>('[data-folder-edit-name]').value=f.name;$<HTMLSelectElement>('[data-folder-edit-icon]').value=folderAppearance.get(f.id);$('[data-folder-edit-parent]').innerHTML=folderOptions('Workspace root');$<HTMLSelectElement>('[data-folder-edit-parent]').value=f.parentId??'';}
 $('[data-folder-picker]').onchange=chooseFolder;$('[data-folder-save]').onclick=()=>run(async()=>{const f=folderSnapshot;if(!f)return;const icon=$<HTMLSelectElement>('[data-folder-edit-icon]').value;if(!validFolderIcon(icon))throw new Error('Choose a folder icon.');await api.updateFolder({...f,name:$<HTMLInputElement>('[data-folder-edit-name]').value.trim(),parentId:$<HTMLSelectElement>('[data-folder-edit-parent]').value||null},f);const persisted=folderAppearance.set(f.id,icon);await o.refresh();dialog('folders').close();if(!persisted)o.error('Folder saved. Icon storage is unavailable; its icon will last for this session.');});
 let recoverySnapshot:Note|null=null;
 function snapshot(){const n=o.note(),e=o.editor();if(!n||!e)throw new Error('Open a note first.');const draft=structuredClone(n);draft.document=documentFromEditor(e.getJSON(),draft.id,draft.document);draft.content=documentToEditor(draft.document);draft.formatVersion=2;return draft;}
 $('[data-keep-both]').onclick=()=>run(async()=>{const fresh=snapshot();if(!recoverySnapshot||JSON.stringify(fresh)!==JSON.stringify(recoverySnapshot)){recoverySnapshot=fresh;$('[data-conflict-draft]').textContent=readable(fresh);throw new Error('Draft changed. Review the latest draft and click Keep both again.');}const saved=await api.recoverDraft(fresh);o.adopt(saved);recoverySnapshot=null;dialog('conflict').close();await o.refresh();});
 const reviewUI=initializeReview($('[data-review-host]'),{api,folders:o.folders,open:async id=>{await o.open(id);return o.note()?.id===id;},focusEditor:()=>o.editor()?.view.focus()});

 const privacy=initializeFolderPrivacy(host,api,location,o.flush);
 const agent=initializeAgentAccess(dialog('agent'),api,o.folders,location,run,privacy.open);
 if(!browserPreview){
  const picker=$<HTMLSelectElement>('[data-folder-picker]');
  const privacyButton=document.createElement('button');
  privacyButton.type='button';
  privacyButton.textContent='Privacy';
  privacyButton.dataset.folderPrivacy='';
  privacyButton.onclick=()=>void privacy.open(picker.value);
  picker.closest('label')!.after(privacyButton);
 }
 return {open:(name:string,folderId?:string)=>run(async()=>{
  if(name==='agent'){
   if(browserPreview)throw new Error('The agent bridge requires the desktop app.');
   await agent.open();
   return;
  }
  if(name==='ai'||name==='ai-schema'){await ai.open(name==='ai-schema');return;}
  if(name==='review'){reviewUI.show();return;}
  if(name==='trash')await trash();
  if(name==='folders'){
   if(!o.folders().length)throw new Error('Create a folder first.');
   $('[data-folder-picker]').innerHTML=folderOptions('Choose folder').replace('<option value="">Choose folder</option>','');
   if(folderId&&o.folders().some(f=>f.id===folderId))$<HTMLSelectElement>('[data-folder-picker]').value=folderId;
   chooseFolder();
  }
  if(name==='conflict'){
   recoverySnapshot=snapshot();
   $('[data-conflict-draft]').textContent=readable(recoverySnapshot);
   try{const saved=await api.load(recoverySnapshot.id);$('[data-conflict-disk]').textContent=readable(saved);}
   catch(e){$('[data-conflict-disk]').textContent=String(e);}
  }
  dialog(name).showModal();
 }),trashCurrent:()=>run(async()=>{dialog('trash').showModal();$('[data-trash-list]').textContent='Saving and moving note to Trash…';await o.flush();const n=o.note();if(!n)return;await api.trashNote(n);o.closed();await o.refresh();await trash();})};
}
