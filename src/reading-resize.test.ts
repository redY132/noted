import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { initializeReadingResize } from './reading-resize.ts';

function fixture(){
 const dom=new JSDOM('<div id="scroll"></div>',{pretendToBeVisual:true}),doc=dom.window.document,scroll=doc.querySelector<HTMLElement>('#scroll')!;
 let stamp:string|null='synthetic-note:0:0',point:{position:number;top:number;left:number}|null={position:12,top:8,left:24},hidden=false,next=0,captures=0,settling=false,restoredScroll=false;
 const frames=new Map<number,FrameRequestCallback>(),restored:unknown[]=[];
 dom.window.requestAnimationFrame=callback=>{frames.set(++next,callback);return next;};dom.window.cancelAnimationFrame=id=>{frames.delete(id);};Object.defineProperty(doc,'hidden',{get:()=>hidden});
 const ui=initializeReadingResize({scroll,stamp:()=>stamp,capture:()=>{captures++;return point;},restore:p=>restored.push(p),settling:()=>settling,restoredScroll:()=>restoredScroll,interrupt:()=>{settling=false;restoredScroll=false;}});
 return{dom,doc,scroll,ui,restored,captures:()=>captures,queued:()=>frames.size,point:()=>point,changeStamp:(value:string|null)=>stamp=value,setPoint:(value:typeof point)=>point=value,setSettling:(value:boolean)=>settling=value,setRestored:(value:boolean)=>restoredScroll=value,hide:(value:boolean)=>{hidden=value;doc.dispatchEvent(new dom.window.Event('visibilitychange'));},resize:()=>dom.window.dispatchEvent(new dom.window.Event('resize')),flush(){const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback(0);},close(){ui.destroy();dom.window.close();}};
}

test('viewport reading samples coalesce and retain only copied numeric positions',()=>{
 const h=fixture();try{
  for(let i=0;i<40;i++)h.scroll.dispatchEvent(new h.dom.window.Event('scroll'));assert.equal(h.queued(),1);h.flush();assert.equal(h.captures(),1);
  h.point()!.position=99;h.resize();assert.deepEqual(h.restored,[{position:12,top:8,left:24}]);assert.equal(h.queued(),1);
 }finally{h.close();}
});
test('navigation, document changes and explicit input supersede an earlier resize anchor',()=>{
 const h=fixture();try{
  h.flush();h.changeStamp('synthetic-note:0:1');h.resize();assert.equal(h.restored.length,0);h.flush();
  for(const event of ['wheel','pointerdown','keydown']){
   h.scroll.dispatchEvent(new h.dom.window.Event(event));h.resize();assert.equal(h.restored.length,0);h.flush();
  }
  h.setPoint({position:42,top:12,left:30});h.ui.changed();h.flush();h.resize();assert.deepEqual(h.restored,[{position:42,top:12,left:30}]);
  h.ui.cancel();h.changeStamp(null);h.resize();h.flush();assert.equal(h.restored.length,1);
 }finally{h.close();}
});
test('hidden and disposed reading views release their cached position and queued work',()=>{
 const h=fixture();try{
  h.flush();h.hide(true);h.resize();assert.equal(h.restored.length,0);assert.equal(h.queued(),0);
  h.hide(false);h.setPoint({position:32,top:8,left:24});h.flush();h.resize();assert.deepEqual(h.restored,[{position:32,top:8,left:24}]);
  h.ui.destroy();assert.equal(h.queued(),0);h.resize();h.scroll.dispatchEvent(new h.dom.window.Event('scroll'));assert.equal(h.queued(),0);assert.equal(h.restored.length,1);
 }finally{h.close();}
});

test('resize-owned scrolls retain one logical anchor until the user moves to another passage',()=>{
 const h=fixture();try{
  h.flush();h.setPoint({position:99,top:8,left:24});h.setRestored(true);h.resize();h.scroll.dispatchEvent(new h.dom.window.Event('scroll'));h.flush();h.resize();
  assert.deepEqual(h.restored,[{position:12,top:8,left:24},{position:12,top:8,left:24}]);assert.equal(h.captures(),1);
  h.scroll.dispatchEvent(new h.dom.window.Event('wheel'));h.flush();h.resize();assert.deepEqual(h.restored[2],{position:99,top:8,left:24});
 }finally{h.close();}
});
test('a new view waits for bounded settling before taking its first numeric anchor',()=>{
 const h=fixture();try{
  h.setSettling(true);h.flush();assert.equal(h.captures(),0);assert.equal(h.queued(),1);h.setSettling(false);h.flush();assert.equal(h.captures(),1);assert.equal(h.queued(),0);
 }finally{h.close();}
});

test('navigation refresh waits for settling without cancelling the owned restoration',()=>{
 const h=fixture();try{
  h.flush();h.setSettling(true);h.ui.refresh();h.flush();assert.equal(h.captures(),1);assert.equal(h.queued(),1);
  h.setSettling(false);h.flush();assert.equal(h.captures(),2);assert.equal(h.queued(),0);
 }finally{h.close();}
});
