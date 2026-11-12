import type { Editor } from '@tiptap/core';
import type { SelectionBookmark, Transaction } from '@tiptap/pm/state';
import { Mark } from '@tiptap/pm/model';

export type EditorSelectionSnapshot={bookmark:SelectionBookmark;storedMarks:Editor['state']['storedMarks']};
export function captureEditorSelection(editor:Editor):EditorSelectionSnapshot{
 return{bookmark:editor.state.selection.getBookmark(),storedMarks:editor.state.storedMarks};
}
/** The caller must first verify the original editor and unchanged document. */
export function restoreEditorSelection(tr:Transaction,snapshot:EditorSelectionSnapshot){
 tr.setSelection(snapshot.bookmark.resolve(tr.doc));tr.setStoredMarks(snapshot.storedMarks);
}

export function restoreEditorSelectionState(editor:Editor,snapshot:EditorSelectionSnapshot,scroll=false){
 const selected=snapshot.bookmark.resolve(editor.state.doc),current=editor.state.storedMarks,saved=snapshot.storedMarks;
 const sameMarks=current===saved||current!==null&&saved!==null&&Mark.sameSet(current,saved);
 if(selected.eq(editor.state.selection)&&sameMarks)return false;
 const tr=editor.state.tr;restoreEditorSelection(tr,snapshot);if(scroll)tr.scrollIntoView();editor.view.dispatch(tr.setMeta('addToHistory',false));return true;
}
