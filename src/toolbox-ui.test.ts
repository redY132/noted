import test from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';
import {initializeToolbox} from './toolbox-ui.ts';import {toolboxKey} from './toolbox-state.ts';
function setup(){
 const dom=new JSDOM('<button id="toolbox-toggle">Tools</button><section id="note-pane"><div class="note-product-actions"><button id="open-ai-formatting">AI</button><button id="copy-block-link">Copy block link</button><button id="trash-current">Trash</button></div><div id="formatting-tools"><button data-edit="bold" aria-label="Bold"><b>B</b></button><button data-edit="italic" aria-label="Italic"><i>I</i></button><button id="paragraph-typography-open">Paragraph appearance</button></div><div id="editor"><div class="tiptap" contenteditable="true">Synthetic only</div></div></section>',{url:'http://localhost',pretendToBeVisual:true});
 for(const [key,value]of Object.entries({window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,HTMLButtonElement:dom.window.HTMLButtonElement,Element:dom.window.Element,MutationObserver:dom.window.MutationObserver,localStorage:dom.window.localStorage}))Object.defineProperty(globalThis,key,{value,configurable:true});
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new dom.window.Event('close'));};
 let calls=0;const source=document.querySelector<HTMLButtonElement>('[data-edit=bold]')!;source.onclick=()=>calls++;
 const ui=initializeToolbox({setPanel(){},beforeChange(){},afterChange(){}});return{dom,ui,source,get calls(){return calls;},close(){ui.destroy();dom.window.close();}};
}
test('pinning reuses actual controls, preserves handlers and pressed state, and persists keyboard reordering',()=>{
 const h=setup();try{
  assert.equal(document.querySelector('.hotbar-pins [data-edit=bold]'),h.source);h.source.click();assert.equal(h.calls,1);
  assert.ok(document.querySelector('.hotbar-note-actions #copy-block-link svg'));assert.ok(document.querySelector('.hotbar-note-actions #trash-current svg'));
  h.source.setAttribute('aria-pressed','true');assert.equal(document.querySelector('.hotbar-pins [data-edit=bold]')!.getAttribute('aria-pressed'),'true');
  h.ui.show();document.querySelector<HTMLElement>('#toolbox-customize')!.click();
  document.querySelector<HTMLElement>('[data-custom-action="italic:earlier"]')!.click();
  assert.deepEqual(JSON.parse(localStorage.getItem(toolboxKey)!).pins.slice(0,2),['italic','bold']);
  assert.equal((document.activeElement as HTMLElement).dataset.customAction,'italic:later');
  document.querySelector<HTMLElement>('[data-custom-action="bold:unpin"]')!.click();assert.equal(document.querySelector('#formatting-tools [data-edit=bold]'),h.source);
  h.source.click();assert.equal(h.calls,2);document.querySelector<HTMLElement>('#toolbox-reset')!.click();
  assert.equal(document.querySelector('.hotbar-pins [data-edit=bold]'),h.source);assert.equal(JSON.parse(localStorage.getItem(toolboxKey)!).visible,true);
  assert.ok(document.querySelector('.hotbar-note-actions #copy-block-link svg'));
 }finally{h.close();}
});
test('search and execution use existing disabled state, restore focus on close and reject shortcuts inside another modal',()=>{
 const h=setup();try{
  document.querySelector<HTMLElement>('#toolbox-toggle')!.focus();h.ui.show();const input=document.querySelector<HTMLInputElement>('#toolbox-search')!;
  input.value='Bold';input.dispatchEvent(new window.Event('input'));assert.equal(document.querySelectorAll('.toolbox-row').length,1);
  h.source.disabled=true;input.dispatchEvent(new window.Event('input'));assert.equal(document.querySelector<HTMLButtonElement>('.toolbox-run')!.disabled,true);
  h.source.disabled=false;input.dispatchEvent(new window.Event('input'));document.querySelector<HTMLElement>('.toolbox-run')!.click();assert.equal(h.calls,1);
  assert.equal(document.querySelector<HTMLDialogElement>('#toolbox-dialog')!.open,false);
  const other=document.createElement('dialog');other.open=true;document.body.append(other);document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'P',ctrlKey:true,shiftKey:true,bubbles:true}));assert.equal(document.querySelector<HTMLDialogElement>('#toolbox-dialog')!.open,false);
 }finally{h.close();}
});
test('search arrows skip unavailable tools and Enter executes only one unambiguous query match',()=>{
 const h=setup();try{
  h.ui.show();const input=document.querySelector<HTMLInputElement>('#toolbox-search')!;
  const key=(name:string,flags={})=>document.activeElement!.dispatchEvent(new window.KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true,...flags}));
  input.focus();key('Enter');assert.equal(h.calls,0);
  h.source.disabled=true;key('ArrowDown');assert.equal(document.activeElement!.closest('[data-tool]')!.getAttribute('data-tool'),'italic');
  key('ArrowUp');assert.equal(document.activeElement,input);
  input.value='Bold';input.dispatchEvent(new window.Event('input'));key('Enter');assert.equal(h.calls,0);
  h.source.disabled=false;input.dispatchEvent(new window.Event('input'));
  for(const flags of [{isComposing:true},{repeat:true},{ctrlKey:true},{shiftKey:true}])key('Enter',flags);
  assert.equal(h.calls,0);key('Enter');assert.equal(h.calls,1);assert.equal(document.querySelector<HTMLDialogElement>('#toolbox-dialog')!.open,false);
 }finally{h.close();}
});
test('unpin retains adjacent keyboard focus and the final removal returns to customization',()=>{
 const h=setup();try{
  h.ui.show();document.querySelector<HTMLElement>('#toolbox-customize')!.click();
  const unpin=(id:string)=>{const b=document.querySelector<HTMLButtonElement>(`[data-custom-action="${id}:unpin"]`)!;b.focus();b.click();};
  unpin('bold');assert.equal((document.activeElement as HTMLElement).dataset.customAction,'italic:unpin');
  unpin('ai-formatting');assert.equal((document.activeElement as HTMLElement).dataset.customAction,'paragraph-appearance:unpin');
  unpin('italic');unpin('paragraph-appearance');assert.equal(document.activeElement!.id,'toolbox-customize');
  assert.match(document.querySelector('#toolbox-pinned-list')!.textContent!,/No tools pinned/);
 }finally{h.close();}
});
