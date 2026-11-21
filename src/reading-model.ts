import type{JSONContent}from'@tiptap/core';
export const MAX_READING_BYTES=16*1024*1024;
export interface ReadingAnnotation {id:string;page:number;start:number;end:number;quote:string;comment:string;deleted:boolean;citations:string[]}
export interface ReadingSource {id:string;title:string;kind:'pdf'|'epub';digest:string;revision:number;position:number;annotations:ReadingAnnotation[]}
export type ReadingSummary=Pick<ReadingSource,'id'|'title'|'kind'|'position'>&{copyPresent:boolean};
export interface ReadingPage {label:string;text:string}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function validateReading(value:ReadingSource){
 if(!uuid.test(value.id)||!['pdf','epub'].includes(value.kind)||!value.title.trim()||value.title.length>240||!/^([a-f0-9]{64})$/.test(value.digest)||!Number.isSafeInteger(value.revision)||value.revision<1||!Number.isInteger(value.position)||value.position<1||value.position>10000||!Array.isArray(value.annotations)||value.annotations.length>1000)throw Error('Invalid reading record.');
 const ids=new Set<string>();for(const a of value.annotations){if(!uuid.test(a.id)||ids.has(a.id)||!Number.isInteger(a.page)||a.page<1||a.page>10000||!Number.isInteger(a.start)||a.start<0||!Number.isInteger(a.end)||a.end<=a.start||a.end-a.start!==a.quote.length||a.end>2000000||a.quote.length>16000||a.comment.length>8000||typeof a.deleted!=='boolean'||a.citations.length>100||!a.citations.every(id=>uuid.test(id)))throw Error('Invalid reading annotation.');ids.add(a.id);}
 if(new TextEncoder().encode(JSON.stringify(value)).length>2*1024*1024)throw Error('Reading record exceeds the 2 MiB limit.');
}
export async function readingDigest(bytes:Uint8Array){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))].map(v=>v.toString(16).padStart(2,'0')).join('');}
export function validateReadingBytes(bytes:Uint8Array,kind:string){if(bytes.length<8||bytes.length>MAX_READING_BYTES||!(kind==='pdf'?new TextDecoder().decode(bytes.slice(0,5))==='%PDF-':kind==='epub'&&bytes[0]===80&&bytes[1]===75))throw Error('Choose a PDF or EPUB no larger than 16 MiB.');}
export function anchoredAnnotation(page:number,text:string,start:number,end:number):ReadingAnnotation{
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>text.length||start>=end||end-start>16000||!text.slice(start,end).trim())throw Error('Select a passage of 1 to 16,000 characters.');
 return{id:crypto.randomUUID(),page,start,end,quote:text.slice(start,end),comment:'',deleted:false,citations:[]};
}
export function anchorMatches(a:ReadingAnnotation,page:ReadingPage){return page.text.slice(a.start,a.end)===a.quote;}
export function readingCitation(source:ReadingSource,a:ReadingAnnotation):JSONContent[]{return[{type:'paragraph',content:[{type:'text',text:a.quote}]},...(a.comment?[{type:'paragraph',content:[{type:'text',text:a.comment}]}]:[]),{type:'paragraph',content:[{type:'text',text:`${source.title} · ${source.kind==='pdf'?'page':'chapter'} ${a.page}`,marks:[{type:'link',attrs:{href:`noted://note/${source.id}#block=reading-${a.id}`}}]}]}];}
