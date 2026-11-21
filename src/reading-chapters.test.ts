import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {initializeChapters,matchingChapters} from './reading-chapters.ts';

const pages=['Opening','Repeated title','Other','Repeated title',''].map(label=>({label,text:'Repeated passage.'}));
test('chapter filtering preserves spine numbers for duplicate titles and fallback labels',()=>{
 assert.deepEqual(matchingChapters(pages,'repeated'),[{number:2,title:'Repeated title'},{number:4,title:'Repeated title'}]);
 assert.deepEqual(matchingChapters(pages,'CHAPTER 5'),[{number:5,title:'Chapter 5'}]);
 assert.deepEqual(matchingChapters(pages,'absent'),[]);
});
test('chapter list filters without navigation or focus loss; explicit keyboard open uses the spine number',()=>{
 const dom=new JSDOM('<div id="host"></div>'),host=dom.window.document.querySelector<HTMLElement>('#host')!,opened:number[]=[],ui=initializeChapters(host,n=>opened.push(n));
 try{
  ui.update(pages,4);const input=host.querySelector('input')!,select=host.querySelector('select')!,button=host.querySelector('button')!;
  assert.equal(select.value,'4');input.focus();input.value='repeated';input.dispatchEvent(new dom.window.Event('input'));
  assert.equal(dom.window.document.activeElement,input);assert.equal(select.options.length,2);assert.equal(select.value,'4');assert.deepEqual(opened,[]);
  select.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));assert.deepEqual(opened,[4]);
  input.value='absent';input.dispatchEvent(new dom.window.Event('input'));assert.equal(button.disabled,true);assert.equal(select.disabled,true);assert.match(host.textContent!,/No matching chapter titles/);
  ui.update(pages,2);assert.equal(button.disabled,true);input.value='';input.dispatchEvent(new dom.window.Event('input'));assert.equal(select.value,'2');assert.equal(button.disabled,false);
  ui.clear();assert.equal(host.querySelector('details')!.hidden,true);assert.equal(input.value,'');
 }finally{dom.window.close();}
});
