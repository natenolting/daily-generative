import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/007-20261221.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);

function triangles(seed) {
  const drawn = [];
  instruction.draw({
    ROUND: 'round', push() {}, pop() {}, noFill() {}, strokeJoin() {}, strokeWeight(w) { assert.ok(Math.abs(w - 0.0025 * 1215) < 1e-9); },
    stroke(c) { assert.equal(c, '#ffffff'); }, fill() { throw new Error('007 draws outlines only'); },
    triangle(ax, ay, bx, by, cx, cy) { drawn.push([{ x: ax, y: ay }, { x: bx, y: by }, { x: cx, y: cy }]); },
  }, context.makeRng(seed));
  return drawn;
}

const area = ([a, b, c]) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;
// Interiors overlap unless some edge of either triangle separates them.
const overlap = (s, t) => {
  for (const tri of [s, t]) for (let k = 0; k < 3; k++) {
    const a = tri[k], b = tri[(k + 1) % 3], c = tri[(k + 2) % 3];
    const nx = a.y - b.y, ny = b.x - a.x, side = Math.sign((c.x - a.x) * nx + (c.y - a.y) * ny);
    const len = Math.hypot(nx, ny);
    const other = tri === s ? t : s;
    if (other.every(q => ((q.x - a.x) * nx + (q.y - a.y) * ny) * side / len <= 1e-6)) return false;
  }
  return true;
};

test('007: 1000 triangles of various sizes that touch but never overlap', () => {
  for (const seed of ['test', '2026-12-21', ...Array.from({ length: 10 }, (_, i) => `tri-${i}`)]) {
    const tris = triangles(seed);
    assert.equal(tris.length, 1000, seed);
    const areas = tris.map(area);
    assert.ok(Math.min(...areas) > 50, seed);
    assert.ok(Math.max(...areas) / Math.min(...areas) > 20, `${seed}: sizes do not vary enough`);
    for (const t of tris) for (const q of t) assert.ok(q.x >= 90 - 1e-9 && q.x <= 990 + 1e-9 && q.y >= 90 - 1e-9 && q.y <= 1200 + 1e-9, seed);
    const box = t => [Math.min(...t.map(q => q.x)), Math.max(...t.map(q => q.x)), Math.min(...t.map(q => q.y)), Math.max(...t.map(q => q.y))];
    const boxes = tris.map(box);
    for (let i = 0; i < tris.length; i++) for (let j = i + 1; j < tris.length; j++) {
      const [a0, a1, a2, a3] = boxes[i], [b0, b1, b2, b3] = boxes[j];
      if (a1 <= b0 || b1 <= a0 || a3 <= b2 || b3 <= a2) continue;
      assert.ok(!overlap(tris[i], tris[j]), `${seed}: triangles ${i} and ${j} overlap`);
    }
  }
});

test('007: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('007-20261221.md', readFileSync(new URL('../instructions/007-20261221.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(triangles('test'), triangles('test'));
  assert.notDeepEqual(triangles('test'), triangles('alternate'));
});
