import type { ReadingPage } from './reading-model';

export function matchingChapters(pages:ReadingPage[],query:string){
 const needle=query.trim().toLowerCase();
 return pages.map((page,index)=>({number:index+1,title:page.label.trim()||`Chapter ${index+1}`})).filter(chapter=>!needle||chapter.title.toLowerCase().includes(needle));
}

export function initializeChapters(host:HTMLElement,open:(number:number)=>void){
 host.innerHTML='<details class="reading-chapters" hidden><summary>Chapters</summary><label>Find chapter titles<input type="search" maxlength="200" data-reading-chapter-search></label><label>Chapters in reading order<select size="6" data-reading-chapters></select></label><p data-reading-chapter-status role="status" aria-live="polite"></p><button type="button" data-reading-chapter-open>Open chapter</button><p data-reading-resume-help>Reading position is remembered on this device.</p></details>';
 const $=<T extends HTMLElement>(selector:string)=>host.querySelector<T>(selector)!,details=$<HTMLDetailsElement>('details'),input=$<HTMLInputElement>('input'),picker=$<HTMLSelectElement>('select'),button=$<HTMLButtonElement>('button');
 let pages:ReadingPage[]=[],current=1;
 function render(){
  const values=matchingChapters(pages,input.value);picker.replaceChildren();
  for(const value of values){const option=host.ownerDocument.createElement('option');option.value=String(value.number);option.textContent=`${value.number}. ${value.title}`;picker.append(option);}
  picker.value=String(current);if(picker.selectedIndex<0&&values.length)picker.selectedIndex=0;
  button.disabled=!values.length;picker.disabled=!values.length;
  $('[data-reading-chapter-status]').textContent=values.length?`${values.length} of ${pages.length} chapters. Current chapter ${current}.`:'No matching chapter titles.';
 }
 input.oninput=render;button.onclick=()=>{const number=Number(picker.value);if(pages[number-1])open(number);};
 picker.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();button.click();}};
 return{update(values:ReadingPage[],number:number){pages=values;current=number;details.hidden=!values.length;render();},clear(){input.value='';pages=[];details.hidden=true;details.open=false;render();},unavailable(){$('[data-reading-resume-help]').textContent='Reading position cannot be saved on this device. Chapter navigation and saved annotations still work.';}};
}
