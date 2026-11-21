import {createPageLayer} from './reading-page-layer';
import {getDocument,GlobalWorkerOptions,AnnotationMode,type RenderTask} from 'pdfjs-dist';
import workerURL from 'pdfjs-dist/build/pdf.worker.mjs?url';
import type {ReadingPage} from './reading-model';
GlobalWorkerOptions.workerSrc=workerURL;
export async function openPdf(bytes:Uint8Array,signal?:AbortSignal){
 const task=getDocument({data:new Uint8Array(bytes),useSystemFonts:true,useWasm:false,useWorkerFetch:false,disableAutoFetch:true,disableStream:true,disableRange:true,enableXfa:false,stopAtErrors:true,maxImageSize:10000000});
 const abort=()=>{void task.destroy();};signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 let doc;try{doc=await task.promise;}catch(error){signal?.removeEventListener('abort',abort);await task.destroy();throw error;}if(doc.numPages>2000){signal?.removeEventListener('abort',abort);await task.destroy();throw Error('PDF exceeds the 2,000-page limit.');}
 let render:RenderTask|undefined,epoch=0;
 return{
  count:doc.numPages,
  async page(number:number):Promise<ReadingPage>{const page=await doc.getPage(number),content=await page.getTextContent();let text='';for(const item of content.items){if('str'in item)text+=item.str+(item.hasEOL?'\n':' ');if(text.length>2000000)throw Error('PDF page text exceeds limit.');}return{label:`Page ${number}`,text};},
  async render(number:number,canvas:HTMLCanvasElement,width:number,stage:HTMLElement,expectedText:string){const ticket=++epoch;render?.cancel();const page=await doc.getPage(number);if(ticket!==epoch)return;const base=page.getViewport({scale:1}),scale=Math.min(2,Math.max(200,Math.min(width,1000))/base.width),viewport=page.getViewport({scale});if(viewport.width*viewport.height>10000000)throw Error('PDF page dimensions exceed the supported limit.');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);render=page.render({canvas,viewport,annotationMode:AnnotationMode.DISABLE});try{await render.promise;}catch(error){if((error as Error).name!=='RenderingCancelledException')throw error;}if(ticket!==epoch)return;return createPageLayer(stage,await page.getTextContent(),viewport,expectedText);},
  async destroy(){epoch++;signal?.removeEventListener('abort',abort);render?.cancel();await task.destroy();},
 };
}
