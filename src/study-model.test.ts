import test from 'node:test';
import assert from 'node:assert/strict';
import type { Note } from './model.ts';
import { dueReviews, enroll, INTERVALS, makeTest, matchesAnswer, rateReview, readSchedule, studyKey, writeSchedule, type Review } from './study-model.ts';
import { localCalendarDate } from './review-calendar.ts';
const date = (day: number) => new Date(2026, 2, day, 12);
function note(id: string, lines: string[]): Note {
  return {id,title:id,folderId:null,tags:[],revision:1,revisionToken:'synthetic',createdAt:'',updatedAt:'',formatVersion:1,presentation:{schemaId:'default'},content:{type:'doc',content:lines.map(text=>({type:'paragraph',content:[{type:'text',text}]}))}};
}

test('recall interval increases to 60 days and lapses come back sooner on the local calendar', () => {
  let s = enroll(date(7));
  assert.equal(s.due, '2026-03-07');
  for (let i = 0; i < 9; i++) {
    const expected = date(7);
    expected.setDate(expected.getDate() + INTERVALS[Math.min(i, 5)]!);
    s = rateReview(s, 'remembered', date(7));
    assert.equal(s.due, localCalendarDate(expected));
  }
  assert.deepEqual(rateReview(s,'hard',date(7)),{level:4,due:'2026-04-06'});
  assert.deepEqual(rateReview(s,'again',date(7)),{level:0,due:'2026-03-08'});
  const notes = [{id:'a',title:'A'},{id:'b',title:'B'},{id:'c',title:'C'}];
  assert.deepEqual(dueReviews(notes,{a:{due:'2026-03-09',level:0},b:{due:'2026-03-01',level:2}}, date(8)).map(n=>n.id), ['b']);
});
test('study schedules are scoped and store only note IDs, levels and dates', () => {
  const values = new Map<string,string>();
  const store = {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>void values.set(k,v)};
  writeSchedule(store, 'workspace-A', {a:enroll(date(7))});
  assert.equal(readSchedule(store,'workspace-A').a?.due,'2026-03-07');
  assert.equal(readSchedule(store,'workspace-B').a,undefined);
  values.set(studyKey('corrupt'),JSON.stringify({a:{level:99,due:'2026-03-07'}}));
  assert.throws(()=>readSchedule(store,'corrupt'),/Invalid/);
});
test('test combines selected notes fairly, grounds answers in source text and avoids duplicate prompts', () => {
  const A = note('A',['A queue is a collection that removes the oldest item first.','A stack is a collection that removes the newest item first.']);
  const B = note('B',['A graph is a set of vertices and edges connecting them.','A tree is a connected graph with no cycles.']);
  const cs = makeTest([A,B,A], 3);
  assert.deepEqual(cs.map(q=>q.noteId), ['A','B','A']);
  assert.equal(cs[0]?.answer,'A queue');
  assert.ok(cs.every(q=>q.source.includes(q.answer)));
  assert.ok(cs.every(q=>!q.prompt.includes(q.answer)));
  assert.equal(makeTest([A,note('copy',[cs[0]!.source])],24).length,2);
  assert.equal(makeTest([note('empty',['Short scrap'])],12).length,0);
  assert.ok(matchesAnswer(' A QUEUE. ', 'A queue'));
  assert.ok(!matchesAnswer('C++', 'C'));
  assert.ok(!matchesAnswer('   ', 'A queue'));
});
test('heading recall uses the next saved paragraph and never uses image or component fallback', () => {
  const a=note('a',[]);
  a.content={type:'doc',content:[
    {type:'heading',content:[{type:'text',text:'Virtual memory'}]},
    {type:'paragraph',content:[{type:'text',text:'The operating system maps virtual pages to physical frames.'}]},
    {type:'localImage',attrs:{alt:'An image is never a question here.'}},
    {type:'interactiveComponent',attrs:{fallback:'A private component is not a question.'}},
    {type:'codeBlock',content:[{type:'text',text:'A private code block is not a question.'}]},
  ]};
  const questions=makeTest([a],24);
  assert.equal(questions[0]?.kind,'recall');
  assert.match(questions[0]!.prompt,/Virtual memory/);
  assert.equal(questions[0]?.answer,'The operating system maps virtual pages to physical frames.');
  assert.doesNotMatch(JSON.stringify(questions),/private|image/);
});
test('modern documents use rich text in reading order, not the duplicate editor projection', () => {
  const n = note('modern',['Fallback text is not the active source in a modern document.']);
  n.formatVersion=2;
  const history=note('history',['History is a study of people and societies over time.']);
  const math=note('math',['Arithmetic is the study of basic numerical operations.']);
  n.document={version:2,readingOrder:['math','history','picture'],objects:{
    history:{id:'history',kind:'richText',content:history.content},
    math:{id:'math',kind:'richText',content:math.content},
    picture:{id:'picture',kind:'image',assetId:'none',alt:'Do not ask about this.'},
  },layout:{id:'root',kind:'column'},styles:{}};
  assert.deepEqual(makeTest([n],12).map(q=>q.answer),['Arithmetic','History']);
});
