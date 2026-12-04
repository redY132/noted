import test from 'node:test';import assert from 'node:assert/strict';
import {searchPdfText,PDF_SEARCH_UNITS,type PdfSearchReader} from './reading-pdf-search.ts';
test('PDF range search retains exact repeated occurrences and discloses textless pages',async()=>{
 let closed=0;const result=await searchPdfText(async()=>({count:5,page:async n=>({label:`Page ${n}`,text:n===3?'':n===2?'Same Same':'Same'}),destroy:async()=>{closed++;}}),'Same',{from:2,to:4,total:5},new AbortController().signal);
 assert.deepEqual(result.matches.map(m=>[m.chapter,m.start]),[[2,0],[2,5],[4,0]]);assert.match(result.matches[0].pageDigest!,/^[a-f0-9]{64}$/);assert.equal(result.matches[0].pageDigest,result.matches[1].pageDigest);assert.equal(closed,1);assert.match(result.coverage,/Completed pages 2-4/);assert.match(result.coverage,/1 pages had no extracted text/);assert.match(result.coverage,/Only this range/);
});
test('invalid ranges and canceled queued searches do not open a worker',async()=>{
 let opened=0;const open=async()=>{opened++;throw Error('must not open');};await assert.rejects(searchPdfText(open,'query',{from:1,to:26,total:30},new AbortController().signal),/25/);
 const cancel=new AbortController();cancel.abort();await assert.rejects(searchPdfText(open,'query',{from:1,to:1,total:1},cancel.signal),{name:'AbortError'});assert.equal(opened,0);
});
test('deadline preserves completed prefix and closes its owned reader',async()=>{
 let closed=0,aborted=false;const result=await searchPdfText(async signal=>({count:3,page:async n=>{if(n===1)return{label:'Page 1',text:'target'};return new Promise((_,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(new DOMException('stop','AbortError'));},{once:true}));},destroy:async()=>{closed++;}}),'target',{from:1,to:3,total:3},new AbortController().signal,()=>{},25);
 assert.equal(aborted,true);assert.equal(closed,1);assert.equal(result.matches.length,1);assert.equal(result.limited,true);assert.match(result.coverage,/Completed pages 1-1/);assert.match(result.coverage,/time limit/);
});
test('query cancellation is serialized behind teardown and never returns old results',async()=>{
 let entered!:()=>void,release!:()=>void;const ready=new Promise<void>(r=>entered=r),allowClose=new Promise<void>(r=>release=r),cancel=new AbortController();let secondOpened=false;
 const first=searchPdfText(async signal=>({count:1,page:async()=>{entered();return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('stop','AbortError')),{once:true}));},destroy:async()=>allowClose}),'old',{from:1,to:1,total:1},cancel.signal);
 const rejected=assert.rejects(first,{name:'AbortError'});await ready;cancel.abort();const next=searchPdfText(async()=>{secondOpened=true;return{count:1,page:async()=>({label:'Page 1',text:'new'}),destroy:async()=>{}};},'new',{from:1,to:1,total:1},new AbortController().signal);await new Promise(r=>setTimeout(r,0));assert.equal(secondOpened,false);release();await rejected;assert.equal((await next).matches[0].quote,'new');
});
test('text and result limits never pretend the rest of the document was searched',async()=>{
 let pages=0;const large=await searchPdfText(async()=>({count:3,page:async n=>{pages++;return{label:`Page ${n}`,text:n<3?'x'.repeat(PDF_SEARCH_UNITS/2):'target'};},destroy:async()=>{}}),'target',{from:1,to:3,total:3},new AbortController().signal);
 assert.equal(large.matches.length,0);assert.match(large.coverage,/Completed pages 1-2/);assert.match(large.coverage,/text limit/);assert.equal(pages,3);
 const capped=await searchPdfText(async()=>({count:3,page:async()=>({label:'Page 1',text:'target '.repeat(300)}),destroy:async()=>{}}),'target',{from:1,to:3,total:3},new AbortController().signal);assert.equal(capped.matches.length,200);assert.equal(capped.moreMatches,true);assert.match(capped.coverage,/200-result limit/);assert.match(capped.coverage,/No complete pages searched/);
});

test('PDF search applies case and word filters while retaining verified exact anchors',async()=>{
 const text='Art art artist arté (art)',open=async()=>({count:1,page:async()=>({label:'Page 1',text}),destroy:async()=>{}});
 const result=await searchPdfText(open,'art',{from:1,to:1,total:1},new AbortController().signal,()=>{},8000,{matchCase:true,wholeWord:true});
 assert.deepEqual(result.matches.map(m=>m.start),[4,21]);
 for(const match of result.matches){assert.equal(text.slice(match.start,match.end),match.quote);assert.match(match.pageDigest!,/^[a-f0-9]{64}$/);}
 assert.equal(result.limited,false);
});
