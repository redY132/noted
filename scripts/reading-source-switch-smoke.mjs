// Reader UI integration against real generated EPUB bytes, synthetic save and load timing.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,rmSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {JSDOM} from 'jsdom';

const hooks=registerHooks({resolve(specifier,context,next){
 if(specifier.startsWith('.')&&context.parentURL?.startsWith('file:')&&!/\.[a-z]+$/i.test(specifier)){
  const url=new URL(specifier+'.ts',context.parentURL);
  if(existsSync(fileURLToPath(url)))return next(url.href,context);
 }
 return next(specifier,context);
},load(url,context,next){return url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context);}});
const dom=new JSDOM('<main></main>',{url:'http://localhost/'}),w=dom.window;
for(const k of ['window','document','DOMParser','localStorage','Node','NodeFilter','HTMLElement','HTMLInputElement','HTMLSelectElement','MutationObserver','Option'])Object.defineProperty(globalThis,k,{value:w[k],configurable:true});
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
w.Range.prototype.getBoundingClientRect=function(){return new w.DOMRect(0,16,8,20);};
const {readingAPI}=await import('../src/reading-api.ts');
const {initializeReading}=await import('../src/reading-ui.ts');
const {readEpub}=await import('../src/reading-epub.ts');
const {anchoredAnnotation,readingDigest}=await import('../src/reading-model.ts');
const fixture=JSON.parse(execFileSync(process.execPath,['scripts/create-reading-fixtures.mjs'],{encoding:'utf8'}));
const bytes=new Uint8Array(readFileSync(fixture.epub));rmSync(fixture.root,{recursive:true});
const digest=await readingDigest(bytes), passageText=readEpub(bytes)[0].text;
const seed=title=>({id:crypto.randomUUID(),title,kind:'epub',digest,revision:1,position:1,annotations:[{...anchoredAnnotation(1,passageText,0,14),comment:title+' annotation'}]});
const A=seed('Source A'),B=seed('Source B'),C=seed('Source C'), records=new Map([A,B,C].map(s=>[s.id,s]));
let saves=0,holdId=null,holdBytesId=null,failedId=null,missingId=null,release,releaseBytes;
readingAPI.list=async()=>[...records.values()].map(s=>({...s,copyPresent:s.id!==missingId}));
readingAPI.load=async id=>{if(id===holdId){holdId=null;await new Promise(r=>release=r);}
 if(id===failedId)throw Error('Source metadata is unavailable.');return structuredClone(records.get(id));};
readingAPI.bytes=async id=>{if(id===holdBytesId){holdBytesId=null;await new Promise(r=>releaseBytes=r);}
 if(id===missingId)throw Error('Source copy missing. Repair with the identical original.');return bytes;};
readingAPI.save=async s=>{saves++;return structuredClone(s);};
const host=document.querySelector('main'),$=s=>host.querySelector(s),ui=initializeReading(host,{focusEditor(){},openNote:async()=>{},refresh:async()=>{},insert:async()=>{throw Error('Unexpected insertion');}});
const status=()=> $('[data-reading-status]').textContent, grid=()=>$('.reading-grid'), picker=$('[data-reading-sources]'), details=$('.reading-library');
const select=s=>{details.open=true;picker.value=s.id;picker.dispatchEvent(new w.Event('change'));};
const texts=()=> $('[data-reading-annotations]').textContent;
const delay=(ms=0)=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){for(let n=0;n<100;n++){if(fn())return;await delay(10);}throw Error('Timed out: '+label+' / '+status());}
const checks=[];
function verify(name,condition){assert.ok(condition,name);checks.push(name);}
try{
 ui.open(A.id);await until(()=>status().startsWith('Select passage text'),'first source');
 verify('Returning to Source A shows its saved annotation',texts().includes('Source A annotation'));
 holdId=B.id;failedId=B.id;select(B);await until(()=>release,'delayed metadata');
 if(process.env.NOTED_SWITCH_BASELINE){
  verify('Before: the previous source’s passage and annotation actions are still visible during a switch',!grid().hidden&&texts().includes('Source A annotation')&&$('[data-reading-passage]').textContent===passageText);
  release();await until(()=>status().includes('metadata is unavailable'),'failed metadata');
  verify('Before: a failed switch still leaves the previous source’s annotations visible under the new selection',picker.value===B.id&&!grid().hidden&&texts().includes('Source A annotation'));
 }else{
  verify('Pending metadata does not expose the previous source’s passage or actions',grid().hidden&&!texts().includes('Source A annotation')&&!$('[data-reading-passage]').textContent&&details.open);
  release();await until(()=>status().includes('metadata is unavailable'),'failed metadata');
  verify('Failed metadata leaves the reader blank and the library usable',grid().hidden&&details.open&&!picker.disabled&&picker.value==='');
  release=null;holdId=B.id;select(B);await until(()=>release,'second delayed metadata');
  select(C);await until(()=>status().startsWith('Select passage text'),'new source while metadata pending');
  release();await delay(30);
  verify('A late failure from B does not overwrite the current source or status',picker.value===C.id&&!grid().hidden&&texts().includes('Source C annotation')&&status().startsWith('Select passage text'));
  failedId=null;holdBytesId=B.id;select(B);await until(()=>releaseBytes,'delayed bytes');
  verify('Pending document copy keeps the reader hidden',grid().hidden&&!texts().includes('Source A annotation'));
  select(C);await until(()=>status().startsWith('Select passage text'),'new source while bytes pending');
  releaseBytes();await delay(30);
  verify('A late return from B does not replace C',picker.value===C.id&&!grid().hidden&&texts().includes('Source C annotation')&&!texts().includes('Source B annotation'));
  missingId=B.id;select(B);await until(()=>status().includes('copy missing'),'missing document');
  verify('Missing document preserves only B’s annotations and keeps Repair available',details.open&&!grid().hidden&&texts().includes('Source B annotation')&&!texts().includes('Source C annotation')&&!$('[data-reading-repair]').disabled&&$('.reading-surface').hidden);
  missingId=null;select(A);await until(()=>status().startsWith('Select passage text'),'recover first source');
  verify('Choosing A again restores the passage and its own annotation without any saves',!grid().hidden&&!$('.reading-surface').hidden&&texts().includes('Source A annotation')&&$('[data-reading-passage]').textContent===passageText&&saves===0);
 }
 console.log(JSON.stringify({syntheticOnly:true,realEpubParser:true,checks,saves},null,2));
}finally{ui.destroy();await delay();dom.window.close();hooks.deregister();}
