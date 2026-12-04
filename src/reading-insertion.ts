import type {Editor,JSONContent} from '@tiptap/core';
import {Fragment} from '@tiptap/pm/model';
import {closeHistory} from '@tiptap/pm/history';
import {readingCitation,type ReadingSource,type ReadingAnnotation} from './reading-model.ts';

export const MAX_CITATION_GROUP=20;
export function citationSelection(source:ReadingSource,ids:string[]){
 if(!ids.length||ids.length>MAX_CITATION_GROUP||new Set(ids).size!==ids.length)throw Error('Choose between 1 and 20 different annotations.');
 const values=ids.map(id=>{const a=source.annotations.find(a=>a.id===id&&!a.deleted);if(!a)throw Error('A selected annotation is unavailable. Select it again.');return structuredClone(a);}).sort((a,b)=>a.page-b.page||a.start-b.start||a.id.localeCompare(b.id));
 if(values.reduce((size,a)=>size+a.quote.length+a.comment.length,0)>64000)throw Error('Selected citations exceed 64,000 characters. Select fewer annotations.');return values;
}
export function groupedCitation(source:ReadingSource,a:ReadingAnnotation):JSONContent[]{
 const [quote,...rest]=readingCitation(source,a);return[{type:'blockquote',content:[quote]},...rest];
}
export interface PreparedReadingInsertion{destinationId:string;destinationTitle:string;placement:string;annotations:ReadingAnnotation[];existingIds:string[];assertCurrent():void;apply():Promise<string>}
type Context={editor:Editor;id:string;title:string;freePlacement?:boolean};
export function prepareReadingInsertion(current:()=>Context|null,flush:()=>Promise<void>,source:ReadingSource,ids:string[]):PreparedReadingInsertion{
 const target=current();if(!target||target.editor.isDestroyed||!target.editor.isEditable)throw Error('Open a writable note before reviewing citations.');
 const annotations=citationSelection(source,ids),doc=target.editor.state.doc,hrefs=new Set<string>();
 doc.descendants(node=>{for(const mark of node.marks)if(mark.type.name==='link')hrefs.add(mark.attrs.href);});
 const existingIds=annotations.filter(a=>hrefs.has(`noted://note/${source.id}#block=reading-${a.id}`)).map(a=>a.id),existing=new Set(existingIds);
 const content=annotations.filter(a=>!existing.has(a.id)).flatMap(a=>groupedCitation(source,a));let used=false;
 const panel=target.freePlacement||Array.from({length:doc.childCount},(_,i)=>doc.child(i)).some(node=>node.attrs.placement==='free');
 const check=()=>{const next=current();if(used||!next||next.editor!==target.editor||next.id!==target.id||next.title!==target.title||next.editor.isDestroyed||!next.editor.isEditable||next.editor.state.doc!==doc)throw Error('The destination note changed. Review the selected citations again.');};
 return{destinationId:target.id,destinationTitle:target.title||'Untitled',placement:!content.length?'No new blocks will be added.':panel?'One new movable panel below existing content.':'Quoted blocks at the end of the note.',annotations,existingIds,assertCurrent:check,async apply(){
  check();await flush();check();used=true;
  if(content.length){const editor=target.editor;let blocks=content;
   if(panel){let y=32;const root=editor.view.dom.getBoundingClientRect();doc.forEach((node,pos)=>{const element=editor.view.nodeDOM(pos) as HTMLElement|null,rect=element?.getBoundingClientRect();if(!rect)throw Error('The note layout is unavailable. Close reading and review again.');const top=node.attrs.placement==='free'?Number(node.attrs.y??0):rect.top-root.top;y=Math.max(y,top+Math.max(180,rect.height)+32);});if(!Number.isFinite(y)||y>98000)throw Error('The canvas is full. Choose a different note for these citations.');blocks=[{type:'notePanel',attrs:{placement:'free',x:0,y,z:0,width:640,layoutKind:'column',padding:12,gap:0,tone:'plain',animation:'none'},content}];}
   const fragment=Fragment.fromArray(blocks.map(node=>editor.schema.nodeFromJSON(node))),tr=editor.state.tr.insert(editor.state.doc.content.size,fragment);tr.doc.check();editor.view.dispatch(closeHistory(tr));editor.view.dispatch(closeHistory(editor.state.tr).setMeta('addToHistory',false));}
  try{await flush();}catch{throw Error('Citation blocks are in the open draft, but saving failed. Save or recover the note before reviewing again.');}
  return target.id;
 }};
}
