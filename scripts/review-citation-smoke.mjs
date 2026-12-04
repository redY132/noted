// Synthetic DOM integration test. PDF parsing/rendering are explicit test doubles.
// This is not a real browser or native app walkthrough.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {JSDOM} from 'jsdom';
const text='Generated PDF passage for detailed local annotations. ';
const fixture=JSON.parse(execFileSync(process.execPath,['scripts/create-reading-fixtures.mjs'],{encoding:'utf8'}));
const pdfBytes=new Uint8Array(readFileSync(fixture.pdf));
assert.equal(new TextDecoder().decode(pdfBytes.slice(0,5)),'%PDF-');
const hooks=registerHooks({resolve(specifier,context,next){
 if(specifier.endsWith('/reading-pdf')||specifier==='./reading-pdf')return {url:'synthetic:pdf',shortCircuit:true};
 if(specifier.startsWith('.')&&context.parentURL?.startsWith('file:')&&!/\.[a-z]+$/i.test(specifier)){const url=new URL(specifier+'.ts',context.parentURL);if(existsSync(fileURLToPath(url)))return next(url.href,context);}
 return next(specifier,context);
},load(url,context,next){
 if(url.endsWith('.css'))return {format:'module',source:'export default {};',shortCircuit:true};
 if(url==='synthetic:pdf')return {format:'module',source:`export async function openPdf(){return {count:1,page:async()=>({label:'Page 1',text:${JSON.stringify(text)}}),render:async()=>undefined,destroy:async()=>{}}}`,shortCircuit:true};
 return next(url,context);
}});
const dom=new JSDOM('<div id="host"></div>',{url:'http://localhost/'}),w=dom.window;
for(const key of ['window','document','DOMParser','localStorage','Node','NodeFilter','HTMLElement','HTMLInputElement','HTMLSelectElement','MutationObserver','Option'])Object.defineProperty(globalThis,key,{value:w[key],configurable:true});
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(value=''){this.returnValue=value;this.open=false;this.dispatchEvent(new w.Event('close'));};
const {readingAPI}=await import('../src/reading-api.ts'),{initializeReading}=await import('../src/reading-ui.ts');
const source={id:crypto.randomUUID(),title:'Synthetic review PDF',kind:'pdf',digest:'a'.repeat(64),revision:1,position:1,annotations:[]};let store=structuredClone(source),saved=0,inserted=0,prepared=0,failBacklinks=false;
readingAPI.list=async()=>[{...store,copyPresent:true}];readingAPI.load=async()=>structuredClone(store);readingAPI.bytes=async()=>pdfBytes;readingAPI.save=async value=>{if(failBacklinks&&value.annotations.some(a=>a.citations.length)){failBacklinks=false;throw Error('Synthetic backlink save failure');}saved++;store={...structuredClone(value),revision:value.revision+1};return structuredClone(store);};
let blockNextLoad=false,releaseLoad;const loadSource=readingAPI.load;readingAPI.load=async()=>{if(blockNextLoad){blockNextLoad=false;await new Promise(resolve=>releaseLoad=resolve);}return loadSource();};
let destination='Synthetic destination',applyError=false;
const host=document.querySelector('#host'),ui=initializeReading(host,{focusEditor(){},openNote:async()=>{},refresh:async()=>{},insert:async()=>{if(process.env.NOTED_REVIEW_BASELINE){inserted++;return 'synthetic-note';}throw Error('Legacy immediate insert must not run');},prepareBatch(s,ids){prepared++;const preparedTitle=destination;return{destinationId:'synthetic-note',destinationTitle:destination,placement:'Quoted blocks at the end of the note.',annotations:ids.map(id=>s.annotations.find(a=>a.id===id)),existingIds:inserted?ids:[],assertCurrent:()=>{if(destination!==preparedTitle)throw Error('The destination note changed. Review again.');},apply:async()=>{if(applyError)throw Error('The destination note changed. Review again.');if(!inserted)inserted++;return 'synthetic-note';}};}});
const $=s=>host.querySelector(s),button=name=>[...host.querySelectorAll('button')].find(b=>b.textContent===name),checks=[];
async function until(fn){for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw Error('Timed out: '+fn);}
function check(name,value){assert.ok(value,name);checks.push(name);}
async function openReview(){button('Review citation').click();await until(()=>$('.reading-citation-review').open);}
try{
 ui.open(source.id);await until(()=>$('[data-reading-passage]').textContent===text);
 const range=document.createRange();range.setStart($('[data-reading-passage]').firstChild,10);range.setEnd($('[data-reading-passage]').firstChild,21);w.getSelection().addRange(range);$('[data-reading-highlight]').click();await until(()=>$('[data-reading-quote]').textContent==='PDF passage');
 $('[data-reading-comment]').value='Synthetic retrieval comment';$('[data-reading-comment]').dispatchEvent(new w.Event('input'));$('[data-reading-save]').click();await until(()=>$('[data-reading-annotation]'));
 check('Synthetic PDF passage annotation saved by actual reader UI',store.annotations[0].quote==='PDF passage'&&store.annotations[0].comment==='Synthetic retrieval comment');
 const companion=document.createRange();companion.setStart($('[data-reading-passage]').lastChild,5);companion.setEnd($('[data-reading-passage]').lastChild,13);w.getSelection().removeAllRanges();w.getSelection().addRange(companion);$('[data-reading-highlight]').click();await until(()=>$('[data-reading-quote]').textContent==='detailed');$('[data-reading-comment]').value='Synthetic retrieval companion';$('[data-reading-comment]').dispatchEvent(new w.Event('input'));$('[data-reading-save]').click();await until(()=>host.querySelectorAll('[data-reading-annotation]').length===2);
 $('[data-reading-annotation-filter]').value='retrieval';$('[data-reading-annotation-filter]').dispatchEvent(new w.Event('input'));check('Comment filter retrieves saved annotation',$('[data-reading-annotation]'));
 if(process.env.NOTED_REVIEW_BASELINE){button('Insert citation').click();await until(()=>inserted===1);check('Baseline immediately inserts without showing destination review',!$('.reading-citation-review').open&&prepared===0);console.log(JSON.stringify({baseline:true,checks,inserted,prepared},null,2));process.exitCode=0;}else {
 for(const box of host.querySelectorAll('[data-reading-pick]'))box.click();await openReview();check('Single citation names destination and previews quote before writing',$('[data-reading-group-destination]').textContent==='Destination: Synthetic destination'&&$('[data-reading-group-preview]').textContent.includes('PDF passage')&&inserted===0);
 const savesBefore=saved;$('[data-reading-group-cancel]').click();await until(()=>!$('.reading-citation-review').open);await new Promise(r=>setTimeout(r,10));check('Cancel changes neither note nor backlinks',inserted===0&&saved===savesBefore&&store.annotations[0].citations.length===0);check('Single review cancellation retains group selection',$('[data-reading-pick]').checked);
 await openReview();$('.reading-citation-review').close();await new Promise(r=>setTimeout(r,10));check('Escape-style dialog dismissal adds nothing',inserted===0&&saved===savesBefore);
 blockNextLoad=true;button('Review citation').click();await until(()=>!!releaseLoad);
 destination='Another synthetic note';releaseLoad();
 await until(()=>$('.reading-citation-review').open || $('[data-reading-status]').textContent.includes('destination note changed'));
 check('Switching notes while source validation is pending stops review before showing another note',!$('.reading-citation-review').open&&inserted===0&&saved===savesBefore);
 await openReview();check('A new review explicitly targets the newly opened note',$('[data-reading-group-destination]').textContent==='Destination: Another synthetic note');
 $('[data-reading-group-cancel]').click();await until(()=>!$('.reading-citation-review').open);await new Promise(r=>setTimeout(r,10));
 destination='Synthetic destination';
 applyError=true;await openReview();$('[data-reading-group-confirm]').click();await until(()=>$('[data-reading-status]').textContent.includes('destination note changed'));check('Changed destination refuses insertion',inserted===0&&store.annotations[0].citations.length===0);applyError=false;
 failBacklinks=true;await openReview();$('[data-reading-group-confirm]').click();await until(()=>$('[data-reading-status]').textContent.includes('backlinks could not'));check('Partial save reports retry without duplicating note',inserted===1&&store.annotations[0].citations.length===0);
 await openReview();check('Retry preview identifies the existing link',$('[data-reading-group-count]').textContent.includes('1 already linked'));$('[data-reading-group-confirm]').click();await until(()=>$('[data-reading-status]').textContent.startsWith('Reviewed citations'));check('Retry repairs backlink with no duplicate insertion',inserted===1&&store.annotations[0].citations[0]==='synthetic-note');check('Confirmed single removes only its own group selection',!$('[data-reading-pick]').checked&&host.querySelectorAll('[data-reading-pick]')[1].checked);
 ui.close();await until(()=>!$('.reading-dialog').open);ui.open(source.id,store.annotations[0].id);await until(()=>$('[data-reading-status]').textContent==='Opened the cited passage.');check('Exact source and annotation reopen the cited quote',$('[data-reading-quote]').textContent==='PDF passage');
 console.log(JSON.stringify({passed:true,syntheticOnly:true,pdfParser:'test double, not rendering certification',checks,prepared},null,2));
 }
}finally{ui.destroy();await new Promise(r=>setTimeout(r,10));dom.window.close();hooks.deregister();}
