import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/004-20261218.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
const thin = 0.02 * 1215, thick = 0.10 * 1215;

function lines(seed) {
  const result = [];
  let weight = null;
  instruction.draw({
    ROUND: 'round', push() {}, pop() {}, stroke() {}, noFill() {}, strokeCap() {},
    drawingContext: { beginPath() {}, rect() {}, clip() {} },
    strokeWeight(w) { weight = w; },
    line(x1, y1, x2, y2) { result.push({ x1, y1, x2, y2, w: weight }); },
  }, context.makeRng(seed));
  return result;
}

// Each segment ends exactly at a point with the thinnest stroke.
function vertices(path) {
  return [{ x: path[0].x1, y: path[0].y1 }, ...path.filter(l => Math.abs(l.w - thin) < 1e-9).map(l => ({ x: l.x2, y: l.y2 }))];
}

test('004: one continuous path visits 50 evenly spread points once each, inside the window', () => {
  for (const seed of ['test', '2026-12-18', ...Array.from({ length: 30 }, (_, i) => `curve-${i}`)]) {
    const path = lines(seed);
    const points = vertices(path);
    assert.equal(points.length, 50);
    assert.equal(new Set(points.map(q => `${q.x},${q.y}`)).size, 50);
    for (let i = 1; i < path.length; i++) {
      assert.equal(path[i].x1, path[i - 1].x2);
      assert.equal(path[i].y1, path[i - 1].y2);
    }
    // Evenly distributed: no two points closer than half the ideal grid spacing.
    const spacing = Math.sqrt((1080 - 180 - 2 * thick) * (1350 - 240 - 2 * thick) / 50);
    for (let i = 0; i < 50; i++) for (let j = i + 1; j < 50; j++)
      assert.ok(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) > spacing / 2, seed);
    for (const l of path) {
      assert.ok(l.w >= thin - 1e-9 && l.w <= thick + 1e-9);
      // Strokes stay inside the drawing window, so the clip never cuts them.
      assert.ok(l.x2 - l.w / 2 >= 90 && l.x2 + l.w / 2 <= 990, seed);
      assert.ok(l.y2 - l.w / 2 >= 90 && l.y2 + l.w / 2 <= 1200, seed);
    }
  }
});

test('004: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('004-20261218.md', readFileSync(new URL('../instructions/004-20261218.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(lines('test'), lines('test'));
  assert.notDeepEqual(lines('test'), lines('alternate'));
});
