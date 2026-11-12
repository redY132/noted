import type { Editor, JSONContent } from '@tiptap/core';
import type { Note } from './model.ts';
import { NOTE_PRESETS, presetProjection } from './presets.ts';
import { documentFromEditor } from './document-model.ts';
import { applyEditorProjection } from './document-editor.ts';
import { validateRenderedDocument } from './render-validation.ts';

type Options={editor:()=>Editor|null;note:()=>Note|null;flush:()=>Promise<void>;error:(e:unknown)=>void;assetUrl:(noteId:string,id:string)=>Promise<string>;releaseAssetUrl:(url:string)=>void;validate?:typeof validateRenderedDocument};
export function initializePresets(host:HTMLElement,o:Options){
 host.innerHTML=`<dialog class="document-tool-dialog authoring-dialog presets-dialog" aria-labelledby="preset-title" inert><form>
 <header class="tool-heading"><h2 id="preset-title">Note presets</h2><button type="button" data-close-preset>Close</button></header>
 <div class="authoring-dialog-body" role="region" aria-label="Preset choices and preview" tabindex="0">
 <p>Choose a style and layout for your existing words. Preview checks light and dark themes at different widths. Apply is one step in Undo.</p>
 <fieldset><legend>Choose a preset</legend><div class="preset-gallery">${NOTE_PRESETS.map(p=>`<label class="preset-card"><input type="radio" name="note-preset" value="${p.id}" ${p.id==='lecture'?'checked':''}><strong>${p.name}</strong><span>${p.description}</span></label>`).join('')}</div></fieldset>
 <div class="rendered-proposal-preview" data-preset-render role="region" aria-label="Checked preset preview" tabindex="0"></div></div>
 <p role="status" aria-live="polite" tabindex="0" data-preset-status></p><footer><button type="button" data-preset-preview>Preview</button><button type="submit" data-preset-apply disabled>Apply preview</button></footer></form></dialog>`;
 const $=<T extends HTMLElement>(s:string)=>host.querySelector<T>(s)!;
 const dialog=$<HTMLDialogElement>('dialog'),previewButton=$<HTMLButtonElement>('[data-preset-preview]'),applyButton=$<HTMLButtonElement>('[data-preset-apply]'),renderHost=$('[data-preset-render]');
 let epoch=0,busy=false,rendered:Awaited<ReturnType<typeof validateRenderedDocument>>|null=null;
 let preview:{editor:Editor;doc:Editor['state']['doc'];content:JSONContent;noteId:string;width:number;theme:string}|null=null;
 const status=(message:string)=>{$('[data-preset-status]').textContent=message;};
 function pending(value:boolean){busy=value;previewButton.disabled=value;renderHost.setAttribute('aria-busy',String(value));}
 function clear(message=''){
  epoch++;rendered?.dispose();rendered=null;preview=null;renderHost.replaceChildren();applyButton.disabled=true;pending(false);status(message);
 }
 const active=(ticket:number)=>ticket===epoch&&dialog.open;
 function fail(error:unknown){status(error instanceof Error?error.message:String(error));o.error(error);}
 $('[data-close-preset]').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{if(dialog.open)return;clear();dialog.inert=true;});
 for(const radio of host.querySelectorAll<HTMLInputElement>('input'))radio.onchange=()=>clear('Preset changed. Preview this choice before applying.');
 previewButton.onclick=()=>{
  if(busy||!dialog.open)return;
  clear('Saving the current draft before preview…');pending(true);
  const ticket=epoch,editor=o.editor(),noteId=o.note()?.id,preset=$<HTMLInputElement>('input:checked').value;
  void(async()=>{
   try{
    if(!editor||!noteId||editor.isDestroyed||!editor.isEditable)throw Error('Open an editable note first.');
    await o.flush();if(!active(ticket))return;
    const note=o.note();if(o.editor()!==editor||note?.id!==noteId||editor.isDestroyed||!editor.isEditable)throw Error('The note changed or is no longer editable. Preview again.');
    const doc=editor.state.doc,content=presetProjection(editor,preset),candidate=documentFromEditor(content,noteId,note.document);
    const width=Math.round(editor.view.dom.getBoundingClientRect().width),theme=document.documentElement.dataset.theme??'light';
    // Each attempt gets its own host; a late renderer cannot replace a newer view.
    const attempt=host.ownerDocument.createElement('div');renderHost.replaceChildren(attempt);status('Checking the preset in light and dark themes…');
    const result=await(o.validate??validateRenderedDocument)({editor,document:candidate,content,noteId,schemaId:note.presentation.schemaId,resolveAsset:id=>o.assetUrl(noteId,id),releaseAsset:o.releaseAssetUrl,previewHost:attempt});
    if(!active(ticket)){result.dispose();return;}
    if(o.editor()!==editor||o.note()?.id!==noteId||editor.isDestroyed||!editor.isEditable||editor.state.doc!==doc||Math.round(editor.view.dom.getBoundingClientRect().width)!==width||(document.documentElement.dataset.theme??'light')!==theme){result.dispose();throw Error('The note or its view changed. Preview again.');}
    rendered=result;preview={editor,doc,content,noteId,width,theme};applyButton.disabled=false;status('Preview checked. Your words, links and reading order are preserved.');
   }catch(error){if(active(ticket)){renderHost.replaceChildren();fail(error);}}
   finally{if(active(ticket))pending(false);}
  })();
 };
 $('form').onsubmit=event=>{
  event.preventDefault();if(!dialog.open||applyButton.disabled)return;const p=preview;
  try{
   if(!p||o.editor()!==p.editor||o.note()?.id!==p.noteId||p.editor.isDestroyed||!p.editor.isEditable||p.editor.state.doc!==p.doc||Math.round(p.editor.view.dom.getBoundingClientRect().width)!==p.width||(document.documentElement.dataset.theme??'light')!==p.theme){clear();throw Error('This preview is stale or the note is no longer editable. Preview again.');}
   if(!applyEditorProjection(p.editor,p.content))throw Error('The note is no longer editable. Preview again.');
   dialog.close();p.editor.view.focus();
  }catch(error){fail(error);}
 };
 return{open(){
  if(dialog.open||host.ownerDocument.querySelector('dialog[open]'))return;
  clear();dialog.inert=false;dialog.showModal();$<HTMLInputElement>('input:checked').focus();
 }};
}
