import test from 'node:test';
import assert from 'node:assert/strict';
import { recordVisit, recentIds, shape, noteTile, directFolderMatches, edgeAt, cardRelationships } from './dashboard-model.ts';
import { projected, projectPlane, spatialLayout, visibleEdges } from './spatial-graph.ts';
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
 const map=spatialLayout(ids,edges,'a');
 assert.equal(map.size,3);assert.ok([...map.values()].some(v=>v.z!==0));
 assert.notDeepEqual(projected(map.get('b')!,1),projected(map.get('b')!,0));
 assert.equal(projected(map.get('a')!,1).x,0);
 for(const n of map.values())assert.ok(Number.isFinite(projected(n,1).scale));
});

test('dashboard light stays above and left as a node turns from front to back',()=>{
 const point={x:0,y:0,z:1};
 const front=projected(point,0,0), back=projected(point,Math.PI,0);
 assert.ok(front.light>back.light && front.scale>back.scale);
 assert.ok(projected(point,-Math.PI/2,0).light>projected(point,Math.PI/2,0).light);
 assert.ok(projected(point,0,Math.PI/2).light>projected(point,0,-Math.PI/2).light);
 assert.ok(Math.abs(projected(point,Math.PI*2,0).light-front.light)<1e-6);
 assert.equal(projected({x:0,y:0,z:0},2).light,.5);
 assert.deepEqual(visibleEdges(['a','b'],[]),[]);
});
test('force projection is continuous and preserves the starting position at a full turn',()=>{
 const p={id:'note',x:97,y:170};
 const at=(angle:number)=>projectPlane(p,720,370,angle);
 for(const n of [at(0),at(.00001),at(Math.PI*2)]){assert.ok(Math.hypot(p.x-n.x,p.y-n.y)<.01);}
 assert.ok(Math.abs(at(Math.PI/2).x-p.x)>1);
});
