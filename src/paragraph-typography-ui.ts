import type { Editor } from '@tiptap/core';
import { applyParagraphTypography, controlledTypography, paragraphTargets, type TypographyChange, type TypographyKey } from './paragraph-typography.ts';

export const typographyMarkup=`<dialog id="paragraph-typography-dialog" aria-labelledby="paragraph-typography-title" inert>
 <form id="paragraph-typography-form" novalidate><header><h2 id="paragraph-typography-title">Paragraph appearance</h2><button type="button" data-typography-close>Cancel</button></header>
 <p>Style the selected paragraphs and headings without changing your words or inline formatting. Only filled fields change; blank fields keep the current setting.</p>
 <p data-typography-scope></p>
 <div class="typography-fields"><label>Typeface<select data-typography="fontFamily"><option value="">Keep current</option><option value="inherit">Use inherited typeface</option><option value="system">System sans serif</option><option value="serif">Serif</option><option value="mono">Monospace</option></select></label>
 <label>Text size (px)<input type="number" data-typography="fontSize" min="10" max="96" step="1" placeholder="Keep current" /></label>
 <label>Line height<input type="number" data-typography="lineHeight" min="1" max="3" step="0.05" placeholder="Keep current" /></label>
 <label>Paragraph spacing (px)<input type="number" data-typography="spacing" min="0" max="96" step="1" placeholder="Keep current" /></label></div>
 <section aria-label="Typography example" class="typography-preview"><h3>Example</h3><div><p data-typography-example>A paragraph with room for your ideas.</p></div><small>Example only. Apply keeps your original wording and inline formatting.</small></section>
 <p data-typography-status role="status" aria-live="polite"></p>
 <footer><button type="button" data-typography-reset>Use inherited typography</button><button type="submit" data-typography-apply disabled>Apply appearance</button></footer>
 </form></dialog>`;

export function initializeTypography(o:{getEditor():Editor|null;sync():void;error(reason:unknown):void}){
 const $=<T extends HTMLElement>(s:string)=>document.querySelector<T>(s)!;
 const dialog=$<HTMLDialogElement>('#paragraph-typography-dialog'),fields=[...dialog.querySelectorAll<HTMLInputElement|HTMLSelectElement>('[data-typography]')];
 let context:{editor:Editor;doc:Editor['state']['doc']}|null=null,applied=false;
 let base={fontFamily:'system-ui',fontSize:'16px',lineHeight:'1.85',marginBottom:'12px'};
 const status=(text:string)=>{$('[data-typography-status]').textContent=text;};
 function read():TypographyChange{
  const change:TypographyChange={};
  for(const field of fields){if(field.disabled||!field.value)continue;const key=field.dataset.typography as TypographyKey;
   if(key==='fontFamily')change.fontFamily=field.value==='inherit'?null:field.value as TypographyChange['fontFamily'];
   else Object.assign(change,{[key]:Number(field.value)});
  }
  return change;
 }
 function preview(){
  const change=read(),sample=$('[data-typography-example]');Object.assign(sample.style,base);
  const size=change.fontSize,line=change.lineHeight,spacing=change.spacing;
  const valid=(size===undefined||Number.isInteger(size)&&Number(size)>=10&&Number(size)<=96)&&(line===undefined||Number.isFinite(line)&&Number(line)>=1&&Number(line)<=3)&&(spacing===undefined||Number.isInteger(spacing)&&Number(spacing)>=0&&Number(spacing)<=96);
  $<HTMLButtonElement>('[data-typography-apply]').disabled=!valid||!Object.keys(change).length;
  if(!valid){status('Use size 10–96, line height 1–3 and spacing 0–96.');return;}
  status('');if(change.fontFamily)sample.style.fontFamily={system:'system-ui,sans-serif',serif:'Georgia,serif',mono:'Consolas,monospace'}[change.fontFamily];
  else if(change.fontFamily===null&&context)sample.style.fontFamily=getComputedStyle(context.editor.view.dom).fontFamily;
  if(size!==undefined)sample.style.fontSize=size+'px';if(line!==undefined)sample.style.lineHeight=String(line);if(spacing!==undefined)sample.style.marginBottom=spacing+'px';
 }
 function close(){dialog.inert=true;dialog.close();}
 function apply(change:TypographyChange|null){
  const editor=o.getEditor(),saved=context;
  if(!editor||!saved||editor!==saved.editor||editor.isDestroyed){close();o.error('The note changed. Reopen Paragraph appearance.');return;}
  try{applyParagraphTypography(editor,change,saved.doc);applied=true;close();editor.view.focus();o.sync();}
  catch(reason){status(reason instanceof Error?reason.message:String(reason));}
 }
 for(const field of fields)field.oninput=preview;
 $('[data-typography-close]').onclick=close;$('[data-typography-reset]').onclick=()=>apply(null);
 $('#paragraph-typography-form').onsubmit=e=>{e.preventDefault();preview();if(!$<HTMLButtonElement>('[data-typography-apply]').disabled)apply(read());};
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 dialog.addEventListener('close',()=>{if(dialog.open)return;const editor=context?.editor;context=null;dialog.inert=true;o.sync();if(applied&&editor===o.getEditor()&&!editor?.isDestroyed)editor?.view.focus();else $('#paragraph-typography-open').focus();});
 return{open(){
  const editor=o.getEditor();if(!editor||editor.isDestroyed||!editor.isEditable||document.querySelector('dialog[open]'))return;
  const {targets,unsupported}=paragraphTargets(editor);if(unsupported||!targets.length)return;
  context={editor,doc:editor.state.doc};applied=false;const controlled=controlledTypography(editor);
  for(const field of fields){
   field.value='';const key=field.dataset.typography as TypographyKey;field.disabled=controlled.includes(key);
   const values=new Set(targets.map(({node})=>node.attrs.schemaStyle?.[key]??'inherited'));
   const current=values.size===1?String([...values][0]):'mixed';
   if(field.tagName==='INPUT')(field as HTMLInputElement).placeholder='Keep '+current;
   else (field as HTMLSelectElement).options[0].textContent='Keep current ('+current+')';
  }
  $<HTMLButtonElement>('[data-typography-reset]').disabled=controlled.length>0;
  const names={fontFamily:'typeface',fontSize:'text size',lineHeight:'line height',spacing:'paragraph spacing'};
  $('[data-typography-scope]').textContent=targets.length+' '+(targets.length===1?'paragraph or heading selected.':'paragraphs or headings selected.')+(controlled.length?' Automatic schema rules control: '+controlled.map(key=>names[key]).join(', ')+'. Change those rules in Schemas & layout.':'');
  const node=editor.view.nodeDOM(targets[0].position);const style=node instanceof HTMLElement?getComputedStyle(node):getComputedStyle(editor.view.dom);
  const ratio=parseFloat(style.lineHeight)/parseFloat(style.fontSize);
  base={fontFamily:style.fontFamily,fontSize:style.fontSize,lineHeight:Number.isFinite(ratio)?String(ratio):'1.85',marginBottom:style.marginBottom};
  preview();dialog.inert=false;dialog.showModal();(fields.find(field=>!field.disabled)??$('[data-typography-close]')).focus();
 }};
}
