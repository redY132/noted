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
const A=seed('Source A'),B=seed('Source B'), records=new Map([A,B].map(s=>[s.id,s]));
let repairs=[],saves=0,holdId=null,missingId=null,release;
readingAPI.list=async()=>[...records.values()].map(s=>({...s,copyPresent:s.id!==missingId}));
readingAPI.load=async id=>{if(id===holdId){holdId=null;await new Promise(r=>release=r);}
return structuredClone(records.get(id));};
readingAPI.bytes=async id=>{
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
const repair=$('[data-reading-repair]'), passage=$('[data-reading-passage]'), close=$('[data-reading-close]');
readingAPI.repair=async(id,supplied)=>{
 repairs.push(id);
 if(await readingDigest(supplied)!==records.get(id).digest)throw Error('Repair requires the byte-identical original.');
 if(id===missingId)missingId=null;
};
function file(arrayBuffer){
 Object.defineProperty(repair,'files',{configurable:true,value:[{name:'generated.epub',size:bytes.length,arrayBuffer}]});
 repair.dispatchEvent(new w.Event('change'));
}
const ready=()=>status().startsWith('Select passage text');
try{
 ui.open();await until(()=>status().startsWith('Choose a source'),'initial library');
 picker.focus();select(A);await until(ready,'choose A');
 if(process.env.NOTED_REPAIR_BASELINE){
   verify('Before: the focused picker was collapsed underneath keyboard focus',!details.open&&document.activeElement===picker);
 }else{
   verify('Selecting with the picker moves focus to the visible passage',!details.open&&document.activeElement===passage);
   holdId=B.id;picker.focus();select(B);await until(()=>release,'wait for B');close.focus();release();await until(ready,'choose B');
   verify('A late successful switch does not steal focus from Close',document.activeElement===close);
 }
 missingId=A.id;picker.focus();select(A);await until(()=>status().includes('copy missing'),'missing A');
 if(!process.env.NOTED_REPAIR_BASELINE){
   verify('Missing source keeps the focused picker and Repair visible',details.open&&document.activeElement===picker&&!repair.disabled);
   repair.focus();file(async()=>new Uint8Array([...bytes,0]).buffer);
   await until(()=>status().includes('byte-identical'),'wrong file');
   verify('Different bytes leave the saved annotation and repair controls intact',details.open&&texts().includes('Source A annotation')&&$('.reading-surface').hidden);
 }
 let releaseFile;
 repair.focus();file(()=>new Promise(resolve=>releaseFile=resolve));await until(()=>releaseFile,'read pending');
 close.focus();select(B);await until(ready,'choose a different source');
 repairs=[];
 releaseFile(bytes.buffer);await delay(60);
 if(process.env.NOTED_REPAIR_BASELINE){
   verify('Before: a late repair was sent to the newly selected source',repairs.length===1&&repairs[0]===B.id);
 }else{
   verify('Late file read does not repair or change the new source',repairs.length===0&&picker.value===B.id&&texts().includes('Source B annotation')&&ready()&&document.activeElement===close);
   picker.focus();select(A);await until(()=>status().includes('copy missing'),'return to A');
   repair.focus();file(async()=>bytes.buffer);await until(ready,'repair A');
   verify('Identical original repairs only A and restores its saved annotation',repairs.length===1&&repairs[0]===A.id&&texts().includes('Source A annotation')&&passage.textContent===passageText&&saves===0);
   verify('Repair returns focus to the restored passage',!details.open&&document.activeElement===passage);
 }
 console.log(JSON.stringify({syntheticOnly:true,realEpubParser:true,checks,saves},null,2));
}finally{ui.destroy();await delay();dom.window.close();hooks.deregister();}
