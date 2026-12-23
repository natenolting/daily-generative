import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/008-20261223.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
const thinnest = 0.0001 * 1215, thickest = 0.01 * 1215;

function triangles(seed) {
  const drawn = [];
  let weight = null;
  instruction.draw({
    MITER: 'miter', push() {}, pop() {}, noFill() {}, fill() { throw new Error('008 draws outlines only'); },
    stroke(c) { assert.equal(c, '#ffffff'); }, strokeJoin(j) { assert.equal(j, 'miter'); }, strokeWeight(w) { weight = w; },
    triangle(ax, ay, bx, by, cx, cy) { drawn.push({ pts: [{ x: ax, y: ay }, { x: bx, y: by }, { x: cx, y: cy }], weight }); },
  }, context.makeRng(seed));
  return drawn;
}

const side = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const area = ([a, b, c]) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;
// A mitred stroke of width w covers the band between the triangle moved in and
// out by w/2: the same triangle scaled about its incentre.
const offset = (t, d) => {
  const [a, b, c] = t, la = side(b, c), lb = side(c, a), lc = side(a, b), s = la + lb + lc;
  const ic = { x: (la * a.x + lb * b.x + lc * c.x) / s, y: (la * a.y + lb * b.y + lc * c.y) / s }, r = 2 * area(t) / s;
  return t.map(q => ({ x: ic.x + (q.x - ic.x) * (r + d) / r, y: ic.y + (q.y - ic.y) * (r + d) / r }));
};
// Signed distance of q inside convex triangle t (positive = inside).
const depth = (t, q) => {
  const o = area(t) && ((t[1].x - t[0].x) * (t[2].y - t[0].y) - (t[1].y - t[0].y) * (t[2].x - t[0].x)) > 0 ? 1 : -1;
  return Math.min(...[0, 1, 2].map(k => {
    const a = t[k], b = t[(k + 1) % 3];
    return o * ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / side(a, b);
  }));
};
const separated = (s, t) => [[s, t], [t, s]].some(([u, v]) => [0, 1, 2].some(k => {
  const a = u[k], b = u[(k + 1) % 3], c = u[(k + 2) % 3];
  const nx = a.y - b.y, ny = b.x - a.x, len = Math.hypot(nx, ny);
  const sgn = Math.sign((c.x - a.x) * nx + (c.y - a.y) * ny);
  return v.every(q => ((q.x - a.x) * nx + (q.y - a.y) * ny) * sgn / len < 0);
}));

test('008: 10000 triangles whose strokes never touch, some inside others', () => {
  for (const seed of ['test', '2026-12-23', 'tri-1', 'tri-2']) {
    const tris = triangles(seed);
    assert.equal(tris.length, 10000, seed);
    let nested = 0;
    const outs = tris.map(t => offset(t.pts, t.weight / 2)), ins = tris.map(t => offset(t.pts, -t.weight / 2));
    tris.forEach((t, i) => {
      assert.ok(t.weight >= thinnest - 1e-12 && t.weight <= thickest + 1e-12, seed);
      for (const q of outs[i]) assert.ok(q.x >= 90 && q.x <= 990 && q.y >= 90 && q.y <= 1200, seed);
      assert.ok(ins[i].every(q => Number.isFinite(q.x)) && area(ins[i]) > 0, `${seed}: stroke fills its triangle`);
    });
    const box = t => [Math.min(...t.map(q => q.x)), Math.max(...t.map(q => q.x)), Math.min(...t.map(q => q.y)), Math.max(...t.map(q => q.y))];
    const boxes = outs.map(box), cells = new Map();
    boxes.forEach(([x0, x1, y0, y1], i) => {
      for (let x = Math.floor(x0 / 30); x <= Math.floor(x1 / 30); x++) for (let y = Math.floor(y0 / 30); y <= Math.floor(y1 / 30); y++) {
        const k = x * 1000 + y;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(i);
      }
    });
    const checked = new Set();
    for (const list of cells.values()) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
      const i = Math.min(list[x], list[y]), j = Math.max(list[x], list[y]), key = i * 10000 + j;
      if (checked.has(key)) continue;
      checked.add(key);
      const [a0, a1, a2, a3] = boxes[i], [b0, b1, b2, b3] = boxes[j];
      if (a1 < b0 || b1 < a0 || a3 < b2 || b3 < a2) continue;
      if (separated(outs[i], outs[j])) continue;
      const inside = (o, n) => outs[o].every(q => depth(ins[n], q) > 0);
      assert.ok(inside(i, j) || inside(j, i), `${seed}: strokes of triangles ${i} and ${j} touch`);
      nested++;
    }
    assert.ok(nested > 1000, `${seed}: hardly any triangles inside others`);
  }
});

test('008: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('008-20261223.md', readFileSync(new URL('../instructions/008-20261223.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(triangles('test'), triangles('test'));
  assert.notDeepEqual(triangles('test'), triangles('alternate'));
});
