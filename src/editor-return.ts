import type { Editor } from '@tiptap/core';
import type { Transaction } from '@tiptap/pm/state';
import { captureEditorSelection, restoreEditorSelectionState } from './editor-selection.ts';
import { captureNoteReadingPoint, restoreNoteReadingPoint } from './note-view-state.ts';

/** A modal may append content without moving the writer's return position. */
export function captureEditorReturn(editor:Editor,scroll:HTMLElement,current:()=>Editor|null){
 const snapshot=captureEditorSelection(editor),point=captureNoteReadingPoint(editor,scroll);
 const top=scroll.scrollTop,left=scroll.scrollLeft;
 let active=true;
 const map=({transaction}:{transaction:Transaction})=>{
  snapshot.bookmark=snapshot.bookmark.map(transaction.mapping);
  if(point)point.position=transaction.mapping.map(point.position);
 };
 editor.on('transaction',map);
 return()=>{
  if(!active)return false;
  active=false;editor.off('transaction',map);
  if(editor.isDestroyed||current()!==editor)return false;
  restoreEditorSelectionState(editor,snapshot);
  editor.view.focus();scroll.scrollTop=top;scroll.scrollLeft=left;
  if(point)restoreNoteReadingPoint(editor,scroll,point);
  return true;
 };
}
