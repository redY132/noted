import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutSearchGraph, type SearchGraph } from './search-graph.ts';

test('the overview includes every match beyond the result page and keeps isolates', () => {
  const nodes: SearchGraph['nodes'] = Array.from({length: 125}, (_, i) => [String(i), 'Note ' + i]);
  const frame = layoutSearchGraph({nodes, edges: [['0', '1']]}, false, 640, 190);
  assert.equal(frame.size, 125);
  for (const p of frame.values()) {
    assert.ok(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);
    assert.equal(p.label, 0);
  }
  const medium = layoutSearchGraph({nodes: nodes.slice(0, 48), edges: []}, true, 640, 190);
  const labels = [...medium.values()].filter(p => p.label > 0);
  assert.ok(labels.length > 0 && labels.length < medium.size);
  const narrow = layoutSearchGraph({nodes: nodes.slice(0, 3), edges: []}, true, 640, 190);
  assert.deepEqual([...narrow.values()].map(p => [p.label, p.title]), [[1, 'Note 0'], [1, 'Note 1'], [1, 'Note 2']]);
  assert.equal(layoutSearchGraph({nodes: [], edges: []}, true, 320, 100).size, 0);
});
