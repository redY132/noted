import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { Editor } from '@tiptap/core';
import { createEditorExtensions } from './editor-extensions.ts';
import { initializePresets } from './presets-ui.ts';
import type { Note } from './model.ts';
import type { validateRenderedDocument } from './render-validation.ts';

const settle=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};
function deferred<T=void>(){let resolve!:(value:T)=>void,reject!:(reason:Error)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};}
function setup(){
 const dom=new JSDOM('<!doctype html><html lang="en"><body><button id="opener">Note presets</button><div id="host"></div><div id="editor"></div></body></html>',{pretendToBeVisual:true,url:'http://localhost/'});
 Object.defineProperties(globalThis,Object.fromEntries(['window','document','navigator','Node','HTMLElement','Element','MutationObserver'].map(key=>[key,{value:key==='window'?dom.window:(dom.window as unknown as Record<string,unknown>)[key],configurable:true}])));
 Object.defineProperties(globalThis,{getComputedStyle:{value:dom.window.getComputedStyle.bind(dom.window),configurable:true},requestAnimationFrame:{value:()=>0,configurable:true},cancelAnimationFrame:{value:()=>{},configurable:true}});
 dom.window.Range.prototype.getClientRects=()=>[] as unknown as DOMRectList;dom.window.Range.prototype.getBoundingClientRect=()=>new dom.window.DOMRect();
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new dom.window.Event('close'));};
 const $=<T extends HTMLElement>(s:string)=>dom.window.document.querySelector<T>(s)!;
 const editor=new Editor({element:$('#editor'),extensions:createEditorExtensions(),content:{type:'doc',content:[{type:'paragraph',attrs:{id:'preset-body'},content:[{type:'text',text:'Generated café 日本語 🙂 words',marks:[{type:'link',attrs:{href:'https://example.invalid/synthetic'}}]}]}]}});
 editor.view.dispatch(editor.state.tr.setMeta('addToHistory',false));
 let note={id:'synthetic-preset',title:'Generated preset trial',formatVersion:1,revision:0,revisionToken:'synthetic',content:editor.getJSON(),presentation:{schemaId:'default'},folderId:null,tags:[],createdAt:'2026-11-12',updatedAt:'2026-11-12'} as Note;
 let flushGate:ReturnType<typeof deferred>|null=null,flushes=0;const errors:unknown[]=[],requests:{options:Parameters<typeof validateRenderedDocument>[0];gate:ReturnType<typeof deferred<Awaited<ReturnType<typeof validateRenderedDocument>>>>;disposed:number}[]=[];
 const ui=initializePresets($('#host'),{editor:()=>editor,note:()=>note,flush:async()=>{flushes++;if(flushGate)await flushGate.promise;},error:e=>errors.push(e),assetUrl:async()=>{throw Error('No asset reads in controller fixtures');},releaseAssetUrl:()=>{},validate:options=>{const gate=deferred<Awaited<ReturnType<typeof validateRenderedDocument>>>();requests.push({options,gate,disposed:0});return gate.promise;}});
 return{dom,$,ui,editor,requests,errors,flushes:()=>flushes,holdFlush:()=>flushGate=deferred(),switchNote(){note={...note,id:'synthetic-other-note'};},choose(id:string){const field=$<HTMLInputElement>('input[value="'+id+'"]');field.checked=true;field.dispatchEvent(new dom.window.Event('change'));},finish(index:number){const request=requests[index],child=dom.window.document.createElement('div');child.textContent='Generated preview '+index;request.options.previewHost!.replaceChildren(child);request.gate.resolve({report:{version:1,profiles:[],checkedObjects:1},dispose(){request.disposed++;child.remove();}});},close(){if($<HTMLDialogElement>('dialog').open)$<HTMLDialogElement>('dialog').close();editor.destroy();dom.window.close();}};
}

test('closing during a pending preset save never starts rendering or reports cancellation as an error',async()=>{
 const h=setup();try{const gate=h.holdFlush();h.ui.open();h.$('[data-preset-preview]').click();await settle();h.$('[data-close-preset]').click();gate.resolve(undefined);await settle();assert.equal(h.requests.length,0);assert.deepEqual(h.errors,[]);assert.equal(h.$<HTMLDialogElement>('dialog').open,false);}finally{h.close();}
});
test('duplicate preset preview clicks save and render only once with visible pending state',async()=>{
 const h=setup();try{const gate=h.holdFlush();h.ui.open();h.$('[data-preset-preview]').click();h.$('[data-preset-preview]').click();await settle();assert.equal(h.flushes(),1);assert.equal(h.$<HTMLButtonElement>('[data-preset-preview]').disabled,true);assert.match(h.$('[data-preset-status]').textContent!,/saving/i);gate.resolve(undefined);await settle();assert.equal(h.requests.length,1);h.finish(0);await settle();assert.equal(h.$<HTMLButtonElement>('[data-preset-apply]').disabled,false);}finally{h.close();}
});
test('a late superseded preset render cannot overwrite or disable the newer preview',async()=>{
 const h=setup();try{h.ui.open();h.$('[data-preset-preview]').click();await settle();h.choose('journal');h.$('[data-preset-preview]').click();await settle();h.finish(1);await settle();h.finish(0);await settle();assert.equal(h.$('[data-preset-render]').textContent,'Generated preview 1');assert.equal(h.$<HTMLButtonElement>('[data-preset-apply]').disabled,false);assert.equal(h.requests[0].disposed,1);assert.equal(h.requests[1].disposed,0);assert.deepEqual(h.errors,[]);h.$('[data-close-preset]').click();assert.equal(h.requests[1].disposed,1);}finally{h.close();}
});
test('changing preset invalidates the previous success status and Apply',async()=>{
 const h=setup();try{h.ui.open();h.$('[data-preset-preview]').click();await settle();h.finish(0);await settle();h.choose('project');assert.equal(h.$<HTMLButtonElement>('[data-preset-apply]').disabled,true);assert.doesNotMatch(h.$('[data-preset-status]').textContent!,/preview checked/i);assert.equal(h.requests[0].disposed,1);}finally{h.close();}
});
test('preset Apply rejects changed or read-only notes without closing or adding history',async()=>{
 const h=setup();try{h.ui.open();h.$('[data-preset-preview]').click();await settle();h.finish(0);await settle();const before=h.editor.getJSON();h.editor.setEditable(false);h.$('[data-preset-apply]').click();await settle();assert.equal(h.$<HTMLDialogElement>('dialog').open,true);assert.deepEqual(h.editor.getJSON(),before);assert.equal(h.editor.can().undo(),false);assert.match(h.$('[data-preset-status]').textContent!,/editable|read.only/i);}finally{h.close();}
});
test('preset failure supports retry and late closed failures stay silent',async()=>{
 const h=setup();try{h.ui.open();h.$('[data-preset-preview]').click();await settle();h.requests[0].gate.reject(Error('Synthetic preview failure'));await settle();assert.match(h.$('[data-preset-status]').textContent!,/Synthetic preview failure/);assert.equal(h.$<HTMLButtonElement>('[data-preset-preview]').disabled,false);h.$('[data-preset-preview]').click();await settle();h.$('[data-close-preset]').click();h.requests[1].gate.reject(Error('Cancelled old check'));await settle();assert.equal(h.errors.length,1);}finally{h.close();}
});
test('accepted presets retain words, links, the live editor and one-step Undo/Redo',async()=>{
 const h=setup();try{h.editor.commands.setTextSelection(5);const before=h.editor.getJSON(),words=h.editor.state.doc.textContent;h.ui.open();h.$('[data-preset-preview]').click();await settle();h.finish(0);await settle();h.$('[data-preset-apply]').click();await settle();const applied=h.editor.getJSON();assert.equal(h.$<HTMLDialogElement>('dialog').open,false);assert.equal(h.editor.isDestroyed,false);assert.equal(h.editor.state.doc.textContent,words);assert.equal(JSON.stringify(applied).includes('https://example.invalid/synthetic'),true);assert.equal(h.editor.commands.undo(),true);assert.deepEqual(h.editor.getJSON(),before);assert.equal(h.editor.commands.redo(),true);assert.deepEqual(h.editor.getJSON(),applied);}finally{h.close();}
});

test('switching notes during preset save never renders or targets the replacement note',async()=>{
 const h=setup();try{const gate=h.holdFlush();h.ui.open();h.$('[data-preset-preview]').click();h.switchNote();gate.resolve(undefined);await settle();assert.equal(h.requests.length,0);assert.equal(h.$<HTMLButtonElement>('[data-preset-apply]').disabled,true);assert.match(h.$('[data-preset-status]').textContent!,/note changed/i);}finally{h.close();}
});
test('a document changed during rendering disposes the result and preserves the newer edit',async()=>{
 const h=setup();try{h.ui.open();h.$('[data-preset-preview]').click();await settle();h.editor.commands.insertContent(' new');const changed=h.editor.getJSON();h.finish(0);await settle();assert.deepEqual(h.editor.getJSON(),changed);assert.equal(h.requests[0].disposed,1);assert.equal(h.$<HTMLButtonElement>('[data-preset-apply]').disabled,true);assert.match(h.$('[data-preset-status]').textContent!,/changed/i);}finally{h.close();}
});
test('preset rendering failures can be retried successfully without recreating the editor',async()=>{
 const h=setup();try{h.ui.open();h.$('[data-preset-preview]').click();await settle();h.requests[0].gate.reject(Error('Synthetic temporary render failure'));await settle();h.$('[data-preset-preview]').click();await settle();h.finish(1);await settle();assert.equal(h.$<HTMLButtonElement>('[data-preset-apply]').disabled,false);assert.equal(h.editor.isDestroyed,false);assert.match(h.$('[data-preset-status]').textContent!,/preview checked/i);}finally{h.close();}
});
