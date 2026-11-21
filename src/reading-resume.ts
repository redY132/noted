export type PassagePoint={offset:number;top:number};
type Entry={key:string;point:PassagePoint};
export const readingResumeKey='noted-reading-resume-v1';
const valid=(point:PassagePoint)=>Number.isInteger(point?.offset)&&point.offset>=0&&point.offset<=2000000&&Number.isFinite(point.top)&&Math.abs(point.top)<=1000;
const validKey=(key:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{64}:[0-9]{1,4}$/.test(key);
export function resumeKey(id:string,digest:string,chapter:number){return `${id}:${digest}:${chapter}`;}
function entries(storage:Pick<Storage,'getItem'>):Entry[]{
 const raw=storage.getItem(readingResumeKey);if(!raw||raw.length>50000)return[];
 const value=JSON.parse(raw);return Array.isArray(value)?value.slice(-128).filter(entry=>typeof entry?.key==='string'&&validKey(entry.key)&&valid(entry.point)).map(entry=>({key:entry.key,point:{offset:entry.point.offset,top:entry.point.top}})):[];
}
export function loadResume(storage:Pick<Storage,'getItem'>,key:string,textLength:number):PassagePoint|null{
 try{const point=entries(storage).find(entry=>entry.key===key)?.point;return point&&point.offset<textLength?point:null;}catch{return null;}
}
export function saveResume(storage:Pick<Storage,'getItem'|'setItem'>,key:string,point:PassagePoint){
 if(!validKey(key)||!valid(point))return false;
 try{let values:Entry[];try{values=entries(storage);}catch{values=[];}storage.setItem(readingResumeKey,JSON.stringify([...values.filter(entry=>entry.key!==key),{key,point}].slice(-128)));return true;}catch{return false;}
}

function textRanges(passage:HTMLElement,text:string){
 if(!text||passage.textContent!==text)return null;
 const doc=passage.ownerDocument,walker=doc.createTreeWalker(passage,4),nodes:{node:Node;start:number;end:number}[]=[];let node:Node|null,offset=0;
 while((node=walker.nextNode())){const end=offset+(node.textContent?.length??0);if(end>offset)nodes.push({node,start:offset,end});offset=end;}
 const range=doc.createRange();return(index:number)=>{
  let low=0,high=nodes.length-1;while(low<high){const mid=(low+high)>>1;if(nodes[mid].end<=index)low=mid+1;else high=mid;}
  const value=nodes[low];if(!value||index<value.start||index>=value.end)return null;
  range.setStart(value.node,index-value.start);range.setEnd(value.node,index-value.start+1);const rect=range.getBoundingClientRect();return rect.height>0?rect:null;
 };
}

/** UTF-16 offset and line inset only; no source text or live DOM is persisted. */
export function capturePassagePoint(passage:HTMLElement,text:string):PassagePoint|null{
 const rectAt=textRanges(passage,text);if(!rectAt)return null;const bounds=passage.getBoundingClientRect(),target=bounds.top+passage.clientTop+1;
 let low=0,high=text.length-1;while(low<high){const mid=(low+high)>>1,rect=rectAt(mid);if(!rect)return null;if(rect.bottom<=target)low=mid+1;else high=mid;}
 const rect=rectAt(low);return rect?{offset:low,top:rect.top-bounds.top}:null;
}
export function restorePassagePoint(passage:HTMLElement,text:string,point:PassagePoint){
 if(!valid(point)||point.offset>=text.length)return false;
 const rect=textRanges(passage,text)?.(point.offset);if(!rect)return false;
 passage.scrollTop+=rect.top-passage.getBoundingClientRect().top-point.top;return true;
}
