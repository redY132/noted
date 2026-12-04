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

test('case and whole-word search preserve exact Unicode offsets without substring noise',()=>{
 const text='🦉 art Art artist cart art_ art2 arté art\u0301 (art) a+b A+B';
 const pages=[{label:'One',text}];
 assert.deepEqual(findBookText(pages,'art',{wholeWord:true}).matches.map(m=>m.quote),['art','Art','art']);
 assert.deepEqual(findBookText(pages,'art',{wholeWord:true,matchCase:true}).matches.map(m=>m.start),[text.indexOf('art'),text.indexOf('(art)')+1]);
 assert.equal(findBookText(pages,'a+b',{matchCase:true}).matches.length,1);
 assert.equal(findBookText(pages,'a+b').matches.length,2);
 const unicode='中文 éé é e\u0301 𐐀word word';
 assert.equal(findBookText([{label:'One',text:unicode}],'é',{wholeWord:true}).matches.length,1);
 assert.equal(findBookText([{label:'One',text:unicode}],'e',{wholeWord:true}).matches.length,0);
 assert.equal(findBookText([{label:'One',text:unicode}],'word',{wholeWord:true}).matches[0].start,unicode.lastIndexOf('word'));
 for(const match of findBookText(pages,'art',{wholeWord:true}).matches)assert.equal(text.slice(match.start,match.end),match.quote);
});

test('filter changes rerun search without navigation, retain query, and reset on a new source',async()=>{
 const dom=new JSDOM('<div id="host"></div>'),host=dom.window.document.querySelector<HTMLElement>('#host')!;let calls=0;
 const ui=initializeBookFind(host,{clear(){},async open(){calls++;return true;}});
 const input=host.querySelector<HTMLInputElement>('[data-reading-find-query]')!,caseBox=host.querySelector<HTMLInputElement>('[data-reading-find-case]')!,wordBox=host.querySelector<HTMLInputElement>('[data-reading-find-word]')!;
 const flush=async()=>{input.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(r=>setTimeout(r,0));};
 try{
  ui.setPages([{label:'One',text:'art Art artist'}]);input.value='art';input.dispatchEvent(new dom.window.Event('input'));await flush();assert.equal(host.querySelectorAll('option').length,3);
  caseBox.checked=true;caseBox.dispatchEvent(new dom.window.Event('change'));assert.equal(calls,1);assert.equal(input.value,'art');await flush();assert.equal(host.querySelectorAll('option').length,2);
  wordBox.checked=true;wordBox.dispatchEvent(new dom.window.Event('change'));await flush();assert.equal(host.querySelectorAll('option').length,1);
  ui.setPages([{label:'Other',text:'Art'}]);assert.equal(input.value,'');assert.equal(caseBox.checked,false);assert.equal(wordBox.checked,false);
 }finally{ui.reset();dom.window.close();}
});

test('changed PDF search filters abort pending search and discard stale results',async()=>{
 const dom=new JSDOM('<div id="host"></div>'),host=dom.window.document.querySelector<HTMLElement>('#host')!;
 const ui=initializeBookFind(host,{clear(){},async open(){return true;}});let oldSignal:AbortSignal|undefined,release:((v:any)=>void)|undefined;const seen:unknown[]=[];
 try{
  ui.setPdf(1,async(_q,_range,signal,_progress,options)=>{seen.push(options);if(seen.length===1){oldSignal=signal;return new Promise(r=>release=r);}return{matches:[],limited:false,moreMatches:false,coverage:'New search'};});
  const input=host.querySelector<HTMLInputElement>('[data-reading-find-query]')!;input.value='Art';input.dispatchEvent(new dom.window.Event('input'));input.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter'}));await new Promise(r=>setTimeout(r,0));
  const box=host.querySelector<HTMLInputElement>('[data-reading-find-case]')!;box.checked=true;box.dispatchEvent(new dom.window.Event('change'));assert.equal(oldSignal?.aborted,true);input.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter'}));await new Promise(r=>setTimeout(r,0));
  release?.({matches:[{chapter:1,start:0,end:3,quote:'Art',title:'Old',context:'Old result'}],limited:false,moreMatches:false,coverage:'Old search'});await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(seen,[{matchCase:false,wholeWord:false},{matchCase:true,wholeWord:false}]);assert.equal(host.querySelectorAll('option').length,0);assert.equal(host.querySelector('[data-reading-find-coverage]')!.textContent,'New search');
 }finally{ui.reset();dom.window.close();}
});

test('blocked result navigation explains recovery and permits retry',async()=>{
 const dom=new JSDOM('<div id="host"></div>'),host=dom.window.document.querySelector<HTMLElement>('#host')!;let allowed=false;
 const ui=initializeBookFind(host,{clear(){},async open(){return allowed;}});
 try{ui.setPages([{label:'One',text:'target'}]);const input=host.querySelector<HTMLInputElement>('input')!;input.value='target';input.dispatchEvent(new dom.window.Event('input'));input.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter'}));await new Promise(r=>setTimeout(r,0));
  assert.match(host.querySelector('[data-reading-find-status]')!.textContent!,/Save or cancel/);allowed=true;host.querySelector<HTMLButtonElement>('[data-reading-find-open]')!.click();await new Promise(r=>setTimeout(r,0));assert.match(host.querySelector('[data-reading-find-status]')!.textContent!,/Result 1 of 1/);
 }finally{ui.reset();dom.window.close();}
});

test('scan cutoff is not a whole-word boundary inside the original source',()=>{
 for(const suffix of ['x','2','_','\u0301','𐐀']){
  const text=' '.repeat(MAX_BOOK_SCAN-3)+'art'+suffix;
  const result=findBookText([{label:'Long',text}],'art',{wholeWord:true});assert.equal(result.matches.length,0);assert.equal(result.limited,true);
 }
 const result=findBookText([{label:'Long',text:' '.repeat(MAX_BOOK_SCAN-3)+'art.'}],'art',{wholeWord:true});assert.equal(result.matches.length,1);assert.equal(result.limited,true);
});
