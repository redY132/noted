import type {PreparedReadingInsertion} from './reading-insertion';
import type {ReadingSource} from './reading-model';
export function initializeCitationReview(host:HTMLElement){
 const doc=host.ownerDocument,dialog=doc.createElement('dialog');dialog.className='reading-citation-review';dialog.setAttribute('aria-labelledby','reading-citation-review-title');
 dialog.innerHTML='<header><h2 id="reading-citation-review-title">Review citations</h2><button type="button" data-reading-group-cancel>Cancel</button></header><p data-reading-group-destination></p><p>Copies these quotes, comments and source links to the end of this note. The note\'s existing sharing choices apply. Later annotation edits do not change the copied text.</p><p data-reading-group-count></p><div data-reading-group-preview></div><button type="button" data-reading-group-confirm>Insert reviewed citations</button>';
 host.append(dialog);let resolve:((confirmed:boolean)=>void)|null=null;
 const cancel=dialog.querySelector<HTMLButtonElement>('[data-reading-group-cancel]')!,confirm=dialog.querySelector<HTMLButtonElement>('[data-reading-group-confirm]')!;
 cancel.onclick=()=>dialog.close('cancel');confirm.onclick=()=>dialog.close('confirm');
 dialog.addEventListener('close',()=>{const done=resolve;resolve=null;done?.(dialog.returnValue==='confirm');});
 return{review(source:ReadingSource,prepared:PreparedReadingInsertion){
  if(dialog.open)throw Error('Finish the current citation review first.');
  dialog.returnValue='cancel';dialog.querySelector<HTMLElement>('[data-reading-group-destination]')!.textContent=`Destination: ${prepared.destinationTitle}`;
  dialog.querySelector<HTMLElement>('[data-reading-group-count]')!.textContent=`${prepared.annotations.length-prepared.existingIds.length} new citations. ${prepared.existingIds.length} already linked; existing blocks stay unchanged. ${prepared.placement}`;
  const list=dialog.querySelector<HTMLElement>('[data-reading-group-preview]')!;list.replaceChildren();
  for(const a of prepared.annotations){const article=doc.createElement('article'),location=doc.createElement('p'),quote=doc.createElement('blockquote'),comment=doc.createElement('p'),link=doc.createElement('p');article.dataset.readingGroupItem=a.id;location.textContent=`${source.kind==='pdf'?'Page':'Chapter'} ${a.page}${prepared.existingIds.includes(a.id)?' (already linked)':''}`;quote.className='reading-quote';quote.textContent=a.quote;quote.tabIndex=0;comment.textContent=a.comment;link.textContent=`${source.title} / ${source.kind==='pdf'?'page':'chapter'} ${a.page}`;article.append(location,quote,comment,link);list.append(article);}
  return new Promise<boolean>(done=>{resolve=done;dialog.showModal();cancel.focus();});
 },destroy(){if(dialog.open)dialog.close('cancel');resolve?.(false);resolve=null;dialog.remove();}};
}
