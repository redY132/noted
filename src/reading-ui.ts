import {readingAPI} from './reading-api';
import {initializeReadingLibrary} from './reading-library';
import {anchoredAnnotation,anchorMatches,validateReadingBytes,type ReadingAnnotation,type ReadingPage,type ReadingSource} from './reading-model';
import {readEpub} from './reading-epub';
import type {openPdf} from './reading-pdf';
import './reading.css';
import {initializeChapters} from './reading-chapters';
import {capturePassagePoint,restorePassagePoint,loadResume,saveResume,resumeKey} from './reading-resume';
import {citationSelection,MAX_CITATION_GROUP,type PreparedReadingInsertion} from './reading-insertion';
import {initializeCitationReview} from './reading-batch-ui';
import {initializeBookFind,selectBookMatch,type BookMatch} from './reading-find';
import {searchPdfText,pdfTextDigest} from './reading-pdf-search';
interface Options{insert:(source:ReadingSource,annotation:ReadingAnnotation)=>Promise<string>;prepareBatch?:(source:ReadingSource,ids:string[])=>PreparedReadingInsertion;openNote:(id:string)=>Promise<void>;refresh:()=>Promise<void>;focusEditor:()=>void;captureReturn?:()=>()=>void}
export function initializeReading(host:HTMLElement,options:Options){
 host.innerHTML=`<button type="button" id="open-reading" hidden>Reading and annotations</button><dialog class="reading-dialog" aria-labelledby="reading-title"><header><h2 id="reading-title">Reading and annotations</h2><button type="button" data-reading-close>Close</button></header><p>Local workspace copies only. Originals stay unchanged. Only explicitly inserting citations copies passages into a note; its existing sharing choices then apply.</p><details class="reading-library" open><summary data-reading-library-title>Source library and import</summary><div class="reading-library-fields"><label>Import PDF or EPUB<input type="file" accept=".pdf,.epub" data-reading-import></label><label>Reading sources<select data-reading-sources><option value="">Choose a source</option></select></label><label>Repair source with identical file<input type="file" accept=".pdf,.epub" data-reading-repair></label></div></details><p data-reading-status role="status" aria-live="polite">Import a document to begin. No AI or network service is used.</p><div class="reading-grid" hidden><section class="reading-surface" aria-label="Reading document"><nav aria-label="Reading location"><button type="button" data-reading-prev>Previous</button><label>Page / chapter<input data-reading-page type="number" min="1" value="1"></label><span data-reading-count></span><button type="button" data-reading-next>Next</button></nav><h3 data-reading-page-title></h3><canvas data-reading-canvas aria-label="Rendered PDF page"></canvas><p data-reading-text-help>PDF highlights appear in selectable text below, not on the page image. Scanned pages without text need OCR, which is not included.</p><div data-reading-passage class="reading-passage" role="region" aria-label="Selectable passage text" tabindex="0"></div></section><section class="reading-annotations" aria-label="Passage annotations"><h3>Passage annotations</h3><p>Select passage text, then choose Highlight selection. Save a comment, or use Highlight selection again after canceling the current edit.</p><button type="button" data-reading-highlight>Highlight selection</button><blockquote data-reading-quote class="reading-quote"></blockquote><label>Comment<textarea data-reading-comment rows="5" maxlength="8000"></textarea></label><div class="reading-actions"><button type="button" data-reading-save>Save annotation</button><button type="button" data-reading-cancel>Cancel edit</button></div><label><input type="checkbox" data-reading-deleted> Show deleted annotations</label><div data-reading-annotations></div></section></div></dialog>`;
 const $=<T extends HTMLElement>(s:string)=>host.querySelector<T>(s)!,dialog=$<HTMLDialogElement>('dialog'),status=$('[data-reading-status]'),picker=$<HTMLSelectElement>('[data-reading-sources]'),passage=$('[data-reading-passage]'),comment=$<HTMLTextAreaElement>('[data-reading-comment]'),pageInput=$<HTMLInputElement>('[data-reading-page]'),canvas=$<HTMLCanvasElement>('[data-reading-canvas]');
 const sourceLibrary=initializeReadingLibrary(picker),grid=$('.reading-grid'),surface=$('.reading-surface'),libraryDetails=$<HTMLDetailsElement>('.reading-library'),libraryTitle=$('[data-reading-library-title]');
 const stage=document.createElement('div');stage.className='reading-pdf-stage';canvas.before(stage);stage.append(canvas);const scroller=document.createElement('div');scroller.className='reading-pdf-scroll';stage.before(scroller);scroller.append(stage);
 let pageLayer:Awaited<ReturnType<typeof import('./reading-page-layer').createPageLayer>>|undefined;
 let source:ReadingSource|null=null,pdf:Awaited<ReturnType<typeof openPdf>>|null=null,chapters:ReadingPage[]=[],page:ReadingPage|null=null,number=1,count=0,selected:ReadingAnnotation|null=null,dirty=false,busy=false,epoch=0,pageEpoch=0,selection:{start:number;end:number}|null=null;
 const filterLabel=document.createElement('label');filterLabel.className='reading-annotation-filter';filterLabel.textContent='Filter annotations';const annotationFilter=document.createElement('input');annotationFilter.type='search';annotationFilter.maxLength=200;annotationFilter.dataset.readingAnnotationFilter='';filterLabel.append(annotationFilter);$('[data-reading-annotations]').before(filterLabel);annotationFilter.oninput=list;
 const message=(s:string)=>{status.textContent=s;};
 const run=(fn:()=>Promise<void>|void)=>{void Promise.resolve().then(fn).catch(e=>message(e instanceof Error?e.message:String(e)));};
 const canLeave=()=>{if(busy){message('Wait for the local save to finish.');return false;}if(dirty){message('Save the annotation or Cancel edit before leaving.');return false;}return true;};
 const picked=new Set<string>(),review=initializeCitationReview(host),batchBar=document.createElement('div');batchBar.className='reading-batch-actions';batchBar.hidden=!options.prepareBatch;
 batchBar.innerHTML='<p data-reading-group-selection role="status" aria-live="polite">0 selected</p><div class="reading-actions"><button type="button" data-reading-group-review>Review selected</button><button type="button" data-reading-group-clear>Clear selection</button></div>';
 $('[data-reading-annotations]').before(batchBar);
 const reviewButton=batchBar.querySelector<HTMLButtonElement>('[data-reading-group-review]')!,clearButton=batchBar.querySelector<HTMLButtonElement>('[data-reading-group-clear]')!;
 let reviewing=false;
 function syncBatch(){batchBar.hidden=!options.prepareBatch||!source?.annotations.some(a=>!a.deleted);batchBar.querySelector<HTMLElement>('[data-reading-group-selection]')!.textContent=`${picked.size} selected. Selection stays while filtering.`;reviewButton.disabled=busy||reviewing||!picked.size;clearButton.disabled=busy||reviewing||!picked.size;}
 clearButton.onclick=()=>{picked.clear();list();$('[data-reading-annotations]').focus({preventScroll:true});};
 async function reviewCitations(ids:string[],trigger:HTMLButtonElement){
  if(!canLeave()||!source||!options.prepareBatch||reviewing)return;
  const original=structuredClone(source),ticket=epoch,annotations=citationSelection(original,ids);let destination:string|null=null;
  const checkSource=async()=>{const fresh=await readingAPI.load(original.id);if(epoch!==ticket||source?.id!==original.id||fresh.revision!==original.revision||fresh.digest!==original.digest)throw Error('The reading source changed. Reopen it and review again.');return fresh;};
  reviewing=true;lock(true);
  try{
   const prepared=options.prepareBatch(original,annotations.map(a=>a.id));await checkSource();
   for(const a of annotations){const value=pdf?await pdf.page(a.page):chapters[a.page-1];if(!value||!anchorMatches(a,value))throw Error('A selected passage no longer matches. Repair the original source before inserting.');}
   prepared.assertCurrent();lock(false);syncBatch();const confirmed=await review.review(original,prepared);if(!confirmed){message('Citation review canceled. No citation blocks were added.');return;}
   lock(true);const next=await checkSource();destination=await prepared.apply();for(const a of next.annotations)if(annotations.some(selected=>selected.id===a.id))a.citations=[...new Set([...a.citations,destination])];source=await readingAPI.save(next);sourceLibrary.update(source);for(const a of annotations)picked.delete(a.id);list();message('Reviewed citations are linked to the note. Undo in the note removes the new blocks together; source annotations stay intact.');
  }catch(error){if(destination)throw Error('The note was saved, but source backlinks could not be updated. Review again to retry without duplicating citations.');throw error;}
  finally{reviewing=false;lock(false);syncBatch();if(dialog.open)(trigger.isConnected&&!trigger.disabled?trigger:$('[data-reading-annotations]')).focus({preventScroll:true});}
 }
 reviewButton.onclick=()=>run(()=>reviewCitations([...picked],reviewButton));
 const chapterHost=document.createElement('div');$('[data-reading-page-title]').before(chapterHost);
 const chapterUI=initializeChapters(chapterHost,next=>run(async()=>{if(!canLeave())return;clearEdit();await navigate(next);passage.focus();}));
 let findHit:BookMatch|null=null;const findHost=document.createElement('div');$('[data-reading-page-title]').before(findHost);
 const bookFind=initializeBookFind(findHost,{clear:()=>{if(findHit){const s=window.getSelection();if(s?.rangeCount&&(stage.contains(s.anchorNode)||passage.contains(s.anchorNode)))s.removeAllRanges();}findHit=null;if(page)renderPassage();},open:async(match,valid)=>{
  if(!canLeave()||!valid()||!source)return false;const ticket=epoch,currentPdf=pdf,value=currentPdf?await currentPdf.page(match.chapter):chapters[match.chapter-1];const samePage=value&&(!currentPdf||!!match.pageDigest&&await pdfTextDigest(value.text)===match.pageDigest);if(!valid()||ticket!==epoch||currentPdf!==pdf||!canLeave())return false;if(!samePage||value.text.slice(match.start,match.end)!==match.quote)throw Error('Search result no longer matches. Search this source again.');clearEdit();await navigate(match.chapter);if(!valid()||ticket!==epoch||!dialog.open)return false;
  findHit=match;renderPassage();if(pdf&&pageLayer?.find(match,true))return true;passage.focus();restorePassagePoint(passage,page!.text,{offset:match.start,top:16});if(!selectBookMatch(passage,page!.text,match))throw Error('Search result selection is unavailable. Search again.');if(pdf)$('[data-reading-text-help]').textContent='Exact result selected in extracted text below. On-page selection is unavailable for this result. No OCR is performed.';return true;
 }});
 const previewNotice=document.createElement('p');previewNotice.hidden=true;previewNotice.textContent='Citation preview. Closing or scrolling here keeps your saved reading position. Choose another page or chapter to continue reading.';previewNotice.dataset.readingCitationPreview='';$('[data-reading-page-title]').before(previewNotice);
 let citationPreview=false;
 function setCitationPreview(value:boolean){citationPreview=value;previewNotice.hidden=!value;}
 let resumeTimer:ReturnType<typeof setTimeout>|undefined;
 function remember(){clearTimeout(resumeTimer);if(citationPreview||pdf||!source||!page||!chapters.length)return;const point=capturePassagePoint(passage,page.text);if(point)try{if(!saveResume(localStorage,resumeKey(source.id,source.digest,number),point))chapterUI.unavailable();}catch{chapterUI.unavailable();}}
 function resume(){passage.scrollTop=0;if(pdf||!source||!page)return;try{const point=loadResume(localStorage,resumeKey(source.id,source.digest,number),page.text.length);if(point)restorePassagePoint(passage,page.text,point);}catch{chapterUI.unavailable();}}
 function reveal(a:ReadingAnnotation){if(!pdf&&page)restorePassagePoint(passage,page.text,{offset:a.start,top:16});}
 passage.addEventListener('scroll',()=>{clearTimeout(resumeTimer);resumeTimer=setTimeout(()=>{if(dialog.open)remember();},180);},{passive:true});
 let zoom=1;const zoomLabel=document.createElement('label');zoomLabel.textContent='PDF zoom';zoomLabel.className='reading-pdf-zoom';const zoomInput=document.createElement('select');zoomInput.setAttribute('aria-label','PDF zoom');for(const value of [1,1.25,1.5,2])zoomInput.add(new Option(Math.round(value*100)+'%',String(value)));zoomLabel.append(zoomInput);$('[data-reading-next]').after(zoomLabel);zoomInput.onchange=()=>run(async()=>{if(!canLeave()){zoomInput.value=String(zoom);return;}zoom=Number(zoomInput.value);if(pdf)await navigate(number,false,true);});
 const parsers=new Set<AbortController>();
 async function parsePdf(bytes:Uint8Array){const controller=new AbortController();parsers.add(controller);try{const {openPdf}=await import('./reading-pdf');return await openPdf(bytes,controller.signal);}finally{parsers.delete(controller);}}
 function lock(value:boolean){busy=value;host.querySelectorAll<HTMLButtonElement|HTMLSelectElement|HTMLInputElement>('button,select,input').forEach(el=>el.disabled=value);comment.disabled=value;if(!value){chapterUI.update(chapters,number);bookFind.sync();}syncBatch();}
 async function persist(next:ReadingSource){lock(true);try{source=await readingAPI.save(next);sourceLibrary.update(source);}finally{lock(false);}}
 async function library(){sourceLibrary.set(await readingAPI.list(),source?.id??'');}
 function clearEdit(){selected=null;dirty=false;comment.value='';$('[data-reading-quote]').textContent='';}
 function capture(){const s=window.getSelection();if(!s?.rangeCount||s.isCollapsed){selection=null;return;}const r=s.getRangeAt(0);if(stage.contains(r.startContainer)){selection=pageLayer?.capture(s)??null;return;}if(!passage.contains(r.startContainer)||!passage.contains(r.endContainer)){selection=null;return;}const before=r.cloneRange();before.selectNodeContents(passage);before.setEnd(r.startContainer,r.startOffset);selection={start:before.toString().length,end:before.toString().length+r.toString().length};}
 function renderPassage(){
  const previous=!pdf&&page?capturePassagePoint(passage,page.text):null;passage.replaceChildren();if(!source||!page)return;
  const hit=findHit?.chapter===number&&page.text.slice(findHit.start,findHit.end)===findHit.quote?findHit:null;
  pageLayer?.paint(source.annotations.filter(a=>!a.deleted&&a.page===number),hit);
  const annotations=source.annotations.filter(a=>!a.deleted&&a.page===number&&anchorMatches(a,page!)),points=[...new Set([0,page.text.length,...annotations.flatMap(a=>[a.start,a.end]),...(hit?[hit.start,hit.end]:[])])].sort((a,b)=>a-b);
  for(let i=0;i<points.length-1;i++){const start=points[i],end=points[i+1],cover=annotations.filter(a=>a.start<=start&&a.end>=end),found=!!hit&&hit.start<=start&&hit.end>=end;if(cover.length||found){const mark=document.createElement(cover.length?'mark':'span');mark.textContent=page.text.slice(start,end);mark.title=cover.map(a=>a.comment||'Highlight').join('\n');mark.classList.toggle('reading-selected',cover.some(a=>a.id===selected?.id));mark.classList.toggle('reading-find-hit',found);passage.append(mark);}else passage.append(document.createTextNode(page.text.slice(start,end)));}
  if(!page.text)passage.textContent='No selectable text on this page. This reader does not perform OCR.';
  if(previous)restorePassagePoint(passage,page.text,previous);
 }
 function list(){
  if(source)for(const id of picked)if(!source.annotations.some(a=>a.id===id&&!a.deleted))picked.delete(id);syncBatch();
  const container=$('[data-reading-annotations]');container.tabIndex=-1;container.setAttribute('role','region');container.setAttribute('aria-label','Saved annotations');container.replaceChildren();if(!source)return;const query=annotationFilter.value.trim().toLowerCase(),deleted=$<HTMLInputElement>('[data-reading-deleted]').checked,values=source.annotations.filter(a=>a.deleted===deleted&&(!query||(a.quote+' '+a.comment).toLowerCase().includes(query)));
  if(!values.length){container.textContent=query?'No matching annotations.':deleted?'No deleted annotations.':'No saved annotations yet.';return;}
  for(const a of values){const article=document.createElement('article'),quote=document.createElement('blockquote'),text=document.createElement('p'),location=document.createElement('p'),actions=document.createElement('div');article.dataset.readingAnnotation=a.id;quote.className='reading-quote';quote.textContent=a.quote;quote.tabIndex=0;text.textContent=a.comment;location.textContent=`${source.kind==='pdf'?'Page':'Chapter'} ${a.page}${a.deleted?' · deleted':''}`;actions.className='reading-actions';
   if(!a.deleted&&options.prepareBatch){const label=document.createElement('label'),checkbox=document.createElement('input');label.className='reading-citation-choice';checkbox.type='checkbox';checkbox.dataset.readingPick=a.id;checkbox.checked=picked.has(a.id);checkbox.setAttribute('aria-label',`Select citation ${source.annotations.indexOf(a)+1}, ${source.kind==='pdf'?'page':'chapter'} ${a.page}`);quote.id=`reading-quote-${a.id}`;checkbox.setAttribute('aria-describedby',quote.id);checkbox.onchange=()=>{if(checkbox.checked&&picked.size>=MAX_CITATION_GROUP){checkbox.checked=false;message('Review up to 20 annotations at a time.');return;}if(checkbox.checked)picked.add(a.id);else picked.delete(a.id);syncBatch();};label.append(checkbox,document.createTextNode('Select for note'));article.append(label);}
   const button=(label:string,fn:()=>void)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;actions.append(b);};
   if(!a.deleted){button('Open passage / edit',()=>run(async()=>{if(!canLeave())return;selected=structuredClone(a);comment.value=a.comment;$('[data-reading-quote]').textContent=a.quote;const currentEpoch=epoch;await navigate(a.page,!citationPreview);if(currentEpoch!==epoch||selected?.id!==a.id||!dialog.open)return;if(!page||!anchorMatches(a,page))throw Error('Passage anchor no longer matches. Annotation retained; repair the original source.');renderPassage();reveal(a);comment.focus();}));if(options.prepareBatch){const b=document.createElement('button');b.type='button';b.textContent='Review citation';b.onclick=()=>run(()=>reviewCitations([a.id],b));actions.append(b);}else button('Insert citation',()=>run(async()=>{if(!canLeave())return;lock(true);try{await navigate(a.page,false);if(!page||!anchorMatches(a,page))throw Error('Passage does not match; citation was not inserted.');const noteId=await options.insert(source!,a),next=structuredClone(source!);next.annotations.find(n=>n.id===a.id)!.citations=[...new Set([...a.citations,noteId])];source=await readingAPI.save(next);sourceLibrary.update(source);message('Citation saved in the open note. Later annotation edits do not change that copied text.');list();}finally{lock(false);}}));}
   button(a.deleted?'Restore':'Delete',()=>run(async()=>{if(!canLeave())return;const next=structuredClone(source!);next.annotations.find(n=>n.id===a.id)!.deleted=!a.deleted;await persist(next);clearEdit();renderPassage();list();message(a.deleted?'Annotation restored.':'Annotation deleted. Use Show deleted annotations to restore it.');}));
   for(const id of a.citations)button('Open cited note',()=>run(async()=>{if(!canLeave())return;await options.openNote(id);close();}));article.append(location,quote,text,actions);container.append(article);
  }
 }
 async function navigate(next:number,savePosition=true,retainFind=false){
  if(!source||(!pdf&&!chapters.length))return;if(!Number.isInteger(next)||next<1||next>count)throw Error('Choose an available page or chapter.');
  if(!retainFind)findHit=null;remember();pageLayer?.destroy();pageLayer=undefined;const ticket=++pageEpoch,s=source,readPage=()=>pdf?pdf.page(next):chapters[next-1],isCurrent=()=>ticket===pageEpoch&&s.id===source?.id&&dialog.open;
  // Check a preview's navigation target before adopting it as ordinary reading progress.
  const previewTarget=citationPreview&&savePosition?await readPage():null;if(!isCurrent())return;
  if(savePosition&&s.position!==next)await persist({...structuredClone(s),position:next});const value=previewTarget??await readPage();if(!isCurrent())return;if(savePosition)setCitationPreview(false);
  number=next;page=value;selection=null;pageInput.value=String(number);pageInput.max=String(count);$('[data-reading-count]').textContent=`of ${count}`;$('[data-reading-page-title]').textContent=value.label;renderPassage();list();chapterUI.update(chapters,number);resume();
  zoomLabel.hidden=!pdf;canvas.hidden=!pdf;scroller.hidden=!pdf;stage.hidden=!pdf;stage.style.width=`${zoom*100}%`;$('[data-reading-text-help]').hidden=!pdf;if(pdf){const mounted=await pdf.render(number,canvas,Math.max(240,passage.clientWidth)*zoom,stage,value.text);if(ticket!==pageEpoch||!dialog.open){mounted?.destroy();return;}pageLayer=mounted;pageLayer?.paint(source!.annotations.filter(a=>!a.deleted&&a.page===number),findHit?.chapter===number?findHit:null);$('[data-reading-text-help]').textContent=pageLayer?'Select text on the PDF page or in the extracted passage below.':'Page text geometry unavailable. Use extracted text below; scanned pages require OCR, which is not included.';}
 }
 async function dispose(){remember();setCitationPreview(false);bookFind.reset();picked.clear();syncBatch();chapterUI.clear();pageLayer?.destroy();pageLayer=undefined;epoch++;pageEpoch++;for(const parser of parsers)parser.abort();parsers.clear();const old=pdf;pdf=null;chapters=[];page=null;canvas.width=1;canvas.height=1;await old?.destroy();}
 async function load(id:string,annotationId?:string){
  if(!canLeave())return;
  // Invalidate the previous source immediately, even if its PDF still needs disposal.
  const disposal=dispose(),ticket=epoch,current=()=>ticket===epoch&&dialog.open;
  source=null;clearEdit();annotationFilter.value='';sourceLibrary.clearCurrent();picker.value=id;
  grid.hidden=true;surface.hidden=true;passage.replaceChildren();list();
  libraryDetails.open=true;libraryTitle.textContent='Source library and import';message('Opening local source…');
  try{
   await disposal;if(!current())return;
   setCitationPreview(annotationId!==undefined);
   const loadedSource=await readingAPI.load(id);if(!current())return;
   source=loadedSource;sourceLibrary.update(source);
   const bytes=await readingAPI.bytes(id);if(!current())return;sourceLibrary.present(id);
   if(source.kind==='pdf'){const loaded=await parsePdf(bytes);if(ticket!==epoch){await loaded.destroy();return;}pdf=loaded;count=pdf.count;bookFind.setPdf(count,(query,range,signal,progress,options)=>searchPdfText(async ownSignal=>{const {openPdf}=await import('./reading-pdf');return openPdf(bytes,ownSignal,true);},query,range,signal,progress,undefined,options));}else{chapters=readEpub(bytes);count=chapters.length;bookFind.setPages(chapters);}
   grid.hidden=false;surface.hidden=false;
   const a=annotationId?source.annotations.find(a=>a.id===annotationId):undefined;await navigate(Math.min(a?.page??source.position,count),!citationPreview);if(!current())return;
   const focused=host.ownerDocument.activeElement;
   if(focused&&focused!==libraryTitle&&libraryDetails.contains(focused))passage.focus({preventScroll:true});
   libraryDetails.open=false;libraryTitle.textContent=`${source.title} · change or import source`;
   if(a){if(a.deleted)message('This annotation is deleted. Use Show deleted annotations to restore it.');else if(page&&anchorMatches(a,page)){selected=structuredClone(a);comment.value=a.comment;$('[data-reading-quote]').textContent=a.quote;renderPassage();reveal(a);message('Opened the cited passage.');}else message('Passage anchor does not match; annotation retained.');}else if(citationPreview)message('This cited annotation is no longer available. Your saved reading position is unchanged.');else message('Select passage text to highlight and comment. Nothing is sent to AI.');
  }catch(error){if(current()){surface.hidden=true;grid.hidden=!source;canvas.hidden=true;setCitationPreview(false);passage.replaceChildren();list();libraryDetails.open=true;if(!source)sourceLibrary.clearCurrent();message(error instanceof Error?error.message:String(error));}}
 }
 function close(){if(!canLeave())return;remember();dialog.close();}
 let returnToEditor=options.focusEditor;
 dialog.addEventListener('cancel',event=>{if(!canLeave())event.preventDefault();else remember();});dialog.addEventListener('close',()=>{run(dispose);source=null;clearEdit();$('.reading-grid').hidden=true;const restore=returnToEditor;returnToEditor=options.focusEditor;restore();});
 $('[data-reading-close]').onclick=close;
 $('[data-reading-prev]').onclick=()=>run(async()=>{if(canLeave()&&number>1){clearEdit();await navigate(number-1);}});
 $('[data-reading-next]').onclick=()=>run(async()=>{if(canLeave()&&number<count){clearEdit();await navigate(number+1);}});
 pageInput.onchange=()=>run(async()=>{if(!canLeave()){pageInput.value=String(number);return;}clearEdit();try{await navigate(Number(pageInput.value));}catch(e){pageInput.value=String(number);throw e;}});
 picker.onchange=()=>run(async()=>{const id=picker.value;if(!canLeave()){picker.value=source?.id??'';return;}if(id)await load(id);});
 stage.addEventListener('pointerup',capture);stage.addEventListener('keyup',capture);passage.addEventListener('pointerup',capture);passage.addEventListener('keyup',capture);
 $('[data-reading-highlight]').onmousedown=e=>e.preventDefault();$('[data-reading-highlight]').onclick=()=>run(()=>{if(!canLeave())return;capture();if(!selection||!source||!page)throw Error('Select text on the page or in the extracted passage first.');selected=anchoredAnnotation(number,page.text,selection.start,selection.end);comment.value='';$('[data-reading-quote]').textContent=selected.quote;dirty=true;comment.focus();message('Write a comment, then Save annotation.');});
 comment.oninput=()=>{dirty=!!selected;};$('[data-reading-cancel]').onclick=()=>{if(busy)return;clearEdit();renderPassage();message('Edit canceled. Saved annotations are unchanged.');};
 $('[data-reading-save]').onclick=()=>run(async()=>{if(busy||!source||!selected)throw Error('Select a passage or open an annotation first.');const next=structuredClone(source),a={...selected,comment:comment.value};const index=next.annotations.findIndex(n=>n.id===a.id);if(index<0)next.annotations.push(a);else next.annotations[index]=a;await persist(next);clearEdit();renderPassage();list();message('Annotation saved locally.');});
 $('[data-reading-deleted]').onchange=list;
 for(const [selector,repair] of [['[data-reading-import]',false],['[data-reading-repair]',true]] as const){const input=$<HTMLInputElement>(selector);input.onchange=()=>run(async()=>{const file=input.files?.[0];input.value='';if(!file||!canLeave())return;if(file.size>16*1024*1024)throw Error('Source exceeds the 16 MiB limit.');const repairSource=repair?source:null,repairEpoch=epoch;
   if(repair&&!repairSource)throw Error('Choose a reading source to repair.');
   const stillRepairing=()=>repairEpoch===epoch&&dialog.open&&source?.id===repairSource?.id;
   let bytes:Uint8Array;
   try{bytes=new Uint8Array(await file.arrayBuffer());}catch(error){if(repair&&!stillRepairing())return;throw error;}
   if(repairSource&&(!stillRepairing()||!canLeave()))return;
   const kind=file.name.toLowerCase().endsWith('.epub')?'epub':'pdf';validateReadingBytes(bytes,kind);
   if(repairSource){
    // Keep keyboard focus on a visible control while the repair disables the file input.
    const hadInputFocus=host.ownerDocument.activeElement===input;
    if(hadInputFocus)libraryTitle.focus({preventScroll:true});
    lock(true);
    try{await readingAPI.repair(repairSource.id,bytes);}finally{
     lock(false);
     if(hadInputFocus&&host.ownerDocument.activeElement===libraryTitle)input.focus({preventScroll:true});
    }
    if(stillRepairing())await load(repairSource.id);
    return;
   }
   message('Checking the local document…');const ticket=epoch;if(kind==='epub')readEpub(bytes);else{const parsed=await parsePdf(bytes);await parsed.destroy();}if(ticket!==epoch||!dialog.open)return;
   lock(true);try{source=await readingAPI.import(file.name.slice(0,240),kind,bytes);await options.refresh();await library();}finally{lock(false);}await load(source!.id);
  });}
 const open=async(id?:string,annotationId?:string)=>{if(!dialog.open){returnToEditor=options.captureReturn?.()??options.focusEditor;clearEdit();dialog.showModal();}sourceLibrary.reset();await library();if(id)await load(id,annotationId);else{$<HTMLDetailsElement>('.reading-library').open=true;$('[data-reading-library-title]').textContent='Source library and import';message('Choose a source or import a local PDF or EPUB.');}};
 $('#open-reading').onclick=()=>run(()=>open());
 return{open:(id?:string,annotationId?:string)=>run(()=>open(id,annotationId)),close,destroy(){review.destroy();dirty=false;busy=false;if(dialog.open)dialog.close();run(dispose);host.replaceChildren();}};
}
