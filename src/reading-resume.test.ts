import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {capturePassagePoint,restorePassagePoint,loadResume,saveResume,resumeKey,readingResumeKey} from './reading-resume.ts';
const id='00000000-0000-4000-8000-000000000001',digest='a'.repeat(64);
test('resume identity includes immutable bytes and spine number, not repeated titles or text',()=>{
 const values=new Map<string,string>(),storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
 const key=resumeKey(id,digest,4);assert.equal(saveResume(storage,key,{offset:35,top:-4}),true);
 assert.deepEqual(loadResume(storage,key,100),{offset:35,top:-4});assert.equal(loadResume(storage,resumeKey(id,digest,2),100),null);assert.equal(loadResume(storage,resumeKey(id,'b'.repeat(64),4),100),null);
 assert.equal(loadResume(storage,key,35),null);assert.equal(saveResume(storage,key,{offset:Infinity,top:0}),false);
 for(let chapter=1;chapter<=150;chapter++)saveResume(storage,resumeKey(id,digest,chapter),{offset:0,top:16});
 assert.equal(JSON.parse(values.get(readingResumeKey)!).length,128);assert.equal(loadResume(storage,resumeKey(id,digest,1),10),null);
});
test('unavailable and malformed device storage do not prevent chapter reading',()=>{
 assert.equal(loadResume({getItem(){throw Error('blocked');}},resumeKey(id,digest,1),100),null);
 assert.equal(saveResume({getItem:()=>'{broken',setItem(){throw Error('quota');}},resumeKey(id,digest,1),{offset:0,top:16}),false);
 assert.equal(loadResume({getItem:()=>JSON.stringify([{key:resumeKey(id,digest,1),point:{offset:3,top:5000}}])},resumeKey(id,digest,1),100),null);
});
test('resume captures a visible character across marked repeated text and restores it after reflow without changing selection',()=>{
 const dom=new JSDOM('<div id="passage">Repeated passage. <mark>Repeated passage.</mark> More generated text for reading.</div>'),doc=dom.window.document,passage=doc.querySelector<HTMLElement>('#passage')!,text=passage.textContent!;
 let columns=10;passage.scrollTop=80;passage.getBoundingClientRect=()=>new dom.window.DOMRect(0,0,300,100);
 dom.window.Range.prototype.getBoundingClientRect=function(){let index=this.startOffset;const walk=doc.createTreeWalker(passage,4);let node;while((node=walk.nextNode())&&node!==this.startContainer)index+=node.textContent?.length??0;return new dom.window.DOMRect(0,16+Math.floor(index/columns)*20-passage.scrollTop,8,20);};
 try{
  const selected=doc.createRange();selected.selectNodeContents(passage.querySelector('mark')!);dom.window.getSelection()!.addRange(selected);
  const point=capturePassagePoint(passage,text)!;assert.deepEqual(point,{offset:30,top:-4});columns=5;passage.scrollTop=0;
  assert.equal(restorePassagePoint(passage,text,point),true);assert.equal(passage.scrollTop,140);assert.equal(dom.window.getSelection()!.toString(),'Repeated passage.');
  assert.equal(capturePassagePoint(passage,'mismatched source'),null);assert.equal(restorePassagePoint(passage,text,{offset:999,top:0}),false);
 }finally{dom.window.close();}
});
