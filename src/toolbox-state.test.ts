import test from 'node:test';import assert from 'node:assert/strict';
import {readToolbox,matchingTools} from './toolbox-state.ts';
test('hotbar preferences preserve explicit empty pins, order and visibility, rejecting stale commands and malformed usage',()=>{
 const state=readToolbox({getItem:()=>JSON.stringify({version:1,pins:['italic','stale','bold','italic'],visible:false,uses:{italic:8,bold:Infinity,stale:100}})},['bold','italic']);
 assert.deepEqual(state,{version:1,pins:['italic','bold'],visible:false,uses:{italic:8}});
 assert.deepEqual(readToolbox({getItem:()=>'{broken'},['bold']).pins,['bold']);
 assert.deepEqual(readToolbox({getItem(){throw Error('Denied');}},['bold']).pins,['bold']);
 assert.deepEqual(readToolbox({getItem:()=>'{"version":1,"pins":[]}'},['bold']).pins,[]);
});
test('tool search matches all words across descriptions, filters categories and recommends by local frequency stably',()=>{
 const tools=[{id:'a',label:'Paragraph appearance',detail:'Typeface and spacing',category:'Text'},{id:'b',label:'Schemas',detail:'Reusable paragraph rules',category:'Layout'},{id:'c',label:'Bold',detail:'Selected text',category:'Text'}];
 assert.deepEqual(matchingTools(tools,'paragraph rules','All',{}).map(t=>t.id),['b']);
 assert.deepEqual(matchingTools(tools,'paragraph','Text',{}).map(t=>t.id),['a']);
 assert.deepEqual(matchingTools(tools,'','Recommended',{c:2}).map(t=>t.id),['c','a','b']);
 assert.deepEqual(matchingTools(tools,'no match','All',{}),[]);
});
