import {TextLayer,type PageViewport} from 'pdfjs-dist';
import type {TextContent} from 'pdfjs-dist/types/src/display/api';
import {pdfTextRuns,intersectRuns} from './reading-geometry';
import type {ReadingAnnotation} from './reading-model';
export async function createPageLayer(stage:HTMLElement,content:TextContent,viewport:PageViewport,expectedText:string){
 if(viewport.rotation!==0||viewport.userUnit!==1)return null;
 const host=document.createElement('div'),ink=document.createElement('div');host.className='reading-pdf-text';host.setAttribute('aria-label','Selectable PDF page text');ink.className='reading-pdf-ink';ink.setAttribute('aria-hidden','true');stage.append(ink,host);
 const items=content.items.filter((v):v is import('pdfjs-dist/types/src/display/api').TextItem=>'str'in v),runs=pdfTextRuns(items),text=items.map(v=>v.str+(v.hasEOL?'\n':' ')).join('');
 if(text!==expectedText||!items.some(item=>item.str.trim())){host.remove();ink.remove();return null;}
 const layer=new TextLayer({textContentSource:content,container:host,viewport});
 let disposed=false,frame=0,annotations:ReadingAnnotation[]=[];
 const scale=()=>host.style.setProperty('--total-scale-factor',String(viewport.scale*stage.clientWidth/viewport.width));scale();
 try{await layer.render();}catch(error){host.remove();ink.remove();layer.cancel();throw error;}
 const spans=layer.textDivs;
 if(spans.length!==runs.length||spans.some((span,i)=>span.textContent!==runs[i].text||span.childNodes.length>1||span.firstChild&&span.firstChild.nodeType!==3)){layer.cancel();host.remove();ink.remove();return null;}
 const notice=document.createElement('p');notice.className='reading-pdf-fallback';notice.hidden=true;stage.parentElement?.after(notice);
 function paint(values:ReadingAnnotation[]){annotations=values;ink.replaceChildren();if(disposed)return;const bounds=stage.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
  let missing=0;for(const a of values){const slices=intersectRuns(runs,a.start,a.end,a.quote,text),boxes:DOMRect[]=[];let valid=!!slices.length;
   for(const slice of slices){const node=spans[slice.index].firstChild;if(!node){valid=false;break;}const range=document.createRange();range.setStart(node,slice.from);range.setEnd(node,slice.to);for(const box of range.getClientRects()){if(!box.width||!box.height)continue;if(box.left<bounds.left-1||box.right>bounds.right+1||box.top<bounds.top-1||box.bottom>bounds.bottom+1){valid=false;break;}boxes.push(box);}}
   if(!valid||!boxes.length){missing++;continue;}for(const box of boxes){const mark=document.createElement('i');mark.dataset.pdfHighlight=a.id;mark.style.cssText=`left:${100*(box.left-bounds.left)/bounds.width}%;top:${100*(box.top-bounds.top)/bounds.height}%;width:${100*box.width/bounds.width}%;height:${100*box.height/bounds.height}%`;ink.append(mark);}
  }
  notice.hidden=missing===0;notice.textContent=missing?'Some highlights cannot be mapped on this page. No guessed marks were drawn. Use the extracted text and saved annotation list.':'';
 }
 const observer=new ResizeObserver(()=>{scale();cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>paint(annotations));});observer.observe(stage);
 return{paint,capture(selection:Selection){if(disposed||!selection.rangeCount||selection.isCollapsed)return null;const range=selection.getRangeAt(0);const offset=(node:Node,offset:number)=>{const index=spans.findIndex(span=>span===node||span.contains(node));if(index<0)return null;const before=document.createRange();before.selectNodeContents(spans[index]);before.setEnd(node,offset);return runs[index].start+before.toString().length;};const start=offset(range.startContainer,range.startOffset),end=offset(range.endContainer,range.endOffset);return start!==null&&end!==null&&end>start?{start,end}:null;},destroy(){disposed=true;observer.disconnect();cancelAnimationFrame(frame);layer.cancel();host.remove();ink.remove();notice.remove();}};
}
