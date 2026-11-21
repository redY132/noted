import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {findBookText,initializeBookFind,selectBookMatch,MAX_BOOK_SCAN} from './reading-find.ts';
test('literal case-insensitive matches retain original UTF-16 offsets and repeated chapter identities',()=>{
 const text='İ 🦉 Repeat repeat. a+b a.b',pages=[{label:'Same',text},{label:'Same',text:'repeat'}],result=findBookText(pages,'repeat');
 assert.deepEqual(result.matches.map(m=>[m.chapter,m.start,m.quote]),[[1,text.indexOf('Repeat'),'Repeat'],[1,text.indexOf('repeat'),'repeat'],[2,0,'repeat']]);
 assert.equal(findBookText(pages,'a+b').matches.length,1);assert.equal(findBookText(pages,'a.b').matches[0].quote,'a.b');assert.equal(findBookText([{label:'Overlap',text:'aaaa'}],'aa').matches.length,2);
 const snippet=findBookText([{label:'Unicode',text:'🦉'.repeat(100)+'a target a'+'🦉'.repeat(100)}],'target').matches[0].context;assert.equal([...snippet].some(char=>char.length===1&&/[\uD800-\uDFFF]/.test(char)),false);
});
test('Enter immediately after typing flushes the pending search and opens the exact result',async()=>{
 const dom=new JSDOM('<div id="host"></div>'),host=dom.window.document.querySelector<HTMLElement>('#host')!;let opened=-1;
 const ui=initializeBookFind(host,{clear(){},async open(match){opened=match.start;return true;}});try{ui.setPages([{label:'One',text:'Prefix target target'}]);const input=host.querySelector<HTMLInputElement>('input')!;input.value='target';input.dispatchEvent(new dom.window.Event('input'));input.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}));assert.equal(opened,-1);input.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(resolve=>setTimeout(resolve,0));assert.equal(opened,7);assert.equal(host.querySelectorAll('option').length,2);}finally{ui.reset();dom.window.close();}
});
test('search is bounded and distinguishes a limited scan from no matches',()=>{
 const result=findBookText([{label:'Many',text:'target '.repeat(300)}],'target');assert.equal(result.matches.length,200);assert.equal(result.limited,true);
 assert.equal(findBookText([{label:'Long',text:'x'.repeat(MAX_BOOK_SCAN)+'target'}],'target').limited,true);assert.equal(findBookText([{label:'Empty',text:'words'}],'missing').limited,false);assert.equal(findBookText([], ' ').matches.length,0);assert.throws(()=>findBookText([], 'x'.repeat(201)),/200/);
});
test('exact selection crosses annotation spans without selecting the first repeated phrase',()=>{
 const dom=new JSDOM('<div id="passage">Same <mark>word</mark>. Same <span>word</span>.</div>'),passage=dom.window.document.querySelector<HTMLElement>('#passage')!,text=passage.textContent!,match=findBookText([{label:'One',text}],'Same word').matches[1];
 try{assert.equal(selectBookMatch(passage,text,match),true);assert.equal(dom.window.getSelection()!.toString(),'Same word');assert.equal(dom.window.getSelection()!.anchorOffset,2);assert.equal(selectBookMatch(passage,text,{...match,quote:'Changed'}),false);}finally{dom.window.close();}
});
test('find UI cancels pending navigation and typing never opens a result',async()=>{
 const dom=new JSDOM('<div id="host"></div>'),host=dom.window.document.querySelector<HTMLElement>('#host')!;let calls=0,release:(()=>void)|undefined,valid:(()=>boolean)|undefined;
 const ui=initializeBookFind(host,{clear(){},async open(_match,isValid){calls++;valid=isValid;await new Promise<void>(resolve=>release=resolve);return isValid();}});
 try{ui.setPages([{label:'Duplicate',text:'same same'}]);const input=host.querySelector<HTMLInputElement>('input')!;input.value='same';input.dispatchEvent(new dom.window.Event('input'));await new Promise(resolve=>setTimeout(resolve,180));assert.equal(calls,0);assert.equal(host.querySelectorAll('option').length,2);
  host.querySelector<HTMLButtonElement>('[data-reading-find-open]')!.click();assert.equal(calls,1);host.querySelector<HTMLButtonElement>('[data-reading-find-clear]')!.click();assert.equal(valid?.(),false);release?.();await new Promise(resolve=>setTimeout(resolve,0));assert.equal(host.querySelectorAll('option').length,0);assert.match(host.querySelector('[data-reading-find-status]')!.textContent!,/Type text/);
  input.value='same';input.dispatchEvent(new dom.window.Event('input'));ui.reset();await new Promise(resolve=>setTimeout(resolve,180));assert.equal(host.querySelectorAll('option').length,0);assert.equal(host.querySelector('details')!.hidden,true);
 }finally{ui.reset();dom.window.close();}
});
