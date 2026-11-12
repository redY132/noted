import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { Editor } from '@tiptap/core';
import { createEditorExtensions } from './editor-extensions.ts';
import { authoredTextRanges } from './render-validation.ts';

function setup(){
 const dom=new JSDOM('<!doctype html><html><body><div id="editor"></div></body></html>',{pretendToBeVisual:true});
 for(const key of ['window','document','navigator','Node','HTMLElement','Element','MutationObserver'])Object.defineProperty(globalThis,key,{value:key==='window'?dom.window:(dom.window as unknown as Record<string,unknown>)[key],configurable:true});
 Object.defineProperties(globalThis,{getComputedStyle:{value:dom.window.getComputedStyle.bind(dom.window),configurable:true},requestAnimationFrame:{value:()=>0,configurable:true},cancelAnimationFrame:{value:()=>{},configurable:true}});
 const editor=new Editor({element:dom.window.document.querySelector('#editor')!,extensions:createEditorExtensions(),content:{type:'doc',content:[{type:'paragraph',attrs:{id:'authored-intro'},content:[{type:'text',text:'Café 日本語 🙂 '},{type:'text',text:'linked',marks:[{type:'bold'},{type:'link',attrs:{href:'https://example.invalid/synthetic'}}]},{type:'text',text:' words'}]},{type:'taskList',attrs:{id:'authored-list'},content:[{type:'taskItem',attrs:{id:'authored-task',checked:true},content:[{type:'paragraph',attrs:{id:'authored-task-body'},content:[{type:'text',text:'Generated task body'}]}]}]}]}});
 return{dom,editor,close(){editor.destroy();dom.window.close();}};
}
test('render validation maps every authored text run without mistaking task accessibility labels for content',()=>{
 const h=setup();try{
  const label=h.editor.view.dom.querySelector('label span')!;assert.match(label.textContent!,/Task item checkbox/);assert.equal(h.editor.view.dom.querySelector<HTMLInputElement>('li[data-checked=true] input[type=checkbox]')!.checked,true);
  const ranges=[...authoredTextRanges(h.editor)];assert.deepEqual(ranges.map(({range})=>range.toString()),['Café 日本語 🙂 ','linked',' words','Generated task body']);assert.equal(ranges.map(({text})=>text).join(''),h.editor.state.doc.textContent);assert.equal(ranges.some(({parent})=>label.contains(parent)),false);assert.match(h.editor.view.dom.querySelector('input')!.getAttribute('aria-label')!,/Generated task body/);
 }finally{h.close();}
});
test('a changed authored DOM projection fails closed rather than skipping the missing text',()=>{
 const h=setup();try{h.editor.view.dom.querySelector('[data-id=authored-intro]')!.firstChild!.textContent='Synthetic mismatch';assert.throws(()=>[...authoredTextRanges(h.editor)],/faithfully render|position/i);}finally{h.close();}
});

test('authored ranges preserve nested panel, code, table and hard-break text without including node-view chrome',()=>{
 const h=setup();try{
  h.editor.commands.setContent({type:'doc',content:[{type:'notePanel',attrs:{id:'nested-validation-panel'},content:[{type:'paragraph',attrs:{id:'nested-validation-body'},content:[{type:'text',text:'Before'},{type:'hardBreak'},{type:'text',text:'after'}]}]},{type:'codeBlock',attrs:{id:'validation-code'},content:[{type:'text',text:'const x = "<synthetic>";\nnext();'}]},{type:'table',attrs:{id:'validation-table'},content:[{type:'tableRow',attrs:{id:'validation-row'},content:[{type:'tableCell',attrs:{id:'validation-cell'},content:[{type:'paragraph',attrs:{id:'validation-cell-body'},content:[{type:'text',text:'Generated cell 🙂'}]}]}]}]}]});
  const ranges=[...authoredTextRanges(h.editor)];assert.deepEqual(ranges.map(({range})=>range.toString()),['Before','after','const x = "<synthetic>";\nnext();','Generated cell 🙂']);assert.equal(ranges.map(({text})=>text).join(''),h.editor.state.doc.textContent);
 }finally{h.close();}
});
