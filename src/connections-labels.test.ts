import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeGraphLabels,graphLabelLines,labelOverlap,type LabelCandidate} from './connections-labels.ts';
const measure=(text:string)=>[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text)].length*6;
test('graph names wrap within two screen-space lines and retain a distinct ending',()=>{
 for(const text of ['Repeated synthetic name','Generated repeated prefix for a deliberately long title with a distinct ending: section 19','Cafe\u0301 実験 👨‍👩‍👧‍👦 '.repeat(30)+'ending']){
  const lines=graphLabelLines(text,measure,180);assert.ok(lines.length<=2);assert.ok(lines.every(line=>measure(line)<=180));
  if(text.endsWith('ending'))assert.ok(lines.at(-1)!.endsWith('ending'));
 }
 assert.deepEqual(graphLabelLines('Short name',measure),['Short name']);assert.deepEqual(graphLabelLines('   ',measure),['Untitled']);
});
test('long unbroken and grapheme-rich titles never split a Unicode grapheme',()=>{
 const family='👨‍👩‍👧‍👦',accent='e\u0301',lines=graphLabelLines((family+accent).repeat(40)+'tail',measure,72);
 assert.ok(lines.every(line=>measure(line)<=72));assert.ok(!lines.join('').includes('\ufffd'));assert.ok(lines.at(-1)!.endsWith('tail'));assert.ok(!lines.some(line=>line.startsWith('\u0301')||line.endsWith('\u200d')));
});
test('priority labels remain visible while incidental collisions are removed without moving nodes',()=>{
 const candidates:LabelCandidate[]=Array.from({length:48},(_,i)=>({id:String(i),x:80+(i%8)*70,y:70+Math.floor(i/8)*45,radius:16,width:150,height:32,priority:i<3})),before=structuredClone(candidates);
 const labels=arrangeGraphLabels(candidates,{x:0,y:36,width:640,height:500});
 assert.deepEqual(candidates,before);assert.equal(labels.length,candidates.length);assert.ok(labels.slice(0,3).every(l=>l.visible));assert.ok(labels.some(l=>!l.visible));
 for(const label of labels.filter(l=>l.visible&&!l.priority))for(const other of labels.filter(l=>l.visible&&l.id!==label.id))assert.equal(labelOverlap(label,other),0);
 assert.deepEqual(arrangeGraphLabels(candidates,{x:0,y:36,width:640,height:500}),labels);
});
test('hover cannot move the open or focused label anchors',()=>{
 const nodes:LabelCandidate[]=Array.from({length:12},(_,i)=>({id:String(i),x:60+i*25,y:150+i%2*30,radius:18,width:140,height:32,priority:i===0||i===7,rank:i===0?0:1}));
 const first=arrangeGraphLabels(nodes,{x:0,y:36,width:390,height:604}),next=arrangeGraphLabels(nodes.map(n=>({...n,priority:n.priority||n.id==='9',rank:n.id==='9'?2:n.rank})),{x:0,y:36,width:390,height:604});
 assert.deepEqual(first.filter(l=>['0','7'].includes(l.id)).map(l=>[l.id,l.x,l.y]),next.filter(l=>['0','7'].includes(l.id)).map(l=>[l.id,l.x,l.y]));assert.ok(next.filter(l=>['0','7','9'].includes(l.id)).every(l=>l.visible));
});
test('priority text survives unavoidable obstacles without changing circle candidates',()=>{
 const nodes:LabelCandidate[]=[{id:'open',x:120,y:160,radius:30,width:150,height:32,priority:true},{id:'other',x:120,y:200,radius:70,width:150,height:32,priority:false}];
 const original=structuredClone(nodes);
 const labels=arrangeGraphLabels(nodes,{x:0,y:36,width:390,height:300},[{x:0,y:40,width:390,height:296}]);
 assert.equal(labels[0].visible,true);assert.equal(labels[1].visible,false);assert.deepEqual(nodes,original);
});
test('crowded priority labels can use nearby free rows without moving earlier labels',()=>{
 const nodes:LabelCandidate[]=['open','focus','hover'].map((id,i)=>({id,x:190+i*5,y:510+i*5,radius:50,width:180,height:32,priority:true,rank:i}));
 const viewport={x:0,y:36,width:390,height:604},obstacles=[{x:0,y:500,width:390,height:90}],first=arrangeGraphLabels(nodes.slice(0,2),viewport,obstacles),labels=arrangeGraphLabels(nodes,viewport,obstacles);
 assert.deepEqual(labels.slice(0,2),first);
 for(const label of labels){assert.equal(label.visible,true);for(const other of labels.filter(l=>l.id!==label.id))assert.equal(labelOverlap(label,other),0);}
});
test('clear space retains incidental names instead of hiding everything',()=>{
 const nodes:LabelCandidate[]=[80,300,520].map((x,i)=>({id:String(i),x,y:100,radius:18,width:110,height:32,priority:i===0}));
 assert.ok(arrangeGraphLabels(nodes,{x:0,y:36,width:640,height:500}).every(l=>l.visible));
});
test('clipped and repeated-name candidates keep their unique IDs and bounded visible anchors',()=>{
 const nodes:LabelCandidate[]=[{id:'a',x:12,y:44,radius:18,width:180,height:32,priority:true},{id:'b',x:378,y:620,radius:18,width:180,height:32,priority:true},{id:'offscreen',x:-500,y:200,radius:18,width:180,height:32,priority:false}];
 const labels=arrangeGraphLabels(nodes,{x:0,y:36,width:390,height:604});
 assert.deepEqual(labels.map(l=>l.id),['a','b','offscreen']);assert.equal(labels[2].visible,false);for(const l of labels.slice(0,2)){assert.ok(l.x>=6&&l.x+l.width<=384);assert.ok(l.y>=42&&l.y+l.height<=634);}
});
