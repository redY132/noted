import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { captureReadingPoint, initializeWritingPosition } from './writing-position.ts';

function fixture(occluded=false){
 const dom=new JSDOM('<button id="popup">Appearance</button><div id="scroll"><div id="editor"><p data-id="synthetic">Synthetic reading point</p></div></div>',{pretendToBeVisual:true});
 const doc=dom.window.document,scroll=doc.querySelector<HTMLElement>('#scroll')!,root=doc.querySelector<HTMLElement>('#editor')!;
 let absoluteTop=212,version={},epoch=0,frames=new Map<number,FrameRequestCallback>(),next=0;
 dom.window.requestAnimationFrame=callback=>{frames.set(++next,callback);return next;};dom.window.cancelAnimationFrame=id=>{frames.delete(id);};
 scroll.scrollTop=200;scroll.getBoundingClientRect=()=>new dom.window.DOMRect(0,0,700,400);root.getBoundingClientRect=()=>new dom.window.DOMRect(0,-200,700,2000);
 dom.window.Range.prototype.getBoundingClientRect=()=>new dom.window.DOMRect(24,absoluteTop-scroll.scrollTop,8,20);
 dom.window.Range.prototype.getClientRects=()=>[new dom.window.DOMRect(24,absoluteTop-scroll.scrollTop,8,20)] as unknown as DOMRectList;
 Object.defineProperty(doc,'caretRangeFromPoint',{value:()=>{const range=doc.createRange();range.setStart((occluded?doc.querySelector('#popup'):root.querySelector('p'))!.firstChild!,3);range.collapse(true);return range;}});
 Object.defineProperty(doc,'elementsFromPoint',{value:()=>[doc.querySelector('#popup'),root.querySelector('p'),root,scroll,doc.body],configurable:true});
 const position=initializeWritingPosition({scroll,current:()=>({root,version,epoch})});
 return{dom,doc,scroll,root,position,move:(value:number)=>absoluteTop=value,change:()=>version={},jump:()=>epoch++,flush(time=0){const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback(time);},queued:()=>frames.size,close(){position.destroy();dom.window.close();}};
}
test('width reflow retains the live reading point and leaves text selection untouched',()=>{
 const h=fixture();try{
  const selection=h.dom.window.getSelection()!,range=h.doc.createRange();range.selectNodeContents(h.root.querySelector('p')!);selection.addRange(range);const selected=selection.toString();
  h.position.capture();h.move(400);h.position.restore();h.flush();assert.equal(h.scroll.scrollTop,388);
  h.move(450);h.flush();assert.equal(h.scroll.scrollTop,438);assert.equal(selection.toString(),selected);assert.equal(h.queued(),0);
 }finally{h.close();}
});
test('rapid width changes keep one original anchor and respect subsequent user navigation',()=>{
 const h=fixture();try{
  h.position.capture();h.move(400);h.position.restore();h.position.capture();h.move(500);h.position.restore();assert.equal(h.queued(),1);
  h.flush();h.flush();assert.equal(h.scroll.scrollTop,488);
  h.position.capture();h.move(600);h.position.restore();h.scroll.dispatchEvent(new h.dom.window.Event('wheel'));h.flush();assert.equal(h.scroll.scrollTop,488);assert.equal(h.queued(),0);
  h.position.capture();h.move(700);h.position.restore();h.jump();h.flush();assert.equal(h.scroll.scrollTop,488);
  h.position.capture();h.move(800);h.position.restore();h.change();h.flush();assert.equal(h.scroll.scrollTop,488);
 }finally{h.close();}
});
test('an occluding popup uses underlying text geometry without changing focus or selection',()=>{
 const h=fixture(true);try{
  h.doc.querySelector<HTMLButtonElement>('#popup')!.focus();h.position.capture();h.move(400);h.position.restore();h.flush();h.flush();
  assert.equal(h.scroll.scrollTop,388);assert.equal(h.doc.activeElement?.id,'popup');
 }finally{h.close();}
});
test('top-of-note width changes do not scroll past the title and disposal cancels pending frames',()=>{
 const h=fixture();try{
  h.scroll.scrollTop=0;h.position.capture();h.move(400);h.position.restore();assert.equal(h.queued(),0);assert.equal(h.scroll.scrollTop,0);
  h.scroll.scrollTop=200;h.position.capture();h.position.restore();h.position.destroy();assert.equal(h.queued(),0);
 }finally{h.close();}
});

test('modal backdrops can hide hit targets without hiding the underlying reading geometry',()=>{
 const h=fixture(true);try{
  Object.defineProperty(h.doc,'elementsFromPoint',{value:()=>[h.doc.querySelector('#popup')],configurable:true});
  h.root.querySelector<HTMLElement>('p')!.getBoundingClientRect=()=>new h.dom.window.DOMRect(0,-12,700,80);
  const point=captureReadingPoint(h.root,h.scroll);assert.equal(point?.range?.startContainer,h.root.querySelector('p')!.firstChild);
  h.position.capture();h.move(400);h.position.restore();h.flush();h.flush();assert.equal(h.scroll.scrollTop,388);
 }finally{h.close();}
});

test('a changing dock width is followed until settled and new input cancels remaining restoration',()=>{
 const h=fixture();let width=700;
 try{
  h.root.getBoundingClientRect=()=>new h.dom.window.DOMRect(0,-h.scroll.scrollTop,width,2000);
  h.position.capture();h.move(300);h.position.restore();h.flush();
  width=750;h.move(350);h.flush();assert.equal(h.queued(),1);
  width=800;h.move(450);h.flush();h.flush();assert.equal(h.scroll.scrollTop,438);assert.equal(h.queued(),0);
  for(const event of ['pointerdown','keydown']){
   h.position.capture();h.move(600);h.position.restore();h.scroll.dispatchEvent(new h.dom.window.Event(event));h.flush();assert.equal(h.scroll.scrollTop,438);assert.equal(h.queued(),0);
  }
 }finally{h.close();}
});

test('settled restoration reports only numeric scroll ownership and cancellation clears it',()=>{
 const h=fixture();try{
  h.position.capture();assert.equal(h.position.settling(),true);h.move(400);h.position.restore();h.flush();h.flush();assert.equal(h.position.settling(),false);assert.equal(h.position.restoredScroll(),true);
  h.scroll.scrollTop+=10;assert.equal(h.position.restoredScroll(),false);h.scroll.scrollTop-=10;assert.equal(h.position.restoredScroll(),true);h.position.cancel();assert.equal(h.position.restoredScroll(),false);assert.equal(h.queued(),0);
 }finally{h.close();}
});

test('settling uses elapsed time rather than a display-rate assumption and remains bounded',()=>{
 const h=fixture();let width=700;
 try{
  h.root.getBoundingClientRect=()=>new h.dom.window.DOMRect(0,-h.scroll.scrollTop,width,2000);h.position.capture();h.position.restore();
  for(let i=0;i<70;i++){width=700+i;h.move(400+i);h.flush(i*4);}assert.equal(h.queued(),1);assert.equal(h.scroll.scrollTop,457);h.flush(280);assert.equal(h.queued(),0);
  h.position.capture();h.position.restore();for(let i=0;i<160;i++){width=800+i;h.move(500+i);h.flush(i*4);}assert.equal(h.queued(),0);assert.equal(h.position.settling(),false);
 }finally{h.close();}
});
