import test from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {initializeHotbarFocus} from './hotbar-focus.ts';
test('focused label growth scrolls only its hotbar and releases resize observation on exit',async()=>{
 const dom=new JSDOM('<div id="note"></div><div id="strip"><button>Generated tool</button></div><button id="outside">Outside</button>',{pretendToBeVisual:true});const doc=dom.window.document,strip=doc.querySelector<HTMLElement>('#strip')!,button=strip.querySelector('button')!,note=doc.querySelector<HTMLElement>('#note')!;let callback=()=>{},disconnects=0,width=44;
 Object.defineProperty(dom.window,'ResizeObserver',{value:class{constructor(fn:()=>void){callback=fn;}observe(){}disconnect(){disconnects++;}}});
 strip.getBoundingClientRect=()=>({left:0,right:230} as DOMRect);button.getBoundingClientRect=()=>({left:190-strip.scrollLeft,right:190-strip.scrollLeft+width} as DOMRect);note.scrollTop=100;
 const stop=initializeHotbarFocus(strip),settle=()=>new Promise(r=>dom.window.requestAnimationFrame(()=>r(null)));
 try{button.focus();await settle();assert.equal(strip.scrollLeft,4);width=180;callback();await settle();assert.equal(strip.scrollLeft,140);assert.equal(note.scrollTop,100);doc.querySelector<HTMLElement>('#outside')!.focus();width=300;callback();await settle();assert.equal(strip.scrollLeft,140);assert.ok(disconnects>=2);}finally{stop();dom.window.close();}
});
