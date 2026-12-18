import test from 'node:test';
import assert from 'node:assert/strict';
import { recordVisit, recentIds, shape, noteTile, directFolderMatches } from './dashboard-model.ts';
import { projected, projectPlane, spatialLayout, savedEdges } from './spatial-graph.ts';
import type { NoteSummary, PairState } from './model.ts';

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
test('only direct matching folders can appear in a filtered level',()=>{
 const folders=[{id:'a',parentId:null,name:'Apple'},{id:'b',parentId:'a',name:'Apple pie'},{id:'c',parentId:'b',name:'Apple juice'}];
 assert.deepEqual(directFolderMatches(folders,'a','APP').map(f=>f.id),['b']);
 assert.deepEqual(directFolderMatches(folders,null,'pie'),[]);
});
test('3D projection rotates on two axes and only uses actual visible edges',()=>{
 const edges=[{a:'a',b:'b',connected:true,strength:3},{a:'a',b:'a',connected:true},{a:'b',b:'d',connected:true},{a:'a',b:'c',connected:false}] as PairState[];
 const ids=['a','b','c'];
 assert.deepEqual(savedEdges(ids,edges),[edges[0]]);
 const map=spatialLayout(ids,edges,'a');
 assert.equal(map.size,3);assert.ok([...map.values()].some(v=>v.z!==0));
 assert.notDeepEqual(projected(map.get('b')!,1),projected(map.get('b')!,0));
 assert.equal(projected(map.get('a')!,1).x,0);
 for(const n of map.values())assert.ok(Number.isFinite(projected(n,1).scale));
});

test('force projection is continuous and preserves the starting position at a full turn',()=>{
 const p={id:'note',x:97,y:170};
 const at=(angle:number)=>projectPlane(p,720,370,angle);
 for(const n of [at(0),at(.00001),at(Math.PI*2)]){assert.ok(Math.hypot(p.x-n.x,p.y-n.y)<.01);}
 assert.ok(Math.abs(at(Math.PI/2).x-p.x)>1);
});
