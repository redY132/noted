import {invoke} from '@tauri-apps/api/core';
import {api,browserPreview} from './api';
import {readingDigest,validateReading,validateReadingBytes,type ReadingSource,type ReadingSummary} from './reading-model';
let database:Promise<IDBDatabase>|undefined;
function db(){return database??=new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('noted-reading-preview-v1',1);r.onupgradeneeded=()=>{r.result.createObjectStore('sources',{keyPath:'id'});r.result.createObjectStore('bytes');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('Reading storage unavailable.'));});}
async function request<T>(name:string,mode:IDBTransactionMode,fn:(store:IDBObjectStore)=>IDBRequest){const database=await db();return new Promise<T>((resolve,reject)=>{const tx=database.transaction(name,mode),r=fn(tx.objectStore(name));let value:T;r.onsuccess=()=>{value=r.result;};tx.oncomplete=()=>resolve(value);tx.onabort=tx.onerror=()=>reject(Error('Reading storage failed; retry before closing.'));});}
const native=<T>(command:string,args:Record<string,unknown>={})=>invoke<T>(command,args);
export const readingAPI={
 list:async()=>{if(!browserPreview)return native<ReadingSummary[]>('reading_list');const database=await db();return new Promise<ReadingSummary[]>((resolve,reject)=>{const tx=database.transaction(['sources','bytes']),r=tx.objectStore('sources').openCursor(),values:ReadingSummary[]=[];r.onsuccess=()=>{const cursor=r.result;if(cursor){const value:ReadingSummary={id:cursor.value.id,title:cursor.value.title,kind:cursor.value.kind,position:cursor.value.position,copyPresent:false};values.push(value);if(values.length>1000){tx.abort();return;}const presence=tx.objectStore('bytes').count(value.id);presence.onsuccess=()=>value.copyPresent=presence.result>0;cursor.continue();}};tx.oncomplete=()=>resolve(values);tx.onabort=tx.onerror=()=>reject(Error('Reading library exceeds its limit or is unavailable.'));});},
 load:async(id:string)=>{const s=browserPreview?await request<ReadingSource>('sources','readonly',s=>s.get(id)):await native<ReadingSource>('reading_load',{id});if(!s)throw Error('Reading source is unavailable.');validateReading(s);return s;},
 import:async(title:string,kind:'pdf'|'epub',bytes:Uint8Array)=>{
  validateReadingBytes(bytes,kind);if(!browserPreview)return native<ReadingSource>('reading_import',{title,kind,bytes:[...bytes]});
  if((await readingAPI.list()).length>=1000)throw Error('Reading library is limited to 1,000 sources.');
  const note=await api.createNote('Reading source',null),source:ReadingSource={id:note.id,title,kind,digest:await readingDigest(bytes),revision:1,position:1,annotations:[]};validateReading(source);
  await request('bytes','readwrite',s=>s.put(bytes,source.id));await request('sources','readwrite',s=>s.put(source));return source;
 },
 bytes:async(id:string)=>{if(!browserPreview)return new Uint8Array(await native<number[]>('reading_bytes',{id}));const source=await readingAPI.load(id),bytes=await request<Uint8Array>('bytes','readonly',s=>s.get(id));if(!bytes||await readingDigest(bytes)!==source.digest)throw Error('Source copy missing or damaged. Repair with the identical original file.');return bytes;},
 save:async(source:ReadingSource)=>{
  validateReading(source);if(!browserPreview)return native<ReadingSource>('reading_save',{source,expectedRevision:source.revision});
  const database=await db();return new Promise<ReadingSource>((resolve,reject)=>{const tx=database.transaction('sources','readwrite'),s=tx.objectStore('sources'),r=s.get(source.id);let next:ReadingSource;r.onsuccess=()=>{const old=r.result as ReadingSource;if(!old||old.revision!==source.revision||old.digest!==source.digest||old.kind!==source.kind||old.title!==source.title||old.annotations.some(a=>!source.annotations.some(n=>n.id===a.id&&n.page===a.page&&n.start===a.start&&n.end===a.end&&n.quote===a.quote))){tx.abort();return;}next={...structuredClone(source),revision:source.revision+1};s.put(next);};tx.oncomplete=()=>resolve(next);tx.onabort=tx.onerror=()=>reject(Error('Reading annotations changed elsewhere; reopen before saving.'));});
 },
 repair:async(id:string,bytes:Uint8Array)=>{const source=await readingAPI.load(id);validateReadingBytes(bytes,source.kind);if(await readingDigest(bytes)!==source.digest)throw Error('Repair requires the byte-identical original.');if(!browserPreview)return native<void>('reading_repair',{id,bytes:[...bytes]});await request('bytes','readwrite',s=>s.put(bytes,id));},
};
