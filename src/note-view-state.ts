import type { Editor } from '@tiptap/core';
import { Selection } from '@tiptap/pm/state';
import type { NoteViewState } from './navigation-history';
import { captureReadingPoint } from './writing-position.ts';

export type NoteReadingPoint={position:number;top:number;left:number};
export function captureNoteReadingPoint(editor:Editor,scroll:HTMLElement):NoteReadingPoint|null{
  try {
    const point = editor.view.dom && captureReadingPoint(editor.view.dom, scroll);
    if (point?.range) {
      const position = editor.view.posAtDOM(point.range.startContainer, point.range.startOffset);
      const rect = editor.view.coordsAtPos(position), bounds = scroll.getBoundingClientRect();
      if (Number.isInteger(position) && [rect.top, rect.left, bounds.top, bounds.left].every(Number.isFinite)) return { position, top: rect.top - bounds.top, left: rect.left - bounds.left };
    }
  } catch { /* Non-text widgets retain the bounded pixel fallback. */ }
  return null;
}
export function restoreNoteReadingPoint(editor:Editor,scroll:HTMLElement,point:NoteReadingPoint){
  if (!Number.isInteger(point.position) || point.position < 0 || point.position > editor.state.doc.content.size || ![point.top, point.left].every(Number.isFinite)) return false;
  try {
    const rect = editor.view.coordsAtPos(point.position), bounds = scroll.getBoundingClientRect();
    if (![rect.top,rect.left,bounds.top,bounds.left].every(Number.isFinite))return false;
    const clamp = (value:number,max:number)=>Number.isFinite(value)?Math.max(0,Math.min(value,Math.max(0,max))):0;
    scroll.scrollTop = clamp(scroll.scrollTop + rect.top - bounds.top - point.top, scroll.scrollHeight - scroll.clientHeight);
    scroll.scrollLeft = clamp(scroll.scrollLeft + rect.left - bounds.left - point.left, scroll.scrollWidth - scroll.clientWidth);
    return true;
  } catch { return false; }
}

export function captureNoteView(editor: Editor, scroll: HTMLElement, revisionToken: string): NoteViewState {
  const selection = editor.state.selection.toJSON();
  const view: NoteViewState = {
    revisionToken,
    selection: { type: selection.type, ...(Number.isInteger(selection.anchor) ? { anchor: selection.anchor } : {}), ...(Number.isInteger(selection.head) ? { head: selection.head } : {}) },
    scrollTop: Math.max(0, scroll.scrollTop), scrollLeft: Math.max(0, scroll.scrollLeft),
  };
  const point=captureNoteReadingPoint(editor,scroll);if(point)view.reading=point;
  return view;
}

/** A changed file cannot safely reuse ProseMirror positions from an older revision. */
export function restoreNoteView(editor: Editor, scroll: HTMLElement, revisionToken: string, view: NoteViewState | null) {
  let selection = Selection.atStart(editor.state.doc), exact = false;
  if (view?.revisionToken === revisionToken) {
    try { selection = Selection.fromJSON(editor.state.doc, view.selection); exact = true; } catch { /* A safe start beats an invalid selection. */ }
  }
  editor.view.dispatch(editor.state.tr.setSelection(selection).setMeta('addToHistory', false));
  editor.view.focus();
  const clamp = (value: number | undefined, max: number) => Number.isFinite(value) ? Math.max(0, Math.min(value!, Math.max(0, max))) : 0;
  scroll.scrollTop = clamp(view?.scrollTop, scroll.scrollHeight - scroll.clientHeight);
  scroll.scrollLeft = clamp(view?.scrollLeft, scroll.scrollWidth - scroll.clientWidth);
  const point = view?.revisionToken === revisionToken && view.reading;
  if (point) restoreNoteReadingPoint(editor,scroll,point);
  return exact;
}
