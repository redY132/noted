import type { EditorView } from '@tiptap/pm/view';

type Span = { from: number; to: number };
type Box = Pick<DOMRect, 'left' | 'top' | 'bottom'>;
type Direction = -1 | 1;

function blockAt(lines: Span[], pos: number) {
  let low = 0, high = lines.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (lines[mid].to < pos) low = mid + 1;
    else high = mid;
  }
  return lines[low]?.from <= pos ? low : -1;
}

// Glyphs with different sizes and baselines can share one rendered row.
function sameRow(a: Box, b: Box) {
  return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
    > 0.25 * Math.min(a.bottom - a.top, b.bottom - b.top);
}

// Find the first position off this row. Probe locally even in book-length
// paragraphs, and never move the browser selection to measure a wrap.
function nextRow(box: (pos: number) => Box, pos: number, end: number, direction: Direction) {
  const current = box(pos);
  const distance = Math.abs(end - pos);
  let low = 0, high = 1;
  while (low < distance) {
    high = Math.min(distance, high);
    if (!sameRow(current, box(pos + direction * high))) {
      while (high - low > 1) {
        const mid = (low + high) >>> 1;
        if (sameRow(current, box(pos + direction * mid))) low = mid;
        else high = mid;
      }
      return pos + direction * high;
    }
    low = high;
    high *= 2;
  }
  return null;
}

export function moveByRows(view: EditorView, lines: Span[], start: number, direction: Direction,
  count: number, goal: number | undefined, barriers: Span[]) {
  let index = blockAt(lines, start);
  if (index < 0 || !view.coordsAtPos) return;
  const { doc } = view.state;
  const box = (pos: number) => view.coordsAtPos(pos, 1);
  const origin = box(start);
  if (!(origin.bottom > origin.top)) return;
  const x = goal ?? origin.left;
  let pos = start;
  for (let i = 0; i < count; i++) {
    const block = lines[index];
    const next = nextRow(box, pos, direction === 1 ? block.to : block.from, direction);
    if (next !== null) {
      pos = next;
      continue;
    }
    const neighbor = lines[index + direction];
    if (!neighbor || barriers.some(child =>
      (pos < child.from && neighbor.from >= child.to) || (pos >= child.to && neighbor.to < child.from))) break;
    index += direction;
    pos = direction === 1 ? neighbor.from : neighbor.to;
  }
  if (pos === start) return { pos, x };

  const block = lines[index], target = box(pos);
  // Prefer the browser's hit testing for proportional and bidirectional text.
  // It may hit another element or miss entirely when the next row is offscreen.
  const hit = view.posAtCoords?.({ left: x, top: (target.top + target.bottom) / 2 })?.pos;
  if (hit !== undefined && hit >= block.from && hit <= block.to && sameRow(target, box(hit))) {
    pos = hit;
  } else {
    const limit = direction === 1 ? block.to : block.from;
    const edge = (nextRow(box, pos, limit, direction) ?? limit + direction) - direction;
    let left = Math.min(pos, edge), right = Math.max(pos, edge);
    const rtl = box(left).left > box(right).left;
    while (right - left > 1) {
      const mid = (left + right) >>> 1;
      if ((box(mid).left < x) !== rtl) left = mid;
      else right = mid;
    }
    pos = Math.abs(box(left).left - x) <= Math.abs(box(right).left - x) ? left : right;
  }
  // The block cursor belongs on the final character, except for empty rows.
  if (pos > block.from && (pos === block.to || doc.nodeAt(pos)?.type.name === 'hardBreak') &&
      sameRow(target, box(pos - 1))) pos--;
  if (pos > block.from && /[\uDC00-\uDFFF]/.test(doc.textBetween(pos, pos + 1))) pos--;
  return { pos, x };
}
