import {createPageLayer} from './reading-page-layer';
import {getDocument,GlobalWorkerOptions,AnnotationMode,PDFWorker,type RenderTask} from 'pdfjs-dist';
import workerURL from 'pdfjs-dist/build/pdf.worker.mjs?url';
import type {ReadingPage} from './reading-model';
GlobalWorkerOptions.workerSrc=workerURL;
export async function openPdf(bytes:Uint8Array,signal?:AbortSignal,searchWorker=false){
 let owned:PDFWorker|undefined;
 if(searchWorker){owned=new PDFWorker();let cancel:(()=>void)|undefined;const stopped=new Promise<never>((_,reject)=>{cancel=()=>{owned?.destroy();reject(new DOMException('PDF search canceled.','AbortError'));};signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();});try{await Promise.race([owned.promise,stopped]);if(typeof Worker==='undefined'||!(owned.port instanceof Worker))throw Error('PDF search requires a separate browser worker. Reading can continue without search.');}catch(error){owned.destroy();throw error;}finally{if(cancel)signal?.removeEventListener('abort',cancel);}}
 const task=getDocument({data:new Uint8Array(bytes),worker:owned,useSystemFonts:true,useWasm:false,useWorkerFetch:false,disableAutoFetch:true,disableStream:true,disableRange:true,enableXfa:false,stopAtErrors:true,maxImageSize:10000000});
 let closed=false,rejectStopped:((error:Error)=>void)|undefined,cleanup:Promise<void>|undefined;const stopped=new Promise<never>((_,reject)=>{rejectStopped=reject;});void stopped.catch(()=>{});
 const stop=()=>{closed=true;rejectStopped?.(new DOMException('PDF closed.','AbortError'));cleanup??=task.destroy().catch(()=>{});if(owned)owned.destroy();};
 const abort=()=>{stop();};signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 let doc;try{doc=await Promise.race([task.promise,stopped]);}catch(error){signal?.removeEventListener('abort',abort);if(owned){stop();}else await task.destroy();throw error;}if(doc.numPages>2000){signal?.removeEventListener('abort',abort);stop();if(!owned)await cleanup;throw Error('PDF exceeds the 2,000-page limit.');}
 let render:RenderTask|undefined,epoch=0;
 return{
  count:doc.numPages,
  async page(number:number):Promise<ReadingPage>{if(closed)throw new DOMException('PDF closed.','AbortError');const page=await Promise.race([doc.getPage(number),stopped]),content=await Promise.race([page.getTextContent(),stopped]);let text='',items=0;for(const item of content.items){if(closed||signal?.aborted)throw new DOMException('PDF closed.','AbortError');if('str'in item)text+=item.str+(item.hasEOL?'\n':' ');if(text.length>2000000)throw Error('PDF page text exceeds limit.');if(++items%512===0)await new Promise(resolve=>setTimeout(resolve,0));}return{label:`Page ${number}`,text};},
  async render(number:number,canvas:HTMLCanvasElement,width:number,stage:HTMLElement,expectedText:string){const ticket=++epoch;render?.cancel();const page=await doc.getPage(number);if(ticket!==epoch)return;const base=page.getViewport({scale:1}),scale=Math.min(2,Math.max(200,Math.min(width,1000))/base.width),viewport=page.getViewport({scale});if(viewport.width*viewport.height>10000000)throw Error('PDF page dimensions exceed the supported limit.');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);render=page.render({canvas,viewport,annotationMode:AnnotationMode.DISABLE});try{await render.promise;}catch(error){if((error as Error).name!=='RenderingCancelledException')throw error;}if(ticket!==epoch)return;return createPageLayer(stage,await page.getTextContent(),viewport,expectedText);},
  async destroy(){closed=true;epoch++;signal?.removeEventListener('abort',abort);render?.cancel();rejectStopped?.(new DOMException('PDF closed.','AbortError'));cleanup??=task.destroy().catch(()=>{});if(owned){let timer:ReturnType<typeof setTimeout>|undefined;try{await Promise.race([cleanup,new Promise<void>(resolve=>timer=setTimeout(resolve,250))]);}finally{clearTimeout(timer);owned.destroy();}}else await cleanup;},
 };
}
