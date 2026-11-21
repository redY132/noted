import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {Schema} from '@tiptap/pm/model';
import {EditorState,TextSelection,type Transaction} from '@tiptap/pm/state';
import {history,undo,redo} from '@tiptap/pm/history';
import type {Editor} from '@tiptap/core';
import {citationSelection,prepareReadingInsertion} from './reading-insertion.ts';
import type {ReadingSource} from './reading-model.ts';
import {initializeCitationReview} from './reading-batch-ui.ts';
const source:ReadingSource={id:'00000000-0000-4000-8000-000000000001',title:'Generated book',kind:'epub',digest:'a'.repeat(64),revision:1,position:1,annotations:[1,2].map((n)=>({id:`00000000-0000-4000-8000-00000000000${n+1}`,page:1,start:n*30,end:n*30+15,quote:'Repeated quote.',comment:`Comment ${n}`,deleted:false,citations:[]}))};
function fixture(flush?:()=>Promise<void>){
 const schema=new Schema({nodes:{doc:{content:'block+',attrs:{schemaReference:{default:{id:'free-placement',version:1}}}},paragraph:{group:'block',content:'text*',attrs:{id:{default:null}}},blockquote:{group:'block',content:'block+'},notePanel:{group:'block',content:'block+',attrs:{placement:{default:'flow'},x:{default:0},y:{default:0},width:{default:640}}},text:{}},marks:{link:{attrs:{href:{}}}}});
 let state=EditorState.create({doc:schema.node('doc',null,[schema.node('paragraph',{id:'original'},schema.text('Synthetic original writing'))]),plugins:[history()]});state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,5)));
 const dispatch=(tr:Transaction)=>{state=state.apply(tr);};let calls=0;
 const editor={get state(){return state;},schema,isEditable:true,isDestroyed:false,view:{dispatch}} as unknown as Editor;
 let current:{editor:Editor;id:string;title:string}|null={editor,id:'synthetic-note',title:'Synthetic destination'};
 return{editor,dispatch,current:()=>current,set:(value:typeof current)=>{current=value;},flush:async()=>{calls++;await flush?.();},calls:()=>calls};
}
test('group preview is read-only, sorts exact annotation IDs and appends quoted blocks in one Undo operation',async()=>{
 const h=fixture(),original=h.editor.state.doc.toJSON(),selection=h.editor.state.selection.toJSON(),prepared=prepareReadingInsertion(h.current,h.flush,source,source.annotations.map(a=>a.id).reverse());
 assert.equal(h.calls(),0);assert.deepEqual(h.editor.state.doc.toJSON(),original);assert.equal(prepared.annotations[0].id,source.annotations[0].id);
 assert.equal(await prepared.apply(),'synthetic-note');assert.equal(h.editor.state.doc.childCount,7);assert.equal(h.editor.state.doc.child(1).type.name,'blockquote');assert.deepEqual(h.editor.state.doc.attrs,original.attrs);assert.deepEqual(h.editor.state.selection.toJSON(),selection);
 const after=h.editor.state.doc.toJSON();assert.equal(undo(h.editor.state,h.dispatch),true);assert.deepEqual(h.editor.state.doc.toJSON(),original);assert.equal(undo(h.editor.state,h.dispatch),false);assert.equal(redo(h.editor.state,h.dispatch),true);assert.deepEqual(h.editor.state.doc.toJSON(),after);await assert.rejects(prepared.apply(),/changed/);
 const again=prepareReadingInsertion(h.current,h.flush,source,source.annotations.map(a=>a.id));assert.equal(again.existingIds.length,2);await again.apply();assert.deepEqual(h.editor.state.doc.toJSON(),after);
});
test('changed destination, title, document or edit permission rejects before any group write',async()=>{
 for(const change of ['note','title','doc','permission','during-flush']){
  let h:ReturnType<typeof fixture>;h=fixture(async()=>{if(change==='during-flush')h.set(null);});const prepared=prepareReadingInsertion(h.current,h.flush,source,[source.annotations[0].id]);
  if(change==='note')h.set({...h.current()!,id:'other'});if(change==='title')h.set({...h.current()!,title:'Renamed'});if(change==='doc')h.dispatch(h.editor.state.tr.insertText('Later edit',1));if(change==='permission')Object.defineProperty(h.editor,'isEditable',{value:false});
  const before=h.editor.state.doc.toJSON();await assert.rejects(prepared.apply(),/destination note changed/);assert.deepEqual(h.editor.state.doc.toJSON(),before);
 }
});
test('failed post-insert save retains a single recoverable draft group',async()=>{
 let h:ReturnType<typeof fixture>;h=fixture(async()=>{if(h.calls()===2)throw Error('synthetic save failure');});const original=h.editor.state.doc.toJSON(),prepared=prepareReadingInsertion(h.current,h.flush,source,[source.annotations[0].id]);
 await assert.rejects(prepared.apply(),/open draft/);assert.equal(h.editor.state.doc.childCount,4);assert.equal(undo(h.editor.state,h.dispatch),true);assert.deepEqual(h.editor.state.doc.toJSON(),original);
});
test('selection rejects deleted, duplicate and over-limit IDs without text-based identity',()=>{
 assert.throws(()=>citationSelection(source,[source.annotations[0].id,source.annotations[0].id]));assert.throws(()=>citationSelection(source,Array(21).fill('id')));assert.throws(()=>citationSelection({...source,annotations:source.annotations.map(a=>({...a,deleted:true}))},[source.annotations[0].id]));assert.equal(citationSelection(source,source.annotations.map(a=>a.id)).length,2);
 const large={...source,annotations:[0,1,2].map((n)=>({...source.annotations[0],id:crypto.randomUUID(),start:n*17000,end:n*17000+16000,quote:'x'.repeat(16000),comment:'y'.repeat(8000)}))};assert.throws(()=>citationSelection(large,large.annotations.map(a=>a.id)),/64,000/);
});
test('free-placement insertion adds one separate panel without changing existing coordinates',async()=>{
 const h=fixture(),old=h.editor.schema.node('notePanel',{placement:'free',x:70,y:200,width:600},[h.editor.state.doc.child(0)]);h.dispatch(h.editor.state.tr.replaceWith(0,h.editor.state.doc.content.size,old));
 Object.assign(h.editor.view,{dom:{getBoundingClientRect:()=>({top:100})},nodeDOM:()=>({getBoundingClientRect:()=>({top:300,height:220})})});
 const before=h.editor.state.doc.toJSON(),prepared=prepareReadingInsertion(h.current,h.flush,source,source.annotations.map(a=>a.id));await prepared.apply();
 assert.deepEqual(h.editor.state.doc.child(0).toJSON(),before.content![0]);assert.equal(h.editor.state.doc.child(1).attrs.y,452);assert.equal(h.editor.state.doc.child(1).childCount,6);assert.equal(undo(h.editor.state,h.dispatch),true);assert.deepEqual(h.editor.state.doc.toJSON(),before);
});
test('review Cancel and Escape resolve without applying; preview content is escaped text',async()=>{
 const dom=new JSDOM('<div id="host"></div>');dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};dom.window.HTMLDialogElement.prototype.close=function(value=''){this.returnValue=value;this.open=false;this.dispatchEvent(new dom.window.Event('close'));};
 const host=dom.window.document.querySelector<HTMLElement>('#host')!,ui=initializeCitationReview(host),h=fixture(),prepared=prepareReadingInsertion(h.current,h.flush,{...source,title:'<script>Not markup</script>'},[source.annotations[0].id]);
 try{const evil={...source,title:'<script>Not markup</script>'};const first=ui.review(evil,prepared);assert.match(host.textContent!,/<script>Not markup/);host.querySelector<HTMLButtonElement>('[data-reading-group-cancel]')!.click();assert.equal(await first,false);assert.equal(h.calls(),0);assert.equal(h.editor.state.doc.childCount,1);const second=ui.review(evil,prepared);host.querySelector('dialog')!.close();assert.equal(await second,false);assert.equal(host.querySelector('script'),null);}finally{ui.destroy();dom.window.close();}
});
