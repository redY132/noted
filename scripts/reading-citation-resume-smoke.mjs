// Synthetic reader DOM integration. EPUB parser and citation encoding are real.
// Storage is an in-memory API double; geometry is deterministic, not browser layout.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSDOM} from 'jsdom';
import {zipSync,strToU8} from 'fflate';
registerHooks({resolve(specifier,context,next){
 if(specifier.startsWith('.')&&context.parentURL?.startsWith('file:')&&!/\.[a-z]+$/i.test(specifier)){const url=new URL(specifier+'.ts',context.parentURL);if(existsSync(fileURLToPath(url)))return next(url.href,context);}
 return next(specifier,context);
},load(url,context,next){return url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context);}});
const {readingAPI}=await import('../src/reading-api.ts'),{initializeReading}=await import('../src/reading-ui.ts');
const {readEpub}=await import('../src/reading-epub.ts'),{readingDigest,anchoredAnnotation,readingCitation}=await import('../src/reading-model.ts');
const {resumeKey,loadResume,capturePassagePoint,readingResumeKey}=await import('../src/reading-resume.ts');
const {noteLinkTarget}=await import('../src/note-links.ts');
const checks=[],stores=new Map(),copies=new Map(),writes=[];
const phrase='Shared repeated passage.';
const fixture=letter=>{
 const items=Array.from({length:7},(_,i)=>i+1);
 const files={'mimetype':'application/epub+zip','META-INF/container.xml':'<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>','book.opf':'<package><manifest>'+items.map(i=>'<item id="c'+i+'" href="c'+i+'.xhtml" media-type="application/xhtml+xml"/>').join('')+'</manifest><spine>'+items.map(i=>'<itemref idref="c'+i+'"/>').join('')+'</spine></package>'};
 for(const i of items)files['c'+i+'.xhtml']='<html><head><title>Chapter '+i+'</title></head><body><p>'+letter+' chapter '+i+' '+phrase+' '+('Opening words. '.repeat(32))+phrase+' '+('More generated text. '.repeat(70))+'</p></body></html>';
 return zipSync(Object.fromEntries(Object.entries(files).map(([p,s])=>[p,strToU8(s)])));
};
readingAPI.list=async()=>[...stores.values()].map(({id,title,kind,position})=>({id,title,kind,position,copyPresent:copies.has(id)}));
readingAPI.load=async id=>structuredClone(stores.get(id));
readingAPI.bytes=async id=>{if(!copies.has(id))throw Error('Source copy missing or damaged. Repair with the identical original file.');return copies.get(id);};
let rejectSave=false;
readingAPI.save=async s=>{if(rejectSave)throw Error('Synthetic save unavailable');assert.equal(s.revision,stores.get(s.id).revision);writes.push({id:s.id,position:s.position});const next={...structuredClone(s),revision:s.revision+1};stores.set(s.id,next);return structuredClone(next);};
const delay=(ms=0)=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){for(let n=0;n<150;n++){if(fn())return;await delay(10);}throw Error('Timed out: '+label);}
function record(label,act){act();checks.push(label);}
function setup(saved,columns=30){
 const dom=new JSDOM('<main><div id="editor"></div><div id="reader"></div></main>',{url:'http://localhost/'}),w=dom.window;
 for(const k of ['window','document','DOMParser','localStorage','Node','NodeFilter','HTMLElement','HTMLInputElement','HTMLSelectElement','MutationObserver','Option'])Object.defineProperty(globalThis,k,{value:w[k],configurable:true});
 if(saved)w.localStorage.setItem(readingResumeKey,saved);
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 const host=w.document.querySelector('#reader'),editor=w.document.querySelector('#editor'),$=s=>host.querySelector(s),ui=initializeReading(host,{focusEditor(){},openNote:async()=>{},refresh:async()=>{},insert:async()=>{throw Error('No editing expected');}});
 const passage=$('[data-reading-passage]'),page=()=>Number($('[data-reading-page]').value), status=()=> $('[data-reading-status]').textContent;
 passage.getBoundingClientRect=()=>new w.DOMRect(0,0,300,100);
 w.Range.prototype.getBoundingClientRect=function(){let at=this.startOffset;const walk=w.document.createTreeWalker(passage,4);let n;while((n=walk.nextNode())&&n!==this.startContainer)at+=n.textContent.length;return new w.DOMRect(0,16+Math.floor(at/columns)*20-passage.scrollTop,8,20);};
 return{dom,w,$,ui,passage,page,status,cache:()=>w.localStorage.getItem(readingResumeKey),point:()=>capturePassagePoint(passage,passage.textContent),
  async open(source){$('#open-reading').click();await until(()=>status().startsWith('Choose a source'),'library');const picker=$('[data-reading-sources]');picker.value=source.id;picker.dispatchEvent(new w.Event('change'));await until(()=>status().startsWith('Select passage text'),'source loaded');},
  async cite(source,anno){const link=w.document.createElement('a');link.href=readingCitation(source,anno).at(-1).content[0].marks[0].attrs.href;link.textContent='Source citation';editor.replaceChildren(link);link.onclick=e=>{e.preventDefault();const target=noteLinkTarget(link.href);assert.equal(target.kind,'note');ui.open(target.destination,target.blockId.slice(8));};link.click();await until(()=>!status().startsWith('Opening local source')&&$('.reading-dialog').open&&$('.reading-grid').hidden===false,'citation opened');},
  async go(n){const p=$('[data-reading-page]');p.value=String(n);p.dispatchEvent(new w.Event('change'));await until(()=>page()===n&&$('[data-reading-page-title]').textContent==='Chapter '+n,'chapter '+n);},
  async scroll(top){passage.scrollTop=top;passage.dispatchEvent(new w.Event('scroll'));await delay(210);},
  async close(){ $('[data-reading-close]').click();await until(()=>!$('.reading-dialog').open,'closed');await delay();},
  async shutdown(){ui.destroy();await delay();dom.window.close();}};
}
let h=setup();
async function seed(letter){
 const bytes=fixture(letter),digest=await readingDigest(bytes),pages=readEpub(bytes),text=pages[4].text,offset=text.lastIndexOf(phrase);
 assert.ok(offset>text.indexOf(phrase));
 const a=anchoredAnnotation(5,text,offset,offset+phrase.length);a.comment='Second occurrence, '+letter;
 const source={id:crypto.randomUUID(),title:'Generated Book '+letter,kind:'epub',digest,revision:1,position:1,annotations:[a]};
 stores.set(source.id,structuredClone(source));copies.set(source.id,bytes);return {source,a};
}
const A=await seed('A'),B=await seed('B');
const savedPoint=(book,n)=>loadResume(h.w.localStorage,resumeKey(book.source.id,book.source.digest,n),2000);
try{
 await h.open(A.source);await h.go(5);await h.scroll(230);const a5=savedPoint(A,5);assert.ok(a5.offset>0);await h.go(7);await h.scroll(347);const a7=savedPoint(A,7);assert.ok(a7.offset>0);await h.close();
 await h.open(B.source);await h.go(6);await h.scroll(176);const b6=savedPoint(B,6);assert.ok(b6.offset>0);await h.close();
 let before=structuredClone([...stores.values()]),beforeWrites=writes.length;
 await h.cite(A.source,A.a);await until(()=>h.status().startsWith('Opened the cited passage'),'exact cited passage');
 record('Citation reveals the second repeated phrase at its known offset',()=>{const m=h.$('[data-reading-passage] mark.reading-selected');assert.equal(m.previousSibling.textContent.length,A.a.start);assert.equal(m.textContent,A.a.quote);assert.equal(h.$('[data-reading-comment]').value,A.a.comment);assert.equal(h.page(),5);});
 if(process.env.NOTED_RESUME_BASELINE){
  record('Baseline overwrites chapter 7 on citation open before user scroll',()=>assert.deepEqual(writes.slice(beforeWrites),[{id:A.source.id,position:5}]));
  await h.scroll(290);await h.close();const cache=h.cache();await h.shutdown();h=setup(cache);
  await h.open(A.source);record('Baseline ordinary open after reconstruction resumes the cited chapter 5',()=>assert.equal(h.page(),5));
 }else{
  record('Opening citation does not write a chapter or change either stored source',()=>{assert.equal(writes.length,beforeWrites);assert.deepEqual([...stores.values()],before);});
  await h.scroll(291);await h.close();
  record('Debounced scrolling and closing citation preserve both original EPUB offsets',()=>{assert.deepEqual(savedPoint(A,5),a5);assert.deepEqual(savedPoint(A,7),a7);});
  await h.cite(B.source,B.a);await until(()=>h.status().startsWith('Opened the cited passage'),'other book citation');await h.scroll(274);await h.close();
  record('Cross-book citation changes neither book and does not create a new B chapter-5 offset',()=>{assert.deepEqual([...stores.values()],before);assert.deepEqual(savedPoint(B,6),b6);assert.equal(savedPoint(B,5),null);});
  const cache=h.cache();await h.shutdown();h=setup(cache,20);
  await h.open(A.source);record('Ordinary open after reader reconstruction returns chapter 7 at the exact saved character and inset',()=>{assert.equal(h.page(),7);const {offset,top}=a7;const r=h.w.document.createRange(),p=h.passage.firstChild;r.setStart(p,offset);r.setEnd(p,offset+1);assert.equal(r.getBoundingClientRect().top,top);});
  await h.close();
  await h.cite(A.source,A.a);await until(()=>h.status().startsWith('Opened the cited passage'),'citation again');
  rejectSave=true;
  const next=h.$('[data-reading-prev]');next.click();await until(()=>h.status().includes('Synthetic save unavailable'),'failed ordinary navigation');
  await h.scroll(201);
  record('Failed navigation keeps citation preview active and the original resume intact',()=>{assert.equal(h.$('[data-reading-citation-preview]').hidden,false);assert.deepEqual([...stores.values()],before);assert.deepEqual(savedPoint(A,5),a5);});
  rejectSave=false;await h.go(4);await h.scroll(222);
  record('Explicit chapter navigation exits preview and still saves ordinary chapter and scroll progress',()=>{assert.equal(stores.get(A.source.id).position,4);assert.ok(savedPoint(A,4).offset>0);assert.equal(h.$('[data-reading-citation-preview]').hidden,true);});
  await h.go(5);await h.scroll(535);const same=savedPoint(A,5);await h.close();
  await h.cite(A.source,A.a);await until(()=>h.status().startsWith('Opened the cited passage'),'same-chapter citation');await h.scroll(270);await h.close();
  record('Citation within the saved chapter also preserves its different text offset',()=>{assert.equal(stores.get(A.source.id).position,5);assert.deepEqual(savedPoint(A,5),same);});
  before=structuredClone([...stores.values()]);beforeWrites=writes.length;
  const missing=structuredClone(A.a);missing.id=crypto.randomUUID();
  await h.cite(A.source,missing);await until(()=>h.status().includes('no longer available'),'missing annotation');await h.close();
  const deleted=structuredClone(A.a);deleted.id=crypto.randomUUID();deleted.deleted=true;
  const moved=structuredClone(A.a);moved.id=crypto.randomUUID();moved.start++;moved.end++;
  stores.get(A.source.id).annotations.push(deleted,moved);before=structuredClone([...stores.values()]);
  await h.cite(A.source,deleted);await until(()=>h.status().includes('annotation is deleted'),'deleted annotation');await h.close();
  await h.cite(A.source,moved);await until(()=>h.status().includes('anchor does not match'),'mismatched annotation');await h.close();
  const bytes=copies.get(B.source.id);copies.delete(B.source.id);
  await h.cite(B.source,B.a);await until(()=>h.status().includes('Source copy missing'),'missing managed copy');await h.close();copies.set(B.source.id,bytes);
  record('Missing, deleted or mismatched annotation and missing source do not write progress',()=>{assert.equal(writes.length,beforeWrites);assert.deepEqual([...stores.values()],before);});
 }
 for(const {source} of [A,B])assert.equal(await readingDigest(copies.get(source.id)),source.digest);
 checks.push('Generated EPUB bytes stay unchanged');
 console.log(JSON.stringify({baseline:!!process.env.NOTED_RESUME_BASELINE,checks,storage:'API double + real jsdom localStorage transferred to new reader',geometry:'deterministic DOM Range double'},null,2));
}finally{await h.shutdown();}
