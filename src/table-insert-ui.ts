import type { Editor } from '@tiptap/core';
import { insertStartingTable, tableInsertionTarget, validStartingTable } from './table-insert.ts';
import { captureEditorSelection, restoreEditorSelectionState, type EditorSelectionSnapshot } from './editor-selection.ts';

export const tableInsertMarkup=`<dialog id="table-insert-dialog" class="authoring-dialog" aria-labelledby="table-insert-title" inert><form id="table-insert-form" novalidate>
 <header><h2 id="table-insert-title">Insert table</h2><button type="button" data-table-close>Cancel</button></header>
 <div class="authoring-dialog-body" role="region" aria-label="Table insertion options" tabindex="0">
 <p>Insert after the current paragraph or selected paragraphs in their container. Your existing words stay in place.</p>
 <div class="table-size-fields"><label>Starting rows<input type="number" id="table-start-rows" min="1" max="20" step="1" value="3" /></label><label>Starting columns<input type="number" id="table-start-columns" min="1" max="12" step="1" value="3" /></label></div>
 <label class="table-header-choice"><input type="checkbox" id="table-start-header" checked /> Use the first row as a header</label>
 <p>Start with up to 20 rows and 12 columns. Add or remove rows and columns later using Table actions.</p>
 <div class="starting-table-preview" role="region" aria-label="Empty table preview" tabindex="0"><table><caption data-start-table-caption></caption><tbody data-start-table-body></tbody></table></div>
 </div><p data-start-table-status role="status" aria-live="polite"></p><footer><button type="submit" data-start-table-apply>Insert table</button></footer>
 </form></dialog>`;

export function initializeTableInsert(o:{getEditor():Editor|null;sync():void;error(reason:unknown):void}){
 const $=<T extends HTMLElement>(s:string)=>document.querySelector<T>(s)!;
 const dialog=$<HTMLDialogElement>('#table-insert-dialog');let context:{editor:Editor;doc:Editor['state']['doc'];selection:EditorSelectionSnapshot}|null=null,applied=false;
 const read=()=>({rows:$<HTMLInputElement>('#table-start-rows').valueAsNumber,columns:$<HTMLInputElement>('#table-start-columns').valueAsNumber,header:$<HTMLInputElement>('#table-start-header').checked});
 function preview(){
  const value=read(),valid=validStartingTable(value);$<HTMLButtonElement>('[data-start-table-apply]').disabled=!valid;
  $('[data-start-table-status]').textContent=valid?'':'Use whole numbers: 1–20 rows and 1–12 columns.';
  $('[data-start-table-caption]').textContent=valid?'Empty table: '+value.rows+' rows × '+value.columns+' columns'+(value.header?', with a header row.':', without a header row.'):'Enter a valid size to preview.';
  const body=$('[data-start-table-body]');body.replaceChildren();if(!valid)return;
  for(let row=0;row<value.rows;row++){const tr=document.createElement('tr');for(let col=0;col<value.columns;col++){const cell=document.createElement(value.header&&row===0?'th':'td');cell.textContent='\u00a0';tr.append(cell);}body.append(tr);}
 }
 function close(){dialog.inert=true;dialog.close();}
 for(const id of ['#table-start-rows','#table-start-columns','#table-start-header'])$(id).oninput=preview;
 $('[data-table-close]').onclick=close;
 $('#table-insert-form').onsubmit=e=>{e.preventDefault();preview();if($<HTMLButtonElement>('[data-start-table-apply]').disabled)return;
  const editor=o.getEditor(),saved=context;
  if(!editor||!saved||editor!==saved.editor||editor.isDestroyed){close();o.error('The note changed. Reopen Insert table.');return;}
  try{
   if(!editor.isEditable||!editor.state.doc.eq(saved.doc))throw Error('The note changed or is no longer editable. Reopen Insert table.');
   restoreEditorSelectionState(editor,saved.selection,true);insertStartingTable(editor,read(),saved.doc);applied=true;close();editor.view.focus();o.sync();
  }
  catch(reason){$('[data-start-table-status]').textContent=reason instanceof Error?reason.message:String(reason);}
 };
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 dialog.addEventListener('close',()=>{if(dialog.open)return;const editor=context?.editor;context=null;dialog.inert=true;o.sync();if(applied&&editor===o.getEditor()&&!editor?.isDestroyed)editor?.view.focus();else $('#table-action').focus();});
 return{open(){const editor=o.getEditor();if(!editor||tableInsertionTarget(editor)===null||document.querySelector('dialog[open]')){o.sync();return;}
  context={editor,doc:editor.state.doc,selection:captureEditorSelection(editor)};applied=false;$<HTMLInputElement>('#table-start-rows').value='3';$<HTMLInputElement>('#table-start-columns').value='3';$<HTMLInputElement>('#table-start-header').checked=true;
  preview();dialog.inert=false;dialog.showModal();$('#table-start-rows').focus();
 }};
}
