import type { Editor } from '@tiptap/core';
import type { SelectionBookmark, Transaction } from '@tiptap/pm/state';

export type EditorSelectionSnapshot={bookmark:SelectionBookmark;storedMarks:Editor['state']['storedMarks']};
export function captureEditorSelection(editor:Editor):EditorSelectionSnapshot{
 return{bookmark:editor.state.selection.getBookmark(),storedMarks:editor.state.storedMarks};
}
/** The caller must first verify the original editor and unchanged document. */
export function restoreEditorSelection(tr:Transaction,snapshot:EditorSelectionSnapshot){
 tr.setSelection(snapshot.bookmark.resolve(tr.doc));tr.setStoredMarks(snapshot.storedMarks);
}
