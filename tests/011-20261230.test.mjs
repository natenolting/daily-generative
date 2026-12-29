import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/011-20261230.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
const thickest = 0.005 * 1215;

const cache = new Map();
function draw(seed) {
  const drawn = [];
  let weight = null;
  instruction.draw({
    ROUND: 'round', CLOSE: 'close', push() {}, pop() {}, noFill() {}, fill() { throw new Error('011 draws outlines only'); },
    stroke(c) { assert.equal(c, '#ffffff'); }, strokeJoin(j) { assert.equal(j, 'round'); }, strokeWeight(w) { weight = w; },
    beginShape() { drawn.push({ pts: [], weight }); }, vertex(x, y) { drawn.at(-1).pts.push({ x, y }); },
    endShape(mode) { assert.equal(mode, 'close'); },
  }, context.makeRng(seed));
  return drawn;
}
const shapes = seed => { if (!cache.has(seed)) cache.set(seed, draw(seed)); return cache.get(seed); };

const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const toSeg = (q, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
};
const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const segGap = (a, b, c, d) => (cross(c, d, a) * cross(c, d, b) < 0 && cross(a, b, c) * cross(a, b, d) < 0)
  ? 0 : Math.min(toSeg(a, c, d), toSeg(b, c, d), toSeg(c, a, b), toSeg(d, a, b));
const segs = P => P.map((a, i) => [a, P[(i + 1) % P.length]]);
// Smallest distance between two closed outlines.
const outlineGap = (P, Q) => Math.min(...segs(P).flatMap(([a, b]) => segs(Q).map(([c, d]) => segGap(a, b, c, d))));
const contains = (P, q) => segs(P).reduce((inside, [a, b]) => ((a.y > q.y) !== (b.y > q.y) && q.x < a.x + (q.y - a.y) * (b.x - a.x) / (b.y - a.y)) ? !inside : inside, false);
const hull = pts => {
  const s = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = list => { const h = []; for (const q of list) { while (h.length >= 2 && cross(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(s), ...half(s.reverse())];
};
const separated = (P, Q) => [[P, Q], [Q, P]].some(([U, V]) => segs(U).some(([a, b]) => V.every(q => cross(a, b, q) < 0)));

function check(seed) {
  const all = shapes(seed).map(s => ({ ...s }));
  assert.equal(all.length, 2000, seed);
  for (const s of all) {
    // Organic: a 32-point wobbling outline, far from round.
    assert.equal(s.pts.length, 32, seed);
    const c = { x: s.pts.reduce((t, q) => t + q.x, 0) / 32, y: s.pts.reduce((t, q) => t + q.y, 0) / 32 };
    const radii = s.pts.map(q => dist(q, c));
    assert.ok(Math.max(...radii) / Math.min(...radii) > 1.1, `${seed}: a shape is nearly round`);
    assert.ok(s.weight > 0 && s.weight <= thickest + 1e-12, seed);
    for (const q of s.pts) assert.ok(q.x - s.weight / 2 >= 90 && q.x + s.weight / 2 <= 990 && q.y - s.weight / 2 >= 90 && q.y + s.weight / 2 <= 1200, seed);
    s.c = c;
    s.reach = Math.max(...radii);
  }

  // No two strokes touch, and no shape sits inside another.
  const cell = 40, grid = new Map();
  all.forEach((s, i) => { const k = `${Math.floor(s.c.x / cell)},${Math.floor(s.c.y / cell)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const links = all.map(() => []);
  all.forEach((s, i) => {
    const cx = Math.floor(s.c.x / cell), cy = Math.floor(s.c.y / cell);
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const j of grid.get(`${x},${y}`) || []) {
      if (j <= i) continue;
      const o = all[j];
      if (dist(s.c, o.c) > s.reach + o.reach + 12) continue;
      const clear = outlineGap(s.pts, o.pts) - (s.weight + o.weight) / 2;
      assert.ok(clear > 0, `${seed}: strokes of shapes ${i} and ${j} touch`);
      assert.ok(!contains(s.pts, o.pts[0]) && !contains(o.pts, s.pts[0]), `${seed}: shape ${i} or ${j} sits inside the other`);
      if (clear < 6) { links[i].push([j, clear]); links[j].push([i, clear]); }
    }
  });

  // Clusters: shapes within 6 px of each other. One of 1000, ten of 100.
  const group = new Array(all.length).fill(-1);
  let groups = 0;
  for (let i = 0; i < all.length; i++) {
    if (group[i] >= 0) continue;
    const stack = [i];
    group[i] = groups;
    while (stack.length) for (const [j] of links[stack.pop()]) if (group[j] < 0) { group[j] = groups; stack.push(j); }
    groups++;
  }
  assert.equal(groups, 11, `${seed}: ${groups} clusters`);
  const members = Array.from({ length: 11 }, (_, g) => all.filter((_, i) => group[i] === g));
  assert.deepEqual(members.map(m => m.length).sort((a, b) => a - b), [...Array(10).fill(100), 1000], seed);

  // Tightly packed: every shape sits within 3 px of a neighbour.
  links.forEach((l, i) => assert.ok(l.some(([, clear]) => clear < 3), `${seed}: shape ${i} floats loose`));

  // Clusters never overlap: their outlines (convex hulls) stay apart.
  const hulls = members.map(m => hull(m.flatMap(s => s.pts.map(q => ({ x: q.x + Math.sign(q.x - s.c.x) * s.weight, y: q.y + Math.sign(q.y - s.c.y) * s.weight })))));
  for (let a = 0; a < 11; a++) for (let b = a + 1; b < 11; b++) assert.ok(separated(hulls[a], hulls[b]), `${seed}: clusters ${a} and ${b} overlap`);
}

test('011: one large cluster of 1000 and ten small clusters of 100 organic shapes, tightly packed, never overlapping', () => {
  for (const seed of ['test', '2026-12-30']) check(seed);
});

test('011: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('011-20261230.md', readFileSync(new URL('../instructions/011-20261230.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(draw('test'), shapes('test'));
  assert.notDeepEqual(shapes('test'), shapes('alternate'));
});
