import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/010-20261228.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
const thinnest = 0.0001 * 1215, thickest = 0.005 * 1215;

function shapes(seed) {
  const drawn = [];
  let weight = null;
  instruction.draw({
    MITER: 'miter', CLOSE: 'close', push() {}, pop() {}, noFill() {}, fill() { throw new Error('010 draws outlines only'); },
    stroke(c) { assert.equal(c, '#ffffff'); }, strokeJoin(j) { assert.equal(j, 'miter'); }, strokeWeight(w) { weight = w; },
    circle(x, y, d) { drawn.push({ kind: 'circle', x, y, r: d / 2, weight }); },
    beginShape() { drawn.push({ pts: [], weight }); }, vertex(x, y) { drawn.at(-1).pts.push({ x, y }); },
    endShape(mode) { assert.equal(mode, 'close'); },
  }, context.makeRng(seed));
  return drawn;
}

const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const edges = s => s.map((a, k) => [a, s[(k + 1) % s.length]]);
const orient = s => Math.sign(edges(s).reduce((t, [a, b]) => t + a.x * b.y - b.x * a.y, 0));
const side = (s, a, b, q) => orient(s) * ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / dist(a, b);
const toSeg = (q, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
};
const separated = (s, t) => [[s, t], [t, s]].some(([u, v]) => edges(u).some(([a, b]) => v.every(q => side(u, a, b, q) < 0)));

// Classify each drawn polygon and grow every shape by half its stroke: a
// mitred stroke covers exactly the shape moved out by w/2 (scaled about the
// incentre, which is the centre for these shapes).
function prepare(s) {
  if (s.kind === 'circle') return { ...s, grown: { circle: true, x: s.x, y: s.y, r: s.r + s.weight / 2 } };
  const n = s.pts.length, sides = edges(s.pts).map(([a, b]) => dist(a, b));
  assert.ok(Math.max(...sides) - Math.min(...sides) < 1e-6 * sides[0], 'equal sides');
  const c = { x: s.pts.reduce((t, q) => t + q.x, 0) / n, y: s.pts.reduce((t, q) => t + q.y, 0) / n };
  const r = Math.min(...edges(s.pts).map(([a, b]) => toSeg(c, a, b)));
  let kind;
  if (n === 3) kind = 'triangle';
  else {
    assert.equal(n, 4);
    const ratio = dist(s.pts[0], s.pts[2]) / dist(s.pts[1], s.pts[3]);
    const long = Math.max(ratio, 1 / ratio);
    assert.ok(long >= 1.4 - 1e-9 && long <= 1.8 + 1e-9, 'a diamond is taller than wide');
    kind = 'diamond';
  }
  const k = (r + s.weight / 2) / r;
  return { ...s, kind, x: c.x, y: c.y, r, grown: { pts: s.pts.map(q => ({ x: c.x + (q.x - c.x) * k, y: c.y + (q.y - c.y) * k })) } };
}
const reach = g => (g.circle ? g.r : Math.max(...g.pts.map(q => dist(q, centreOf(g)))));
const centreOf = g => (g.circle ? g : { x: g.pts.reduce((t, q) => t + q.x, 0) / g.pts.length, y: g.pts.reduce((t, q) => t + q.y, 0) / g.pts.length });
const polyDist = (q, pts) => {
  const inside = edges(pts).every(([a, b]) => side(pts, a, b, q) > 0);
  return inside ? -1 : Math.min(...edges(pts).map(([a, b]) => toSeg(q, a, b)));
};
const apart = (A, B) => {
  if (A.circle && B.circle) return dist(A, B) > A.r + B.r;
  if (A.circle) return polyDist(A, B.pts) > A.r;
  if (B.circle) return polyDist(B, A.pts) > B.r;
  return separated(A.pts, B.pts);
};
const gapBetween = (A, B) => {
  if (A.circle && B.circle) return dist(A, B) - A.r - B.r;
  if (A.circle) return polyDist(A, B.pts) - A.r;
  if (B.circle) return polyDist(B, A.pts) - B.r;
  return Math.min(...A.pts.flatMap(q => edges(B.pts).map(([a, b]) => toSeg(q, a, b))), ...B.pts.flatMap(q => edges(A.pts).map(([a, b]) => toSeg(q, a, b))));
};
const hull = pts => {
  const s = [...pts].sort((a, b) => a.x - b.x || a.y - b.y), cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = list => { const h = []; for (const q of list) { while (h.length >= 2 && cross(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(s), ...half(s.reverse())];
};

test('010: ten clusters of 100 tightly packed triangles, circles and diamonds that never overlap', () => {
  for (const seed of ['test', '2026-12-29', 'cluster-1']) {
    const all = shapes(seed).map(prepare);
    assert.equal(all.length, 1000, seed);
    for (const s of all) {
      assert.ok(s.weight >= thinnest - 1e-12 && s.weight <= thickest + 1e-12, seed);
      const g = s.grown, pts = g.circle ? [{ x: g.x - g.r, y: g.y - g.r }, { x: g.x + g.r, y: g.y + g.r }] : g.pts;
      for (const q of pts) assert.ok(q.x >= 90 && q.x <= 990 && q.y >= 90 && q.y <= 1200, seed);
    }

    // No two strokes touch, inside a cluster or between clusters.
    const near = (i, j) => dist(centreOf(all[i].grown), centreOf(all[j].grown)) < reach(all[i].grown) + reach(all[j].grown) + 6;
    const links = all.map(() => []);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      if (!near(i, j)) continue;
      assert.ok(apart(all[i].grown, all[j].grown), `${seed}: shapes ${i} and ${j} overlap`);
      if (gapBetween(all[i].grown, all[j].grown) < 6) { links[i].push(j); links[j].push(i); }
    }

    // Clusters: groups of shapes within 6 px of each other. Exactly ten, 100 each.
    const group = new Array(all.length).fill(-1);
    let groups = 0;
    for (let i = 0; i < all.length; i++) {
      if (group[i] >= 0) continue;
      const stack = [i];
      group[i] = groups;
      while (stack.length) for (const j of links[stack.pop()]) if (group[j] < 0) { group[j] = groups; stack.push(j); }
      groups++;
    }
    assert.equal(groups, 10, `${seed}: ${groups} clusters`);
    const members = Array.from({ length: 10 }, (_, g) => all.filter((_, i) => group[i] === g));
    for (const m of members) {
      assert.equal(m.length, 100, seed);
      for (const kind of ['triangle', 'circle', 'diamond']) assert.ok(m.some(s => s.kind === kind), `${seed}: a cluster has no ${kind}`);
    }

    // Tightly packed: every shape sits within 3 px of a neighbour.
    all.forEach((s, i) => assert.ok(links[i].some(j => gapBetween(s.grown, all[j].grown) < 3), `${seed}: shape ${i} floats loose`));

    // Clusters never overlap: their outlines (convex hulls) stay apart.
    const hulls = members.map(m => hull(m.flatMap(s => s.grown.circle
      ? Array.from({ length: 32 }, (_, k) => ({ x: s.grown.x + s.grown.r / Math.cos(Math.PI / 32) * Math.cos(k * Math.PI / 16), y: s.grown.y + s.grown.r / Math.cos(Math.PI / 32) * Math.sin(k * Math.PI / 16) }))
      : s.grown.pts)));
    for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) assert.ok(separated(hulls[a], hulls[b]), `${seed}: clusters ${a} and ${b} overlap`);
  }
});

test('010: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('010-20261228.md', readFileSync(new URL('../instructions/010-20261228.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(shapes('test'), shapes('test'));
  assert.notDeepEqual(shapes('test'), shapes('alternate'));
});
