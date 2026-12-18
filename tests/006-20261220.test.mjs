import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/006-20261220.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
const weight = 0.0025 * 1215;

function lines(seed) {
  const drawn = [];
  let stroke = null;
  instruction.draw({
    ROUND: 'round', push() {}, pop() {}, noFill() {}, strokeCap() {}, strokeJoin() {},
    fill() { throw new Error('006 draws strokes only'); },
    stroke(c) { stroke = c; }, strokeWeight(w) { assert.ok(Math.abs(w - weight) < 1e-9); },
    beginShape() { drawn.push([]); }, vertex(x, y) { drawn.at(-1).push({ x, y }); }, endShape() {},
  }, context.makeRng(seed));
  assert.equal(stroke, '#ffffff');
  return drawn;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const toSeg = (q, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
};
const crosses = (a, b, c, d) => {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
};
const gap = (a, b, c, d) => crosses(a, b, c, d) ? 0 : Math.min(toSeg(a, c, d), toSeg(b, c, d), toSeg(c, a, b), toSeg(d, a, b));

test('006: 1000 points joined by bent lines that never cross or touch', () => {
  for (const seed of ['test', '2026-12-20', 'web-1', 'web-2', 'web-3', 'web-4']) {
    const drawn = lines(seed);
    const id = q => `${q.x.toFixed(6)},${q.y.toFixed(6)}`;

    // 1000 distinct points, every one an end of some line, all joined into one web.
    const parent = new Map();
    const root = k => { while (parent.get(k) !== k) k = parent.get(k); return k; };
    for (const l of drawn) for (const q of [l[0], l.at(-1)]) if (!parent.has(id(q))) parent.set(id(q), id(q));
    assert.equal(parent.size, 1000, seed);
    for (const l of drawn) parent.set(root(id(l[0])), root(id(l.at(-1))));
    assert.equal(new Set([...parent.keys()].map(root)).size, 1, seed);

    for (const l of drawn) {
      // Non-straight: the line bows off its chord by at least 5% of its length.
      const a = l[0], b = l.at(-1);
      const bow = Math.max(...l.map(q => toSeg(q, a, b)));
      assert.ok(bow >= 0.05 * dist(a, b) - 1e-6, `${seed}: a line is nearly straight`);
      for (const q of l) assert.ok(q.x >= 90 && q.x <= 990 && q.y >= 90 && q.y <= 1200, seed);
    }

    // No crossings anywhere, and no near misses thinner than one stroke, apart
    // from the few pixels around a point two lines share.
    const segs = [];
    drawn.forEach((l, e) => { for (let s = 0; s < l.length - 1; s++) segs.push({ e, a: l[s], b: l[s + 1] }); });
    const cells = new Map(), size = 20;
    segs.forEach((g, i) => {
      for (let x = Math.floor((Math.min(g.a.x, g.b.x) - weight) / size); x <= Math.floor((Math.max(g.a.x, g.b.x) + weight) / size); x++)
        for (let y = Math.floor((Math.min(g.a.y, g.b.y) - weight) / size); y <= Math.floor((Math.max(g.a.y, g.b.y) + weight) / size); y++) {
          const k = `${x},${y}`;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(i);
        }
    });
    const ends = drawn.map(l => [id(l[0]), id(l.at(-1))]);
    for (const list of cells.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const g = segs[list[i]], h = segs[list[j]];
      if (g.e === h.e) continue;
      const shared = ends[g.e].find(k => ends[h.e].includes(k));
      if (!shared) { assert.ok(gap(g.a, g.b, h.a, h.b) > weight, `${seed}: lines ${g.e} and ${h.e} touch`); continue; }
      assert.ok(!crosses(g.a, g.b, h.a, h.b), `${seed}: lines ${g.e} and ${h.e} cross`);
      const [sx, sy] = shared.split(',').map(Number), S = { x: sx, y: sy };
      if (Math.min(dist(g.a, S), dist(g.b, S)) > 3 * weight || Math.min(dist(h.a, S), dist(h.b, S)) > 3 * weight)
        assert.ok(gap(g.a, g.b, h.a, h.b) > weight, `${seed}: lines ${g.e} and ${h.e} touch away from their shared point`);
    }
  }
});

test('006: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('006-20261220.md', readFileSync(new URL('../instructions/006-20261220.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(lines('test'), lines('test'));
  assert.notDeepEqual(lines('test'), lines('alternate'));
});
