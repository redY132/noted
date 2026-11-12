type Context={root:HTMLElement;version:unknown;epoch:number};
export type ReadingPoint={range:Range|null;element:HTMLElement|null;top:number;left:number;scrollTop:number;scrollLeft:number};

/** Short-lived geometry only: callers must not retain DOM ranges in visit history. */
export function captureReadingPoint(root:HTMLElement,scroll:HTMLElement):ReadingPoint|null{
 if(!root.isConnected||(!scroll.scrollTop&&!scroll.scrollLeft))return null;
 const doc=scroll.ownerDocument,win=doc.defaultView!,view=scroll.getBoundingClientRect(),bounds=root.getBoundingClientRect();
 const left=Math.max(view.left,bounds.left),right=Math.min(view.right,bounds.right),top=Math.max(view.top,bounds.top),bottom=Math.min(view.bottom,bounds.bottom);
 const anchor:ReadingPoint={range:null,element:null,top:0,left:0,scrollTop:scroll.scrollTop,scrollLeft:scroll.scrollLeft};
 if(right<=left||bottom<=top)return anchor;
 const x=left+Math.min(24,(right-left)/2),y=top+Math.min(8,(bottom-top)/2);
 const pointDoc=doc as Document&{caretPositionFromPoint?(x:number,y:number):{offsetNode:Node;offset:number}|null;caretRangeFromPoint?(x:number,y:number):Range|null};
 try{
  const point=pointDoc.caretPositionFromPoint?.(x,y);let range:Range|null=null;
  if(point){range=doc.createRange();range.setStart(point.offsetNode,point.offset);range.collapse(true);}
  else range=pointDoc.caretRangeFromPoint?.(x,y)?.cloneRange()??null;
  if(range&&root.contains(range.startContainer)){
   if(range.startContainer.nodeType===3&&range.startOffset<(range.startContainer.nodeValue?.length??0))range.setEnd(range.startContainer,range.startOffset+1);
   const rect=range.getBoundingClientRect();
   if(rect.height){anchor.range=range;anchor.top=rect.top-view.top;anchor.left=rect.left-view.left;}
  }
  if(!anchor.range){
   // Popups and modal backdrops can occlude the hit test. Geometry underneath
   // remains available without hiding a dialog or changing the text selection.
   const stack=doc.elementsFromPoint?.(x,y)??[doc.elementFromPoint?.(x,y)];
   let element=stack.map(el=>el?.closest<HTMLElement>('[data-id]')).find(el=>el&&root.contains(el));
   if(!element){
    const blocks=root.querySelectorAll<HTMLElement>('[data-id]');
    for(let i=blocks.length-1;i>=0;i--){const rect=blocks[i].getBoundingClientRect();if(rect.top<=y&&rect.bottom>y&&rect.left<=x&&rect.right>x){element=blocks[i];break;}}
   }
   if(element){
    const walker=doc.createTreeWalker(element,win.NodeFilter.SHOW_TEXT);let text:Node|null;
    while((text=walker.nextNode())){
     const length=text.nodeValue?.length??0;if(!length)continue;
     const range=doc.createRange();range.selectNodeContents(text);
     if(![...range.getClientRects()].some(rect=>rect.bottom>y&&rect.top<view.bottom))continue;
     let low=0,high=length-1;
     while(low<high){const mid=(low+high)>>1;range.setStart(text,mid);range.setEnd(text,mid+1);if(range.getBoundingClientRect().bottom<=y)low=mid+1;else high=mid;}
     range.setStart(text,low);range.setEnd(text,low+1);const rect=range.getBoundingClientRect();
     if(rect.height){anchor.range=range;anchor.top=rect.top-view.top;anchor.left=rect.left-view.left;break;}
    }
    if(!anchor.range){const rect=element.getBoundingClientRect();anchor.element=element;anchor.top=rect.top-view.top;anchor.left=rect.left-view.left;}
   }
  }
 }catch{ /* A disappearing view falls back to its previous scroll coordinates. */ }
 return anchor;
}

/** Keep a live reading point through width reflow without moving editor selection. */
export function initializeWritingPosition(o:{current():Context|null;scroll:HTMLElement}){
 const scroll=o.scroll,doc=scroll.ownerDocument,win=doc.defaultView!;
 let pending:{context:Context;anchor:ReadingPoint}|null=null,frame=0,restored:{top:number;left:number}|null=null;
 const same=(a:Context,b:Context|null)=>Boolean(b&&b.root.isConnected&&a.root===b.root&&a.version===b.version&&a.epoch===b.epoch);
 function finish(){if(frame)win.cancelAnimationFrame(frame);frame=0;pending=null;for(const name of ['wheel','pointerdown','keydown'])scroll.removeEventListener(name,cancel);}
 function cancel(){finish();restored=null;}
 function capture(){
  const context=o.current();if(!context||!context.root.isConnected||doc.hidden){cancel();return;}
  if(pending&&same(pending.context,context))return;
  cancel();if(!scroll.scrollTop&&!scroll.scrollLeft)return;
  const anchor=captureReadingPoint(context.root,scroll);if(!anchor)return;
  pending={context,anchor};for(const name of ['wheel','pointerdown','keydown'])scroll.addEventListener(name,cancel,{passive:true});
 }
 function restore(){
  if(!pending)return;if(frame)win.cancelAnimationFrame(frame);
  let stable=0,lastSize='',started:number|undefined;
  const tick=(time:number)=>{
   frame=0;const saved=pending;if(!saved||!same(saved.context,o.current())){cancel();return;}
   const {anchor,context}=saved,view=scroll.getBoundingClientRect();let rect:DOMRect|null=null;
   if(anchor.range&&context.root.contains(anchor.range.startContainer))rect=anchor.range.getBoundingClientRect();
   else if(anchor.element&&context.root.contains(anchor.element))rect=anchor.element.getBoundingClientRect();
   if(rect){scroll.scrollTop+=rect.top-view.top-anchor.top;scroll.scrollLeft+=rect.left-view.left-anchor.left;}
   else{scroll.scrollTop=anchor.scrollTop;scroll.scrollLeft=anchor.scrollLeft;}
   restored={top:scroll.scrollTop,left:scroll.scrollLeft};
   const root=context.root.getBoundingClientRect(),size=[view.width,view.height,root.width,root.height].join(':');
   stable=size===lastSize?stable+1:1;lastSize=size;started??=time;
   // Follow the dock's width transition, but release all live ranges promptly.
   if(time-started<600&&stable<2)frame=win.requestAnimationFrame(tick);else finish();
  };
  frame=win.requestAnimationFrame(tick);
 }
 const hidden=()=>{if(doc.hidden)cancel();};doc.addEventListener('visibilitychange',hidden);
 return{capture,restore,cancel,settling:()=>Boolean(pending&&same(pending.context,o.current())),restoredScroll:()=>Boolean(restored&&restored.top===scroll.scrollTop&&restored.left===scroll.scrollLeft),destroy(){cancel();doc.removeEventListener('visibilitychange',hidden);}};
}
