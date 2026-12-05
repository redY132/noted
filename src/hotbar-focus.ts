/** Reveal expanded focused tools inside their strip without scrolling the note. */
export function initializeHotbarFocus(strip:HTMLElement){
 const win=strip.ownerDocument.defaultView!;let active:HTMLElement|null=null,frame=0,destroyed=false;
 function reveal(){frame=0;if(destroyed||!active||strip.ownerDocument.activeElement!==active)return;const r=active.getBoundingClientRect(),s=strip.getBoundingClientRect();if(r.left<s.left)strip.scrollLeft+=r.left-s.left;else if(r.right>s.right)strip.scrollLeft+=r.right-s.right;}
 const schedule=()=>{if(!frame&&!destroyed)frame=win.requestAnimationFrame(reveal);};
 const observer=typeof win.ResizeObserver==='function'?new win.ResizeObserver(schedule):null;
 function focus(){const target=strip.ownerDocument.activeElement;if(!(target instanceof win.HTMLElement)||!strip.contains(target))return;active=target;observer?.disconnect();observer?.observe(strip);observer?.observe(target);schedule();}
 function blur(event:FocusEvent){if(event.relatedTarget instanceof win.Node&&strip.contains(event.relatedTarget))return;active=null;observer?.disconnect();if(frame)win.cancelAnimationFrame(frame);frame=0;}
 strip.addEventListener('focusin',focus);strip.addEventListener('focusout',blur);strip.addEventListener('transitionend',schedule);win.addEventListener('resize',schedule);
 return()=>{destroyed=true;active=null;observer?.disconnect();if(frame)win.cancelAnimationFrame(frame);strip.removeEventListener('focusin',focus);strip.removeEventListener('focusout',blur);strip.removeEventListener('transitionend',schedule);win.removeEventListener('resize',schedule);};
}
