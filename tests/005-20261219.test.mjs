import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/005-20261219.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
const thin = 0.005 * 1215, thick = 0.02 * 1215;

// Each segment is one closed outline: one side forward, the other back.
function segments(seed) {
  const shapes = [];
  let blend = null;
  instruction.draw({
    DIFFERENCE: 'difference', CLOSE: 'close', push() {}, pop() {}, noStroke() {}, fill() {},
    blendMode(mode) { blend = mode; },
    drawingContext: { beginPath() {}, rect() {}, clip() {} },
    beginShape() { shapes.push([]); }, vertex(x, y) { shapes.at(-1).push([x, y]); }, endShape() {},
  }, context.makeRng(seed));
  assert.equal(blend, 'difference');
  return shapes.map(v => {
    const n = v.length / 2, mid = (a, b) => ({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 });
    return { from: mid(v[0], v.at(-1)), to: mid(v[n - 1], v[n]), startWidth: Math.hypot(v[0][0] - v.at(-1)[0], v[0][1] - v.at(-1)[1]), vertices: v };
  });
}
const close = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('005: one path through 50 spread points, always jumping to the furthest point not yet drawn to', () => {
  for (const seed of ['test', '2026-12-19', ...Array.from({ length: 30 }, (_, i) => `far-${i}`)]) {
    const segs = segments(seed);
    assert.equal(segs.length, 49);
    const points = [segs[0].from, ...segs.map(s => s.to)];
    for (let i = 1; i < segs.length; i++) assert.ok(close(segs[i].from, segs[i - 1].to), seed);
    for (let i = 0; i < 50; i++) for (let j = i + 1; j < 50; j++) assert.ok(!close(points[i], points[j]), seed);
    // Evenly distributed: no two points closer than half the ideal grid spacing.
    const spacing = Math.sqrt((900 - 2 * thick) * (1110 - 2 * thick) / 50);
    for (let i = 0; i < 50; i++) for (let j = i + 1; j < 50; j++) assert.ok(dist(points[i], points[j]) > spacing / 2, seed);
    for (let i = 1; i < 50; i++) {
      const best = Math.max(...points.slice(i).map(q => dist(points[i - 1], q)));
      assert.ok(Math.abs(dist(points[i - 1], points[i]) - best) < 1e-6, `${seed}: step ${i} is not the furthest`);
    }
    for (const s of segs) {
      assert.ok(Math.abs(s.startWidth - thin) < 1e-6);
      for (const [x, y] of s.vertices) assert.ok(x >= 90 && x <= 990 && y >= 90 && y <= 1200, seed);
    }
  }
});

test('005: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('005-20261219.md', readFileSync(new URL('../instructions/005-20261219.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(segments('test'), segments('test'));
  assert.notDeepEqual(segments('test'), segments('alternate'));
});
