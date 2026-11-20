import test from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {restoreRecoveredEditorFocus} from './recovery-focus.ts';
test('recovery waits for dialog close and respects newer focus, editor identity and destruction',async()=>{
 const dom=new JSDOM('<div id="editor" tabindex="0"></div><button>Other</button><dialog></dialog>',{pretendToBeVisual:true}),doc=dom.window.document,root=doc.querySelector<HTMLElement>('#editor')!;let calls=0;const editor={isDestroyed:false,view:{dom:root,focus(){calls++;root.focus();}}};let current:typeof editor|null=editor;const settle=()=>new Promise(r=>dom.window.requestAnimationFrame(()=>r(null)));
 try{
  restoreRecoveredEditorFocus(editor,()=>current);assert.equal(calls,0);await settle();assert.equal(doc.activeElement,root);assert.equal(calls,1);
  root.blur();restoreRecoveredEditorFocus(editor,()=>current);doc.querySelector('button')!.focus();await settle();assert.equal(calls,1);
  doc.querySelector('button')!.blur();restoreRecoveredEditorFocus(editor,()=>current);current=null;await settle();assert.equal(calls,1);
  current=editor;restoreRecoveredEditorFocus(editor,()=>current);editor.isDestroyed=true;await settle();assert.equal(calls,1);
  editor.isDestroyed=false;doc.querySelector('dialog')!.open=true;restoreRecoveredEditorFocus(editor,()=>current);await settle();assert.equal(calls,1);
 }finally{dom.window.close();}
});
