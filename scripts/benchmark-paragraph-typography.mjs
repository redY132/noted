// Model/toolbar probe only: geometry and observers are deliberately stubbed.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
const root=new URL('../',import.meta.url);
const {Editor}=await import(new URL('node_modules/@tiptap/core/dist/index.js',root));
const {JSDOM}=await import(new URL('node_modules/jsdom/lib/api.js',root));
const {createEditorExtensions}=await import(new URL('src/editor-extensions.ts',root));
const {editingMarkup,initializeEditingUI}=await import(new URL('src/editing-ui.ts',root));
const {applyParagraphTypography}=await import(new URL('src/paragraph-typography.ts',root));
const median=items=>[...items].sort((a,b)=>a-b)[Math.floor(items.length/2)];
const results=[];
for(const count of [100,500,1500]){
 const dom=new JSDOM('<body>'+editingMarkup+'<div id="editor"></div></body>',{url:'http://localhost/',pretendToBeVisual:true});
 const win=dom.window;
 Object.defineProperty(globalThis,'ResizeObserver',{value:class{observe(){}disconnect(){}},configurable:true});
 for(const [key,value]of Object.entries({window:win,document:win.document,navigator:win.navigator,Node:win.Node,HTMLElement:win.HTMLElement,Element:win.Element,MutationObserver:win.MutationObserver,getComputedStyle:win.getComputedStyle.bind(win),requestAnimationFrame:()=>0,cancelAnimationFrame:()=>{}}))Object.defineProperty(globalThis,key,{value,configurable:true});
 win.Range.prototype.getClientRects=()=>[];win.Range.prototype.getBoundingClientRect=()=>new win.DOMRect();
 win.HTMLDialogElement.prototype.showModal=function(){this.open=true;};win.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new win.Event('close'));};
 let editor=null;const ui=initializeEditingUI({getEditor:()=>editor,getSchema:()=> 'default',error:()=>{throw Error('SYNTHETIC_UI_ERROR');}});
 const start=performance.now();
 editor=new Editor({element:document.querySelector('#editor'),extensions:createEditorExtensions(),content:{type:'doc',content:Array.from({length:count},(_,i)=>({type:'paragraph',attrs:{id:'synthetic-typography-'+i},content:[{type:'text',text:'Generated paragraph for bounded typography validation.'}]}))},onTransaction:({editor:current})=>ui.sync(current)});
 const constructMs=performance.now()-start;
 try{
  editor.view.dispatch(editor.state.tr.setMeta('addToHistory',false));
  const typing=()=>{editor.commands.setTextSelection(1);const samples=[];for(let i=0;i<10;i++){const start=performance.now();editor.commands.insertContent('x');samples.push(performance.now()-start);}return median(samples);};
  const beforeTypingMedianMs=typing();editor.commands.setTextSelection({from:1,to:editor.state.doc.content.size-1});const before=editor.getJSON(),words=editor.state.doc.textContent;
  let start=performance.now();const changed=applyParagraphTypography(editor,{fontSize:20});const applyMs=performance.now()-start;
  assert.equal(changed,count);assert.equal(editor.state.doc.textContent,words);
  start=performance.now();assert.equal(editor.commands.undo(),true);const undoMs=performance.now()-start;assert.deepEqual(editor.getJSON(),before);
  start=performance.now();assert.equal(editor.commands.redo(),true);const redoMs=performance.now()-start;
  const afterTypingMedianMs=typing();results.push({blocks:count,constructMs,beforeTypingMedianMs,applyMs,undoMs,redoMs,afterTypingMedianMs,changedBlocks:changed,exactUndo:true});
 }finally{editor.destroy();editor=null;win.close();}
}
process.stdout.write(JSON.stringify({passed:true,syntheticOnly:true,scope:'Node/jsdom editor and toolbar operations; no native rendering, disk, model or hardware certification',runtime:process.version,results}));

