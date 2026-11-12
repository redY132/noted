import type { NoteReadingPoint } from './note-view-state.ts';

/** Cache numbers, never a note body, editor, DOM node or live Range. */
export function initializeReadingResize(o:{scroll:HTMLElement;stamp():string|null;capture():NoteReadingPoint|null;restore(point:NoteReadingPoint):void;settling?():boolean;restoredScroll?():boolean;interrupt?():void}){
 const doc=o.scroll.ownerDocument,win=doc.defaultView!;
 let cached:{stamp:string;point:NoteReadingPoint}|null=null,frame=0,destroyed=false;
 function cancel(){if(frame)win.cancelAnimationFrame(frame);frame=0;cached=null;}
 function sample(){
  if(destroyed||frame||doc.hidden||(cached&&o.restoredScroll?.()))return;
  frame=win.requestAnimationFrame(()=>{
   frame=0;const stamp=o.stamp();if(!stamp||doc.hidden){cached=null;return;}
   if(o.settling?.()){sample();return;}
   if(cached&&o.restoredScroll?.())return;
   const point=o.capture();cached=point&&o.stamp()===stamp?{stamp,point:{position:point.position,top:point.top,left:point.left}}:null;
  });
 }
 function refresh(){cancel();sample();}
 function changed(){o.interrupt?.();refresh();}
 function resize(){
  const saved=cached;
  if(!destroyed&&!doc.hidden&&saved&&saved.stamp===o.stamp())o.restore(saved.point);
  else cached=null;
  sample();
 }
 const visibility=()=>{if(doc.hidden)cancel();else sample();};
 o.scroll.addEventListener('scroll',sample,{passive:true});
 for(const event of ['wheel','pointerdown','keydown'])o.scroll.addEventListener(event,changed,{passive:true});
 win.addEventListener('resize',resize);doc.addEventListener('visibilitychange',visibility);sample();
 return{changed,refresh,cancel,destroy(){destroyed=true;cancel();o.scroll.removeEventListener('scroll',sample);for(const event of ['wheel','pointerdown','keydown'])o.scroll.removeEventListener(event,changed);win.removeEventListener('resize',resize);doc.removeEventListener('visibilitychange',visibility);}};
}
