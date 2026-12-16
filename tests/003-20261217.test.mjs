import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/003-20261217.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
function circles(seed) {
  const result = [];
  instruction.draw({
    DIFFERENCE: 'difference', push() {}, pop() {}, noStroke() {}, fill() {}, blendMode() {},
    drawingContext: { beginPath() {}, rect() {}, clip() {} },
    circle(...values) { result.push(values); },
  }, context.makeRng(seed));
  return result;
}

test('003: every execution uses all 1000 distinct lattice centers with the specified radius progression', () => {
  for (const seed of ['test', '2026-12-17', ...Array.from({ length: 30 }, (_, i) => `geometry-${i}`)]) {
    const disks = circles(seed);
    assert.equal(disks.length, 1000);
    assert.equal(new Set(disks.map(([x, y]) => `${x},${y}`)).size, 1000);
    const xs = [...new Set(disks.map(([x]) => x))].sort((a, b) => a - b);
    const ys = [...new Set(disks.map(([, y]) => y))].sort((a, b) => a - b);
    assert.equal(xs.length, 25);
    assert.equal(ys.length, 40);
    for (let i = 1; i < xs.length; i++) assert.ok(Math.abs(xs[i] - xs[i - 1] - 36) < 1e-8);
    for (let i = 1; i < ys.length; i++) assert.ok(Math.abs(ys[i] - ys[i - 1] - 27.75) < 1e-8);
    disks.forEach(([x, y, diameter], i) => {
      assert.ok(x > 90 && x < 990 && y > 90 && y < 1200);
      assert.ok(Math.abs(diameter / 2 - (12.15 + i * 1.215)) < 1e-8);
    });
  }
});

test('003: original quote remains exact and seed ordering is repeatable and variable', () => {
  const note = parseNote('003-20261217.md', readFileSync(new URL('../instructions/003-20261217.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(circles('test'), circles('test'));
  assert.notDeepEqual(circles('test'), circles('alternate'));
});
