import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { initializeStudy } from './study-ui.ts';
import { readSchedule } from './study-model.ts';
import type { Note, NoteSummary } from './model.ts';

const sleep = () => new Promise(resolve => setTimeout(resolve,0));
async function until(fn:()=>boolean) { for(let i=0;i<150;i++){if(fn())return;await sleep();} assert.ok(fn(),'UI did not settle'); }
function fixture(id:string,title:string,text:string): Note {
  return {id,title,folderId:null,tags:[id],revision:1,revisionToken:'fixture',createdAt:'',updatedAt:'',formatVersion:1,presentation:{schemaId:'default'},content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]}};
}
function setup(delay?: (id: string) => Promise<void>) {
  const dom = new JSDOM('<button id="opener">Study notes</button><div id="host"></div><p id="editor" tabindex="0">Synthetic editor</p>',{url:'https://noted.invalid/'});
  const w = dom.window, doc = w.document;
  Object.assign(w.HTMLDialogElement.prototype, {showModal(this: HTMLDialogElement){this.open=true;}, close(this: HTMLDialogElement){this.open=false;this.dispatchEvent(new w.Event('close'));}});
  const $ = <T extends HTMLElement = HTMLElement>(s:string) => doc.querySelector<T>(s)!;
  const a=fixture('a','Queues','A queue is a collection that removes the oldest item first.');
  const b=fixture('b','Graphs','A tree is a connected graph with no cycles.');
  const c=fixture('c','Unselected note','Never load this note when testing marked notes.');
  const calls:string[] = [], opened:string[] = []; let day = new Date(2026,10,30,12), workspace = 'synthetic A';
  const ui = initializeStudy($('#host'),{workspace: async()=>workspace, notes:async():Promise<NoteSummary[]>=>[a,b,c].map(n=>({id:n.id,title:n.title,tags:n.tags,folderId:null,revision:1,createdAt:'',updatedAt:''})), load:async id=>{calls.push(id);await delay?.(id);return [a,b,c].find(n=>n.id===id)!;}, current:()=>a.id, open:async id=>{opened.push(id);return true;}, focusEditor:()=>$('#editor').focus(), now:()=>day});
  $('#opener').onclick=()=>void ui.show();
  return {dom,w,doc,$,calls,opened,show:ui.show,select:(id:string)=>$(`[data-study-pick="${id}"]`).click(),when:(d:Date)=>day=d,scope:(s:string)=>workspace=s,close:()=>w.close()};
}
test('refresher enrolls the open note, opens it, schedules tomorrow, survives reopen, and stays within the workspace', async()=>{
  const h=setup(),{$,doc,w}=h;
  try {
    $('#opener').focus(); await h.show();
    assert.equal($<HTMLInputElement>('[data-study-pick="a"]').checked,true);
    $('[data-study-add]').click();
    assert.match($('[data-study-due]').textContent!,/Queues/);
    assert.deepEqual(h.calls,[]);
    $('[data-study-due] button').click();
    await until(()=>!$('dialog').hasAttribute('open'));
    assert.deepEqual(h.opened,['a']); assert.equal(doc.activeElement,$('#editor'));
    await h.show(); [...$('[data-study-due]').querySelectorAll('button')].find(b=>b.textContent==='Remembered')!.click();
    assert.equal(readSchedule(w.localStorage,'synthetic A').a?.due,'2026-12-01');
    assert.match($('[data-study-upcoming]').textContent!,/Queues/);
    $('[data-study-close]').click(); h.when(new Date(2026,11,1,12)); await h.show();
    assert.match($('[data-study-due]').textContent!,/Queues/);
    $('[data-study-close]').click(); h.scope('synthetic B'); await h.show();
    assert.doesNotMatch($('[data-study-due]').textContent!,/Queues/);
  }finally{h.close();}
});
test('practice test uses only chosen notes, reveals citations, supports scoring and skip, and clears on close', async()=>{
  const h=setup(),{$,doc,w}=h;
  try{
    await h.show(); $('[data-study-mode="test"]').click(); h.select('b');
    $('[data-study-build]').click();
    await until(()=>$('[data-study-prompt]').textContent!.includes('collection'));
    assert.deepEqual(h.calls,['a','b']);
    assert.equal(doc.activeElement,$('[data-study-prompt]'));
    assert.equal($('[data-study-expected]').textContent,'');
    $('[data-study-reveal]').click(); assert.match($('[data-study-status]').textContent!, /Try an answer/);
    $<HTMLTextAreaElement>('[data-study-answer]').value='A queue';
    $('[data-study-reveal]').click();
    assert.match($('[data-study-match]').textContent!,/Matches/);
    assert.match($('[data-study-source]').textContent!,/Queues/);
    $('[data-study-correct]').click(); $('[data-study-skip]').click();
    assert.match($('[data-study-result]').textContent!,/1 of 2 correct.*1 skipped/);
    assert.match($('[data-study-results]').textContent!,/Graphs/);
    assert.equal(w.localStorage.length,0);
    $('[data-study-close]').click();
    assert.equal($('[data-study-results]').textContent,'');
    assert.equal($<HTMLTextAreaElement>('[data-study-answer]').value,'');
  }finally{h.close();}
});
test('closing an in-flight generation discards the late results and a reopened dialog stays empty',async()=>{
  let release!:()=>void;const wait=new Promise<void>(r=>release=r),h=setup(()=>wait),{$}=h;
  try{
    await h.show();$('[data-study-mode="test"]').click();$('[data-study-build]').click();
    await until(()=>h.calls.length===1);$('[data-study-close]').click();await h.show();
    release();await sleep();await sleep();
    assert.equal($('[data-study-prompt]').textContent,'');assert.ok($('[data-study-test]').hidden);
    assert.equal($('[data-study-mode="refresher"]').getAttribute('aria-pressed'),'true');
  }finally{h.close();}
});
test('rating the final due note with no selection moves focus to upcoming reviews', async()=>{
  const h=setup(),{$,doc}=h;
  try {
    await h.show();
    $('[data-study-add]').click();
    $('[data-study-clear]').click();
    assert.equal($<HTMLButtonElement>('[data-study-add]').disabled,true);
    const remembered=[...$('[data-study-due]').querySelectorAll('button')].find(b=>b.textContent==='Remembered')!;
    remembered.focus(); remembered.click();
    assert.match($('[data-study-status]').textContent!,/Queues comes back/);
    assert.equal(doc.activeElement,$('summary'));
  } finally {h.close();}
});
test('rating the first of two due notes and removing the final one keep focus in the refresher',async()=>{
  const h=setup(),{$,doc}=h;
  try{
    await h.show(); h.select('b'); $('[data-study-add]').click();
    const due=$('[data-study-due]');
    const find=(name:string)=>[...due.querySelectorAll('button')].find(b=>b.textContent===name)!;
    find('Remembered').focus(); find('Remembered').click();
    assert.equal(doc.activeElement,find('Open note'));
    assert.match(doc.activeElement!.closest('article')!.textContent!,/Queues/);
    find('Remove from refresher').focus(); find('Remove from refresher').click();
    assert.equal(doc.activeElement,$('summary'));
    const upcoming=$('[data-study-upcoming]');
    (upcoming.parentElement as HTMLDetailsElement).open=true;
    const remove=[...upcoming.querySelectorAll('button')].find(b=>b.textContent==='Remove from refresher')!;
    remove.focus(); remove.click();
    assert.equal(doc.activeElement,$('[data-study-search]'));
  }finally{h.close();}
});
