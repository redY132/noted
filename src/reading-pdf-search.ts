import {findBookText,MAX_BOOK_MATCHES,type BookMatch,type BookFindOptions} from './reading-find.ts';
import type {ReadingPage} from './reading-model';
export const PDF_SEARCH_PAGES=25,PDF_SEARCH_UNITS=4000000,PDF_SEARCH_MS=8000;
export interface PdfSearchRange{from:number;to:number;total:number}
export interface PdfSearchReader{count:number;page(number:number):Promise<ReadingPage>;destroy():Promise<void>}
export interface PdfSearchResult{matches:BookMatch[];limited:boolean;moreMatches:boolean;coverage:string}
let tail:Promise<unknown>=Promise.resolve();
const canceled=()=>new DOMException('PDF search canceled.','AbortError');
export async function pdfTextDigest(text:string){if(!globalThis.crypto?.subtle)throw Error('PDF search text verification is unavailable. Reading can continue without search.');return[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(value=>value.toString(16).padStart(2,'0')).join('');}
export function searchPdfText(open:(signal:AbortSignal)=>Promise<PdfSearchReader>,query:string,range:PdfSearchRange,signal:AbortSignal,progress:(page:number)=>void=()=>{},budgetMs=PDF_SEARCH_MS,options:BookFindOptions={}):Promise<PdfSearchResult>{
 const run=async()=>{
  if(signal.aborted)throw canceled();
  if(!Number.isInteger(range.from)||!Number.isInteger(range.to)||range.from<1||range.to<range.from||range.to>range.total||range.to-range.from+1>PDF_SEARCH_PAGES)throw Error('Choose a PDF range of 1 to 25 pages.');
  findBookText([],query,options);const controller=new AbortController(),abort=()=>controller.abort();signal.addEventListener('abort',abort,{once:true});
  let reader:PdfSearchReader|undefined,timedOut=false,through=range.from-1,at=range.from,units=0,blank=0,reason='',moreMatches=false;const matches:BookMatch[]=[];
  const timer=setTimeout(()=>{timedOut=true;controller.abort();},budgetMs);
  try{
   reader=await open(controller.signal);if(reader.count!==range.total)throw Error('PDF page count changed. Reopen the source.');
   for(at=range.from;at<=range.to;at++){
    if(signal.aborted)throw canceled();if(timedOut){reason='time limit';break;}progress(at);
    const page=await reader.page(at);if(signal.aborted)throw canceled();if(timedOut){reason='time limit';break;}
    if(units+page.text.length>PDF_SEARCH_UNITS){reason='text limit';break;}units+=page.text.length;if(!page.text.trim())blank++;
    const result=findBookText([page],query,options),pageDigest=result.matches.length?await pdfTextDigest(page.text):undefined;if(signal.aborted)throw canceled();if(timedOut){reason='time limit';break;}if(!result.limited)through=at;
    for(const match of result.matches){if(matches.length===MAX_BOOK_MATCHES){moreMatches=true;break;}matches.push({...match,chapter:at,pageDigest});}
    if(moreMatches||result.moreMatches){moreMatches=true;reason='200-result limit';break;}
    through=at;await new Promise(resolve=>setTimeout(resolve,0));
   }
  }catch(error){if(signal.aborted)throw canceled();if(timedOut)reason='time limit';else throw error;}
  finally{clearTimeout(timer);signal.removeEventListener('abort',abort);await reader?.destroy();}
  if(signal.aborted)throw canceled();
  const completed=through>=range.from?`Completed pages ${range.from}-${through}`:'No complete pages searched';
  return{matches,limited:!!reason,moreMatches,coverage:`Requested pages ${range.from}-${range.to} of ${range.total}. ${completed}.${reason?` Stopped at page ${Math.min(at,range.to)}: ${reason}. Results can include that partial page; remaining pages were not searched.`:' Only this range was searched.'}${blank?` ${blank} pages had no extracted text.`:''} No OCR.`};
 };
 const result=tail.then(run,run);tail=result.then(()=>undefined,()=>undefined);return result;
}
