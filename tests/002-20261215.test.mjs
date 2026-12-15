import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseNote } from '../tools/inbox.mjs';

const context = vm.createContext({ W: 1080, H: 1350, MARGIN: 90, INSTRUCTIONS: [] });
vm.runInContext(readFileSync(new URL('../instructions/002-20261215.js', import.meta.url), 'utf8'), context);
const instruction = context.INSTRUCTIONS[0];
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
vm.runInContext(html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers')), context);
function draft(seed) {
  const arcs = [], selections = [];
  const rng = context.makeRng(seed), range = rng.range;
  rng.range = (a, b) => { const value = range(a, b); selections.push(value); return value; };
  let weight;
  instruction.draw({ ROUND: 'round', noFill() {}, stroke() {}, strokeCap() {},
    strokeWeight(value) { weight = value; },
    arc(x, y, w, h, start, stop) { arcs.push({ x, y, radius: w / 2, h, start, stop, weight }); },
  }, rng);
  return { arcs, selections };
}
const tau = Math.PI * 2;
const on = (arc, angle) => ((angle - arc.start) % tau + tau) % tau <= arc.stop - arc.start + 1e-9;
const endpoint = (arc, angle) => ({ x: arc.x + arc.radius * Math.cos(angle), y: arc.y + arc.radius * Math.sin(angle) });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function crossings(a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d > a.radius + b.radius || d < Math.abs(a.radius - b.radius) || d < 1e-7) return [];
  const u = (a.radius ** 2 - b.radius ** 2 + d ** 2) / (2 * d);
  const v = Math.sqrt(Math.max(0, a.radius ** 2 - u ** 2));
  const dx = (b.x - a.x) / d, dy = (b.y - a.y) / d;
  return [-1, 1].map(sign => ({ x: a.x + u * dx - sign * v * dy, y: a.y + u * dy + sign * v * dx }))
    .filter(q => on(a, Math.atan2(q.y - a.y, q.x - a.x)) && on(b, Math.atan2(q.y - b.y, q.x - b.x)));
}

test('002: exactly 1000 selected points, circular arcs use those endpoints and stay inside margins', () => {
  const allowedWeights = [24.3, 97.2, 194.4, 145.8];
  for (const seed of ['test', '2026-12-15', 'arcs-edge-case']) {
    const { arcs, selections } = draft(seed);
    assert.equal(selections.length, 2000);
    const points = Array.from({ length: 1000 }, (_, i) => ({ x: selections[i * 2], y: selections[i * 2 + 1] }));
    assert.ok(arcs.length > 1 && arcs.length < 1000, seed);
    for (const arc of arcs) {
      assert.ok(Object.values(arc).every(Number.isFinite));
      assert.ok(Math.abs(arc.h - arc.radius * 2) < 1e-8);
      assert.ok(Math.abs(arc.stop - arc.start - Math.PI / 2) < 1e-8);
      assert.ok(allowedWeights.some(w => Math.abs(w - arc.weight) < 1e-8));
      for (const angle of [arc.start, arc.stop]) assert.ok(points.some(q => distance(q, endpoint(arc, angle)) < 1e-6));
      for (const angle of [arc.start, arc.stop, 0, Math.PI / 2, Math.PI, Math.PI * 1.5].filter(a => on(arc, a))) {
        const q = endpoint(arc, angle), half = arc.weight / 2;
        assert.ok(q.x - half >= 90 && q.x + half <= 990);
        assert.ok(q.y - half >= 90 && q.y + half <= 1200);
      }
    }
    for (let i = 0; i < arcs.length; i++) for (let j = i + 1; j < arcs.length; j++) {
      const a = arcs[i], b = arcs[j];
      const ae = [endpoint(a, a.start), endpoint(a, a.stop)];
      const be = [endpoint(b, b.start), endpoint(b, b.stop)];
      for (const q of crossings(a, b)) {
        assert.ok(ae.some(p => distance(p, q) < 0.001) && be.some(p => distance(p, q) < 0.001), `${seed}: arcs ${i}/${j} intersect away from their endpoints`);
      }
    }
  }
});

test('002: original instruction text is exact and seed geometry is deterministic', () => {
  const note = parseNote('002-20261215.md', readFileSync(new URL('../instructions/002-20261215.md', import.meta.url), 'utf8'));
  assert.equal(instruction.text, note.text);
  assert.deepEqual(draft('test'), draft('test'));
  assert.notDeepEqual(draft('test').arcs, draft('different').arcs);
});
