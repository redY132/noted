import type { Editor } from '@tiptap/core';
import { applyParagraphAppearance, controlledTypography, paragraphTargets, type ParagraphAppearanceChange, type TypographyChange, type TypographyKey } from './paragraph-typography.ts';
import { NOTE_BACKGROUND_COLORS, backgroundColor } from './note-background.ts';
import { normalizeTextColor } from './editor-extensions.ts';
import { accentForeground, contrastRatio } from './appearance.ts';
import { captureEditorSelection, restoreEditorSelectionState, type EditorSelectionSnapshot } from './editor-selection.ts';

export const typographyMarkup=`<dialog id="paragraph-typography-dialog" class="authoring-dialog" aria-labelledby="paragraph-typography-title" inert>
 <form id="paragraph-typography-form" novalidate><header><h2 id="paragraph-typography-title">Paragraph appearance</h2><button type="button" data-typography-close>Cancel</button></header>
 <div class="authoring-dialog-body" role="region" aria-label="Paragraph appearance options" tabindex="0">
 <p>Style the selected paragraphs and headings without changing your words or inline formatting. Only filled fields change; blank fields keep the current setting.</p>
 <p data-typography-scope></p>
 <div class="typography-fields"><label>Typeface<select data-typography="fontFamily"><option value="">Keep current</option><option value="inherit">Use inherited typeface</option><option value="system">System sans serif</option><option value="serif">Serif</option><option value="mono">Monospace</option></select></label>
 <label>Text size (px)<input type="number" data-typography="fontSize" min="10" max="96" step="1" placeholder="Keep current" /></label>
 <label>Line height<input type="number" data-typography="lineHeight" min="1" max="3" step="0.05" placeholder="Keep current" /></label>
 <label>Paragraph spacing (px)<input type="number" data-typography="spacing" min="0" max="96" step="1" placeholder="Keep current" /></label>
 <label>Paragraph background<select data-paragraph-background aria-describedby="paragraph-background-help"><option value="">Keep current</option><option value="inherit">Use document background</option>${Object.keys(NOTE_BACKGROUND_COLORS).map(color=>`<option value="${color}">${color[0].toUpperCase()+color.slice(1)}</option>`).join('')}<option value="custom">Custom hex color</option></select></label>
 <label data-background-custom hidden>Background hex color<input data-background-hex type="text" maxlength="7" placeholder="#fff0a3" spellcheck="false" autocomplete="off" aria-describedby="paragraph-background-help" /></label></div>
 <p id="paragraph-background-help">Backgrounds use a readable default text color. Existing inline text colors stay unchanged; check those against your background.</p>
 <section aria-label="Typography example" class="typography-preview"><h3>Example</h3><div><p data-typography-example>A paragraph with room for your ideas.</p></div><small>Example only. Apply keeps your original wording and inline formatting.</small><p data-background-contrast></p></section>
 </div><p data-typography-status role="status" aria-live="polite"></p>
 <footer><button type="button" data-typography-reset>Use inherited typography</button><button type="submit" data-typography-apply disabled>Apply appearance</button></footer>
 </form></dialog>`;

export function initializeTypography(o:{getEditor():Editor|null;sync():void;error(reason:unknown):void}){
 const $=<T extends HTMLElement>(s:string)=>document.querySelector<T>(s)!;
 const dialog=$<HTMLDialogElement>('#paragraph-typography-dialog'),fields=[...dialog.querySelectorAll<HTMLInputElement|HTMLSelectElement>('[data-typography]')];
 const background=$<HTMLSelectElement>('[data-paragraph-background]'),hex=$<HTMLInputElement>('[data-background-hex]');
 let context:{editor:Editor;doc:Editor['state']['doc'];selection:EditorSelectionSnapshot}|null=null,applied=false;
 let base={fontFamily:'system-ui',fontSize:'16px',lineHeight:'1.85',marginBottom:'12px',backgroundColor:'',color:''},inheritedColor='';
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
  const custom=background.value==='custom',color=custom?normalizeTextColor(hex.value):backgroundColor(background.value);
  $('[data-background-custom]').hidden=!custom;hex.disabled=!custom;hex.setAttribute('aria-invalid',String(custom&&!color));
  $<HTMLButtonElement>('[data-typography-apply]').disabled=!valid||(custom&&!color)||(!Object.keys(change).length&&!background.value);
  $('[data-background-contrast]').textContent='';
  if(!valid){status('Use size 10–96, line height 1–3 and spacing 0–96.');return;}
  if(custom&&!color){status('Use a background hex color such as #fff0a3 or #abc.');return;}
  status('');if(change.fontFamily)sample.style.fontFamily={system:'system-ui,sans-serif',serif:'Georgia,serif',mono:'Consolas,monospace'}[change.fontFamily];
  else if(change.fontFamily===null&&context)sample.style.fontFamily=getComputedStyle(context.editor.view.dom).fontFamily;
  if(size!==undefined)sample.style.fontSize=size+'px';if(line!==undefined)sample.style.lineHeight=String(line);if(spacing!==undefined)sample.style.marginBottom=spacing+'px';
  if(color){const foreground=Object.hasOwn(NOTE_BACKGROUND_COLORS,background.value)?'#17202a':accentForeground(color);sample.style.backgroundColor=color;sample.style.color=foreground;$('[data-background-contrast]').textContent=contrastRatio(color,foreground).toFixed(2)+':1 default text contrast. Inline colors may differ.';}
  else if(background.value==='inherit'){sample.style.backgroundColor='transparent';sample.style.color=inheritedColor;}
 }
 function close(){dialog.inert=true;dialog.close();}
 function apply(change:ParagraphAppearanceChange){
  const editor=o.getEditor(),saved=context;
  if(!editor||!saved||editor!==saved.editor||editor.isDestroyed){close();o.error('The note changed. Reopen Paragraph appearance.');return;}
  try{
   if(!editor.isEditable||!editor.state.doc.eq(saved.doc))throw Error('The note changed or is no longer editable. Reopen Paragraph appearance.');
   restoreEditorSelectionState(editor,saved.selection,true);applyParagraphAppearance(editor,change,saved.doc);restoreEditorSelectionState(editor,saved.selection);
   applied=true;close();editor.view.focus();o.sync();
  }
  catch(reason){status(reason instanceof Error?reason.message:String(reason));}
 }
 for(const field of fields)field.oninput=preview;
 background.onchange=preview;hex.oninput=preview;
 $('[data-typography-close]').onclick=close;$('[data-typography-reset]').onclick=()=>apply({typography:null});
 $('#paragraph-typography-form').onsubmit=e=>{e.preventDefault();preview();if(!$<HTMLButtonElement>('[data-typography-apply]').disabled)apply({typography:read(),...(background.value?{background:background.value==='inherit'?null:background.value==='custom'?normalizeTextColor(hex.value):background.value}:{})});};
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 dialog.addEventListener('close',()=>{if(dialog.open)return;const editor=context?.editor;context=null;dialog.inert=true;o.sync();if(applied&&editor===o.getEditor()&&!editor?.isDestroyed)editor?.view.focus();else $('#paragraph-typography-open').focus();});
 return{open(){
  const editor=o.getEditor();if(!editor||editor.isDestroyed||!editor.isEditable||document.querySelector('dialog[open]'))return;
  const {targets,unsupported}=paragraphTargets(editor);if(unsupported||!targets.length)return;
  context={editor,doc:editor.state.doc,selection:captureEditorSelection(editor)};applied=false;const controlled=controlledTypography(editor);
  const backgrounds=new Set(targets.map(({node})=>node.attrs.noteBackground??'document'));
  background.value='';background.options[0].textContent='Keep current ('+(backgrounds.size===1?[...backgrounds][0]:'mixed')+')';
  hex.value=normalizeTextColor(targets[0].node.attrs.noteBackground)??'#fff0a3';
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
  base={fontFamily:style.fontFamily,fontSize:style.fontSize,lineHeight:Number.isFinite(ratio)?String(ratio):'1.85',marginBottom:style.marginBottom,backgroundColor:style.backgroundColor,color:style.color};inheritedColor=getComputedStyle(editor.view.dom).color;
  preview();dialog.inert=false;dialog.showModal();(fields.find(field=>!field.disabled)??background).focus();
 }};
}
