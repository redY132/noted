import {TextLayer,type PageViewport} from 'pdfjs-dist';
import type {TextContent} from 'pdfjs-dist/types/src/display/api';
import {pdfTextRuns,intersectRuns} from './reading-geometry';
import type {ReadingAnnotation} from './reading-model';
export async function createPageLayer(stage:HTMLElement,content:TextContent,viewport:PageViewport,expectedText:string){
 if(viewport.rotation!==0||viewport.userUnit!==1)return null;
 const host=document.createElement('div'),ink=document.createElement('div'),findInk=document.createElement('div');host.className='reading-pdf-text';host.setAttribute('aria-label','Selectable PDF page text');host.setAttribute('role','region');host.tabIndex=-1;ink.className='reading-pdf-ink';ink.setAttribute('aria-hidden','true');findInk.className='reading-pdf-find';findInk.setAttribute('aria-hidden','true');stage.append(ink,findInk,host);
 const items=content.items.filter((v):v is import('pdfjs-dist/types/src/display/api').TextItem=>'str'in v),runs=pdfTextRuns(items),text=items.map(v=>v.str+(v.hasEOL?'\n':' ')).join('');
 if(text!==expectedText||!items.some(item=>item.str.trim())){host.remove();ink.remove();findInk.remove();return null;}
 const layer=new TextLayer({textContentSource:content,container:host,viewport});
 type SearchRange=Pick<ReadingAnnotation,'start'|'end'|'quote'>;
 let disposed=false,frame=0,annotations:ReadingAnnotation[]=[],search:SearchRange|null=null,findValid=false;
 const scale=()=>host.style.setProperty('--total-scale-factor',String(viewport.scale*stage.clientWidth/viewport.width));scale();
 try{await layer.render();}catch(error){host.remove();ink.remove();findInk.remove();layer.cancel();throw error;}
 const spans=layer.textDivs;
 if(spans.length!==runs.length||spans.some((span,i)=>span.textContent!==runs[i].text||span.childNodes.length>1||span.firstChild&&span.firstChild.nodeType!==3)){layer.cancel();host.remove();ink.remove();findInk.remove();return null;}
 const notice=document.createElement('p');notice.className='reading-pdf-fallback';notice.hidden=true;stage.parentElement?.after(notice);
 function paint(values:ReadingAnnotation[],transient:SearchRange|null=search){annotations=values;search=transient;findValid=false;ink.replaceChildren();findInk.replaceChildren();if(disposed)return;const bounds=stage.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
  let missing=0;for(const entry of [...values.map(value=>({value,id:value.id,find:false})),...(search?[{value:search,id:'',find:true}]:[])]){const a=entry.value,slices=intersectRuns(runs,a.start,a.end,a.quote,text),boxes:DOMRect[]=[];let valid=!!slices.length;
   for(const slice of slices){const node=spans[slice.index].firstChild;if(!node){valid=false;break;}const range=document.createRange();range.setStart(node,slice.from);range.setEnd(node,slice.to);for(const box of range.getClientRects()){if(!box.width||!box.height)continue;if(box.left<bounds.left-1||box.right>bounds.right+1||box.top<bounds.top-1||box.bottom>bounds.bottom+1){valid=false;break;}boxes.push(box);}}
   if(!valid||!boxes.length){missing++;continue;}if(entry.find)findValid=true;for(const box of boxes){const mark=document.createElement('i');if(entry.find)mark.dataset.pdfFind='true';else mark.dataset.pdfHighlight=entry.id;mark.style.cssText=`left:${100*(box.left-bounds.left)/bounds.width}%;top:${100*(box.top-bounds.top)/bounds.height}%;width:${100*box.width/bounds.width}%;height:${100*box.height/bounds.height}%`;(entry.find?findInk:ink).append(mark);}
  }
  notice.hidden=missing===0;notice.textContent=missing?'Some highlights cannot be mapped on this page. No guessed marks were drawn. Use the extracted text and saved annotation list.':'';
 }
 const observer=new ResizeObserver(()=>{scale();cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>paint(annotations));});observer.observe(stage);
 return{paint,find(value:SearchRange|null,select=false){paint(annotations,value);if(!value||!findValid)return false;if(!select)return true;const slices=intersectRuns(runs,value.start,value.end,value.quote,text),first=slices[0],last=slices.at(-1)!;if(runs[first.index].start+first.from!==value.start||runs[last.index].start+last.to!==value.end)return false;const range=document.createRange();range.setStart(spans[first.index].firstChild!,first.from);range.setEnd(spans[last.index].firstChild!,last.to);host.focus({preventScroll:true});const selected=window.getSelection();selected?.removeAllRanges();selected?.addRange(range);spans[first.index].scrollIntoView({block:'nearest',inline:'nearest'});return true;},capture(selection:Selection){if(disposed||!selection.rangeCount||selection.isCollapsed)return null;const range=selection.getRangeAt(0);const offset=(node:Node,offset:number)=>{const index=spans.findIndex(span=>span===node||span.contains(node));if(index<0)return null;const before=document.createRange();before.selectNodeContents(spans[index]);before.setEnd(node,offset);return runs[index].start+before.toString().length;};const start=offset(range.startContainer,range.startOffset),end=offset(range.endContainer,range.endOffset);return start!==null&&end!==null&&end>start?{start,end}:null;},destroy(){disposed=true;observer.disconnect();cancelAnimationFrame(frame);layer.cancel();host.remove();ink.remove();findInk.remove();notice.remove();}};
}
