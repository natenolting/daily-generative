import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/20261214.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
function lines(seed) {
  const result = [];
  instruction.draw({
    SQUARE: 'square', stroke() {}, strokeCap() {}, strokeWeight() {},
    line(...points) { result.push(points); },
  }, context.makeRng(seed));
  return result;
}
const cross = (ax, ay, bx, by) => ax * by - ay * bx;
function touches(a, b) {
  const rx = a[2] - a[0], ry = a[3] - a[1];
  const sx = b[2] - b[0], sy = b[3] - b[1];
  const denom = cross(rx, ry, sx, sy);
  const qx = b[0] - a[0], qy = b[1] - a[1];
  if (Math.abs(denom) < 1e-10) {
    if (Math.abs(cross(qx, qy, rx, ry)) > 1e-8) return false;
    return Math.max(Math.min(a[0], a[2]), Math.min(b[0], b[2])) <= Math.min(Math.max(a[0], a[2]), Math.max(b[0], b[2])) + 1e-8
      && Math.max(Math.min(a[1], a[3]), Math.min(b[1], b[3])) <= Math.min(Math.max(a[1], a[3]), Math.max(b[1], b[3])) + 1e-8;
  }
  const t = cross(qx, qy, sx, sy) / denom;
  const u = cross(qx, qy, rx, ry) / denom;
  return t >= -1e-8 && t <= 1 + 1e-8 && u >= -1e-8 && u <= 1 + 1e-8;
}
test('20261214: 1000 segments; three separate starters and 997 additions touching two earlier segments', () => {
  for (const seed of ['test', '2026-12-14', ...Array.from({ length: 30 }, (_, i) => `geometry-${i}`)]) {
    const segments = lines(seed);
    assert.equal(segments.length, 1000);
    for (let i = 0; i < segments.length; i++) {
      const [x1, y1, x2, y2] = segments[i];
      assert.ok([x1, y1, x2, y2].every(Number.isFinite));
      assert.ok(x1 >= 90 && x1 <= 990 && x2 >= 90 && x2 <= 990);
      assert.ok(y1 >= 90 && y1 <= 1200 && y2 >= 90 && y2 <= 1200);
      assert.ok(Math.hypot(x2 - x1, y2 - y1) > 0.01);
      let contacts = 0;
      for (let j = 0; j < i; j++) if (touches(segments[i], segments[j])) contacts++;
      assert.equal(contacts, i < 3 ? 0 : 2, `${seed}, segment ${i}`);
    }
  }
});
test('20261214: exact quoted text and repeatable, variable seeded geometry', () => {
  const note = parseNote('20261214.md', readFileSync(new URL('../instructions/20261214.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(lines('test'), lines('test'));
  assert.notDeepEqual(lines('test'), lines('alternate'));
});
