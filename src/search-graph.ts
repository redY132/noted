export interface SearchGraph {
  nodes: [string, string][];
  edges: [string, string][];
}

interface Point { x: number; y: number; opacity: number; label: number; title: string }
type Frame = Map<string, Point>;

// Keep linked notes adjacent in the overview. Every saved note gets a point,
// including isolated notes and matches beyond the first page of results.
export function layoutSearchGraph(graph: SearchGraph, filtered: boolean, width: number, height: number): Frame {
  const neighbors = new Map(graph.nodes.map(([id]) => [id, [] as string[]]));
  const titles = new Map(graph.nodes);
  for (const [a, b] of graph.edges) {
    neighbors.get(a)?.push(b);
    neighbors.get(b)?.push(a);
  }
  const ordered: string[] = [], seen = new Set<string>();
  for (const root of [...neighbors.keys()].sort()) {
    if (seen.has(root)) continue;
    const queue = [root];
    seen.add(root);
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      ordered.push(id);
      for (const next of neighbors.get(id) ?? []) {
        if (!seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
  }
  const named = filtered && ordered.length <= Math.min(18, Math.max(1, Math.floor(width / 115)) * Math.max(1, Math.floor(height / 32)));
  const columns = Math.max(1, Math.min(Math.ceil(Math.sqrt(ordered.length * width / (height * 3))), Math.floor(width / 115)));
  const rows = Math.ceil(ordered.length / columns);
  const frame: Frame = new Map();
  const labelSlots = new Set<number>();
  const labelBudget = filtered ? Math.floor((width * height) / (130 * 32)) : 0;
  const sampleEvery = Math.max(1, Math.ceil(ordered.length / Math.max(1, labelBudget)));
  // Draw linked runs along successive rings. A partial ring is spread across its arc.
  let ring = 0, ringStart = 0, capacity = 1;
  const rings = Math.ceil((Math.sqrt(1 + 4 * Math.max(0, ordered.length - 1) / 3) - 1) / 2);
  ordered.forEach((id, i) => {
    if (i === ringStart + capacity) { ringStart += capacity; ring++; capacity = 6 * ring; }
    const angle = (i - ringStart) * 2 * Math.PI / Math.min(capacity, ordered.length - ringStart) + ring * 0.31;
    const r = ring / Math.max(1, rings);
    const inRow = Math.min(columns, ordered.length - Math.floor(i / columns) * columns);
    const x = named ? ((i % columns) + 0.5) / inRow : 0.5 + 0.46 * r * Math.cos(angle);
    const y = named ? (Math.floor(i / columns) + 0.5) / rows : 0.5 + 0.43 * r * Math.sin(angle);
    // In a thinning overview, reveal a few evenly spaced names before switching
    // to the fully labelled layout. Leave room between neighbouring labels.
    const slot = Math.floor(y * height / 36) * Math.ceil(width / 135) + Math.floor(x * width / 135);
    const sampled = filtered && ordered.length <= labelBudget * 4 && i % sampleEvery === 0 &&
      x * width >= 54 && (1-x) * width >= 54 && (1-y) * height >= 18 && !labelSlots.has(slot);
    if (sampled) labelSlots.add(slot);
    frame.set(id, {x, y, title: titles.get(id) || 'Untitled', opacity: 1, label: Number(named || sampled)});
  });
  return frame;
}

export function createSearchGraph(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  let points: Frame = new Map(), edges: SearchGraph['edges'] = [];
  let animation = 0, last: SearchGraph | undefined, filtered = false;
  function draw() {
    if (!ctx) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = window.devicePixelRatio || 1;
    const width = Math.round(w * scale), height = Math.round(h * scale);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(151, 183, 170, .30)';
    ctx.beginPath();
    for (const [a,b] of edges) {
      const p = points.get(a), q = points.get(b);
      if (!p || !q || Math.min(p.opacity,q.opacity) < .12) continue;
      ctx.moveTo(p.x * w, p.y * h); ctx.lineTo(q.x * w, q.y * h);
    }
    ctx.stroke();
    const radius = points.size > 500 ? 1.45 : points.size > 50 ? 2.1 : 3.5;
    ctx.font = '12px system-ui'; ctx.textAlign = 'center';
    for (const p of points.values()) {
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = '#b6d7be';
      ctx.beginPath(); ctx.arc(p.x*w, p.y*h, radius, 0, 2*Math.PI); ctx.fill();
      if (p.label * p.opacity < .02) continue;
      ctx.globalAlpha = p.label * p.opacity;
      ctx.fillStyle = '#eff5ef';
      ctx.fillText(p.title, p.x*w, p.y*h+16, Math.min(w-12, Math.max(100, w / Math.ceil(Math.sqrt(points.size)))));
    }
    ctx.globalAlpha = 1;
  }
  function update(graph: SearchGraph, narrow: boolean, animate = true) {
    cancelAnimationFrame(animation);
    last = graph; filtered = narrow;
    const target = layoutSearchGraph(graph, narrow, canvas.clientWidth || 640, canvas.clientHeight || 200);
    if (!animate || !points.size || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      points = target; edges = graph.edges; draw(); return;
    }
    const start = new Map(points), fromEdges = edges;
    for (const [id, p] of target) if (!start.has(id)) start.set(id,{...p,opacity:0,label:0});
    const begin = performance.now();
    function tick(now: number) {
      const t = Math.min(1, (now-begin)/420), ease = t*t*(3-2*t);
      if (t >= 1) { points = target; edges = graph.edges; draw(); return; }
      edges = ease < .5 ? fromEdges : graph.edges;
      for (const [id, a] of start) {
        const b = target.get(id) ?? {...a, x: .5+(a.x-.5)*.78, y: .5+(a.y-.5)*.78, opacity:0, label:0};
        points.set(id, {title:b.title, x:a.x+(b.x-a.x)*ease, y:a.y+(b.y-a.y)*ease,
          opacity:a.opacity+(b.opacity-a.opacity)*ease, label:a.label+(b.label-a.label)*ease});
      }
      draw(); animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }
  const observer = new ResizeObserver(() => { if (last) update(last, filtered, false); });
  observer.observe(canvas);
  return {
    update,
    clear() { cancelAnimationFrame(animation); last = undefined; points.clear(); edges = []; draw(); },
    destroy() { cancelAnimationFrame(animation); observer.disconnect(); }
  };
}
