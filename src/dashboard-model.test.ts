import test from 'node:test';
import assert from 'node:assert/strict';
import { recordVisit, recentIds, shape, noteTile, directFolderMatches, edgeAt, cardRelationships } from './dashboard-model.ts';
import { graphNodes, browseForces, boundNodes } from './browse-graph.ts';
import { projectPlane, visibleEdges, rotation } from './spatial-graph.ts';
import type { NoteSummary, DashboardEdge } from './model.ts';

const note:NoteSummary={id:'a',title:'<b>Safe</b>',tags:['<tag>','local'],revision:1,folderId:null,createdAt:'2026-12-04',updatedAt:'2026-12-04'};
test('recent and frequent notes are distinct, bounded, and keep no text',()=>{
 let visits=recordVisit([], 'a');
 for(const id of ['b','a','c','d','e'])visits=recordVisit(visits,id);
 assert.deepEqual(recentIds(visits,'e'),['d','c','a']);
 assert.equal(visits.find(v=>v.id==='a')?.count,2);
 assert.deepEqual(recordVisit(visits,'e'),visits);
 for(let i=0;i<200;i++)visits=recordVisit(visits,String(i));
 assert.equal(visits.length,100);
});
test('tiles encode note data safely and distinguish missing strengths',()=>{
 const tile=noteTile(note,4);
 assert.match(tile,/&lt;b&gt;Safe/); assert.match(tile,/&lt;tag&gt;/); assert.match(tile,/4 of 5/);
 assert.doesNotMatch(noteTile(note),/4 of 5/);
 assert.equal(shape('square'),'square');assert.equal(shape('url(missing)'),'paper');
});
test('larger edge bands respect toolbar buttons and give the top corner priority',()=>{
 assert.equal(edgeAt(360,17,800,false),'top');
 assert.equal(edgeAt(777,320,800,false),'right');
 assert.equal(edgeAt(790,2,800,true),'top');
 assert.equal(edgeAt(100,15,800,true),'');
 assert.equal(edgeAt(730,190,800,false),'');
});
test('cards distinguish saved strength, directional links, and unrelated notes',()=>{
 const edges=[{a:'a',b:'b',strength:4,forward:1,reverse:0},{a:'c',b:'a',strength:null,forward:2,reverse:0}];
 const links=cardRelationships('a',edges);
 const saved=noteTile(note,links.get('b'));
 assert.equal(saved.match(/class="filled"/g)?.length,4);
 assert.match(saved,/4 of 5/);
 const referenced=noteTile(note,links.get('c'));
 assert.match(referenced,/2 incoming/);
 assert.doesNotMatch(referenced,/class="filled"|of 5/);
 assert.match(noteTile(note,cardRelationships('c',edges).get('a')),/2 outgoing/);
 assert.doesNotMatch(noteTile(note),/<i class=|of 5/);
 assert.equal(cardRelationships('c',edges).has('b'),false);
});
test('only direct matching folders can appear in a filtered level',()=>{
 const folders=[{id:'a',parentId:null,name:'Apple'},{id:'b',parentId:'a',name:'Apple pie'},{id:'c',parentId:'b',name:'Apple juice'}];
 assert.deepEqual(directFolderMatches(folders,'a','APP').map(f=>f.id),['b']);
 assert.deepEqual(directFolderMatches(folders,null,'pie'),[]);
});
test('3D projection rotates on two axes and only uses actual visible edges',()=>{
 const saved={a:'a',b:'b',strength:3,forward:0,reverse:0};
 const edges:DashboardEdge[]=[saved,{...saved,b:'a'},{...saved,b:'d'},{...saved,b:'c',strength:null}];
 const ids=['a','b','c'];
 assert.deepEqual(visibleEdges(ids,edges),[edges[0]]);
 edges[3].reverse=2;
 assert.deepEqual(visibleEdges(ids,edges),[edges[0],edges[3]]);
 const nodes=graphNodes(ids,300,200);
 nodes[0].fx=150;nodes[0].fy=100;
 const solve=browseForces(nodes,visibleEdges(ids,edges),300,200);
 for(let i=0;i<100;i++){solve.tick();boundNodes(nodes,300,200);}
 assert.equal(nodes.length,3);
 assert.notDeepEqual(projectPlane(nodes[1],300,200,1),projectPlane(nodes[1],300,200,0));
 const root=projectPlane(nodes[0],300,200,1,true,1);
 assert.deepEqual([root.x,root.y,root.light],[150,100,.5]);
 assert.ok(nodes.every(n=>Number.isFinite(n.x+n.y)));
});

test('the shared projection lights the near side from the upper left',()=>{
 const point={id:'test',x:200,y:50};
 const at=(yaw:number,pitch=0)=>projectPlane(point,200,100,yaw,true,pitch);
 const front=at(-Math.PI/2), back=at(Math.PI/2);
 assert.ok(front.light>back.light && front.scale>back.scale);
 assert.ok(at(Math.PI).light>at(0).light);
 assert.ok(at(-Math.PI/2,Math.PI/2).light>at(-Math.PI/2,-Math.PI/2).light);
 assert.ok(Math.abs(at(Math.PI*1.5).light-front.light)<1e-6);
 assert.deepEqual(visibleEdges(['a','b'],[]),[]);
});

test('rotation draws every screen frame at the same speed, and stops on pause, hide and close',()=>{
 const doc=Object.assign(new EventTarget(),{hidden:false,documentElement:{dataset:{rotation:'on'}}});
 let pending:FrameRequestCallback|undefined;
 const original=new Map<string,PropertyDescriptor|undefined>();
 for(const [key,value] of Object.entries({
   document:doc,performance:{now:()=>0},
   requestAnimationFrame:(cb:FrameRequestCallback)=>{assert.equal(pending,undefined);pending=cb;return 1;},
   cancelAnimationFrame:()=>{pending=undefined;},
 })){
   original.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
   Object.defineProperty(globalThis,key,{value,configurable:true});
 }
 try{
   for(const hz of [60,90,120,144,165,240]){
     let draws=0;
     const spin=rotation(()=>{draws++;});
     spin.start();
     for(let i=1;i<=hz;i++){
       const draw=pending;pending=undefined;
       assert.ok(draw);draw(i*1000/hz);
     }
     assert.equal(draws,hz);
     assert.ok(Math.abs(spin.angle-.16)<1e-7);
     doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
     assert.equal(pending,undefined);
     doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
     assert.ok(pending);
     doc.documentElement.dataset.rotation='off';doc.dispatchEvent(new Event('noted-rotation'));
     assert.equal(pending,undefined);
     doc.documentElement.dataset.rotation='on';doc.dispatchEvent(new Event('noted-rotation'));
     spin.stop();assert.equal(pending,undefined);
   }
 }finally{
   for(const [key,desc] of original)if(desc)Object.defineProperty(globalThis,key,desc);else Reflect.deleteProperty(globalThis,key);
 }
});
test('force projection is continuous and preserves the starting position at a full turn',()=>{
 const p={id:'note',x:97,y:170};
 const at=(angle:number)=>projectPlane(p,720,370,angle);
 for(const n of [at(0),at(.00001),at(Math.PI*2)]){assert.ok(Math.hypot(p.x-n.x,p.y-n.y)<.01);}
 assert.ok(Math.abs(at(Math.PI/2).x-p.x)>1);
});
