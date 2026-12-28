import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/009-20261228.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
const thinnest = 0.0001 * 1215, thickest = 0.005 * 1215;

function shapes(seed) {
  const drawn = [];
  let weight = null;
  instruction.draw({
    MITER: 'miter', CLOSE: 'close', push() {}, pop() {}, noFill() {}, fill() { throw new Error('009 draws outlines only'); },
    stroke(c) { assert.equal(c, '#ffffff'); }, strokeJoin(j) { assert.equal(j, 'miter'); }, strokeWeight(w) { weight = w; },
    beginShape() { drawn.push({ pts: [], weight }); }, vertex(x, y) { drawn.at(-1).pts.push({ x, y }); },
    endShape(mode) { assert.equal(mode, 'close'); },
    ellipse() { throw new Error('no circles'); }, circle() { throw new Error('no circles'); },
  }, context.makeRng(seed));
  return drawn;
}

const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
// Regular polygon: centre, and the polygon moved out (d > 0) or in by d.
const centre = s => ({ x: s.reduce((t, q) => t + q.x, 0) / s.length, y: s.reduce((t, q) => t + q.y, 0) / s.length });
const apothem = s => { const c = centre(s), m = { x: (s[0].x + s[1].x) / 2, y: (s[0].y + s[1].y) / 2 }; return dist(c, m); };
const offset = (s, d) => { const c = centre(s), a = apothem(s); return s.map(q => ({ x: c.x + (q.x - c.x) * (a + d) / a, y: c.y + (q.y - c.y) * (a + d) / a })); };
const edges = s => s.map((a, k) => [a, s[(k + 1) % s.length]]);
const orient = s => Math.sign(edges(s).reduce((t, [a, b]) => t + a.x * b.y - b.x * a.y, 0));
const depth = (s, q) => { const o = orient(s); return Math.min(...edges(s).map(([a, b]) => o * ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / dist(a, b))); };
const separated = (s, t) => [[s, t], [t, s]].some(([u, v]) => { const o = orient(u); return edges(u).some(([a, b]) => v.every(q => o * ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / dist(a, b) < 0)); });

test('009: 10000 non-circular shapes whose strokes never touch, some inside others', () => {
  for (const seed of ['test', '2026-12-28', 'shape-1', 'shape-2']) {
    const all = shapes(seed);
    assert.equal(all.length, 10000, seed);
    for (const s of all) {
      // Non-circular: a regular polygon of 3 to 6 equal sides.
      assert.ok(s.pts.length >= 3 && s.pts.length <= 6, seed);
      const sides = edges(s.pts).map(([a, b]) => dist(a, b));
      assert.ok(Math.max(...sides) - Math.min(...sides) < 1e-6 * Math.max(...sides), seed);
      assert.ok(s.weight >= thinnest - 1e-12 && s.weight <= thickest + 1e-12, seed);
    }
    const outs = all.map(s => offset(s.pts, s.weight / 2)), ins = all.map(s => offset(s.pts, -s.weight / 2));
    outs.forEach(o => o.forEach(q => assert.ok(q.x >= 90 && q.x <= 990 && q.y >= 90 && q.y <= 1200, seed)));
    ins.forEach((h, i) => assert.ok(apothem(all[i].pts) - all[i].weight / 2 > 0, `${seed}: stroke fills its shape`));
    const boxes = outs.map(t => [Math.min(...t.map(q => q.x)), Math.max(...t.map(q => q.x)), Math.min(...t.map(q => q.y)), Math.max(...t.map(q => q.y))]);
    const cells = new Map();
    boxes.forEach(([x0, x1, y0, y1], i) => {
      for (let x = Math.floor(x0 / 30); x <= Math.floor(x1 / 30); x++) for (let y = Math.floor(y0 / 30); y <= Math.floor(y1 / 30); y++) {
        const k = x * 1000 + y;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(i);
      }
    });
    const checked = new Set();
    let nested = 0;
    for (const list of cells.values()) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
      const i = Math.min(list[x], list[y]), j = Math.max(list[x], list[y]), key = i * 10000 + j;
      if (checked.has(key)) continue;
      checked.add(key);
      const [a0, a1, a2, a3] = boxes[i], [b0, b1, b2, b3] = boxes[j];
      if (a1 < b0 || b1 < a0 || a3 < b2 || b3 < a2) continue;
      if (separated(outs[i], outs[j])) continue;
      const inside = (o, n) => outs[o].every(q => depth(ins[n], q) > 0);
      assert.ok(inside(i, j) || inside(j, i), `${seed}: strokes of shapes ${i} and ${j} touch`);
      nested++;
    }
    assert.ok(nested > 1000, `${seed}: hardly any shapes inside others`);
  }
});

test('009: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('009-20261228.md', readFileSync(new URL('../instructions/009-20261228.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(shapes('test'), shapes('test'));
  assert.notDeepEqual(shapes('test'), shapes('alternate'));
});
