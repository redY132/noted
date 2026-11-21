import test from 'node:test';
import assert from 'node:assert/strict';
import type { Editor } from '@tiptap/core';
import { Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import { captureEditorReturn } from './editor-return.ts';

function fixture(){
 const schema=new Schema({nodes:{doc:{content:'paragraph+'},paragraph:{content:'text*'},text:{}},marks:{strong:{}}});
 let state=EditorState.create({doc:schema.node('doc',null,[schema.node('paragraph',null,schema.text('Synthetic original writing'))])});
 state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,3,8)).setStoredMarks([schema.mark('strong')]));
 const handlers=new Set<(e:{transaction:Transaction})=>void>(),transactions:Transaction[]=[];
 let focused=0;
 const editor={get state(){return state;},isDestroyed:false,on(_name:string,fn:(e:{transaction:Transaction})=>void){handlers.add(fn);},off(_name:string,fn:(e:{transaction:Transaction})=>void){handlers.delete(fn);},view:{focus(){focused++;},dispatch(tr:Transaction){state=state.apply(tr);transactions.push(tr);for(const handler of handlers)handler({transaction:tr});}}} as unknown as Editor;
 const scroll={scrollTop:220,scrollLeft:12} as HTMLElement;
 return{editor,scroll,handlers,transactions,focused:()=>focused};
}

test('reader return maps original range through insertion without an Undo step',()=>{
 const h=fixture(),restore=captureEditorReturn(h.editor,h.scroll,()=>h.editor);
 const tr=h.editor.state.tr.insertText('Added ',1);h.editor.view.dispatch(tr.setSelection(TextSelection.atEnd(tr.doc)));
 h.scroll.scrollTop=900;h.scroll.scrollLeft=80;const content=h.editor.state.doc.toJSON();
 assert.equal(restore(),true);assert.equal(h.editor.state.selection.anchor,9);assert.equal(h.editor.state.selection.head,14);
 assert.equal(h.transactions.at(-1)?.getMeta('addToHistory'),false);
 assert.deepEqual(h.editor.state.doc.toJSON(),content);assert.equal(h.scroll.scrollTop,220);assert.equal(h.scroll.scrollLeft,12);
 assert.equal(h.focused(),1);assert.equal(h.handlers.size,0);assert.equal(restore(),false);
});

test('reader return preserves a typing caret and its stored formatting',()=>{
 const h=fixture();h.editor.view.dispatch(h.editor.state.tr.setSelection(TextSelection.create(h.editor.state.doc,3)).setStoredMarks([h.editor.state.schema.mark('strong')]));
 const restore=captureEditorReturn(h.editor,h.scroll,()=>h.editor);
 h.editor.view.dispatch(h.editor.state.tr.setSelection(TextSelection.atEnd(h.editor.state.doc)));
 assert.equal(restore(),true);assert.equal(h.editor.state.selection.from,3);assert.equal(h.editor.state.storedMarks?.[0].type.name,'strong');
});

test('reader return never focuses a replacement or destroyed editor and always removes its listener',()=>{
 for(const destroyed of [false,true]){
  const h=fixture(),restore=captureEditorReturn(h.editor,h.scroll,()=>destroyed?h.editor:null);
  if(destroyed)Object.defineProperty(h.editor,'isDestroyed',{value:true});
  assert.equal(restore(),false);assert.equal(h.handlers.size,0);assert.equal(h.focused(),0);assert.equal(h.transactions.length,0);
 }
});

test('deleted selection maps to a valid return position instead of stale offsets',()=>{
 const h=fixture(),restore=captureEditorReturn(h.editor,h.scroll,()=>h.editor);
 h.editor.view.dispatch(h.editor.state.tr.delete(1,15));
 assert.equal(restore(),true);assert.equal(h.editor.state.selection.from,1);assert.equal(h.editor.state.selection.to,1);
});
