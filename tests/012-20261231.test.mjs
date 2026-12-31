import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseNote } from '../tools/inbox.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('../index.html');
// Plain functions rather than a vm context, where global lookups make the walk several times slower.
const makeRng = new Function(`${html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers'))}; return makeRng;`)();
const list = [];
new Function('W', 'H', 'MARGIN', 'INSTRUCTIONS', read('../instructions/012-20261231.js'))(1080, 1350, 90, list);
const instruction = list[0];
const square = { left: 90, right: 990, top: 225, bottom: 1125 };

function draw(seed) {
  const lines = [], circles = [];
  let weight = null;
  instruction.draw({
    push() {}, pop() {}, noFill() {}, fill(c) { assert.equal(c, '#000000'); },
    stroke(c) { assert.equal(c, '#ffffff'); }, strokeWeight(w) { weight = w; },
    line(x1, y1, x2, y2) { assert.equal(circles.length, 0, 'lines go under points'); lines.push([x1, y1, x2, y2]); },
    circle(x, y, d) { circles.push({ x, y, size: d + weight }); },
  }, makeRng(seed));
  return { lines, circles };
}

function check(seed) {
  const { lines, circles } = draw(seed);
  const size = circles[0].size;
  assert.ok(circles.length > 300, `${seed}: only ${circles.length} points`);

  // Every point is the same size and wholly inside the square.
  for (const q of circles) {
    assert.ok(Math.abs(q.size - size) < 1e-9, seed);
    assert.ok(q.x - size / 2 >= square.left && q.x + size / 2 <= square.right && q.y - size / 2 >= square.top && q.y + size / 2 <= square.bottom, `${seed}: point outside the square`);
  }

  // Each point is connected to its predecessor, always the same distance away.
  assert.equal(lines.length, circles.length - 1, seed);
  const step = Math.hypot(circles[1].x - circles[0].x, circles[1].y - circles[0].y);
  lines.forEach((l, i) => {
    assert.deepEqual(l, [circles[i].x, circles[i].y, circles[i + 1].x, circles[i + 1].y], seed);
    assert.ok(Math.abs(Math.hypot(l[2] - l[0], l[3] - l[1]) - step) < 1e-6, `${seed}: line ${i} has a different length`);
  });

  // No two points overlap.
  for (let i = 0; i < circles.length; i++) for (let j = 0; j < i; j++) {
    const dx = circles[i].x - circles[j].x, dy = circles[i].y - circles[j].y;
    if (dx * dx + dy * dy < size * size) assert.fail(`${seed}: points ${i} and ${j} overlap`);
  }

  // The end is a real dead end: try 20,000 directions from the last point.
  // The drawing keeps 1 px of black between points, so that counts as blocked.
  const last = circles.at(-1), room = size / 2 + 1, apart = size + 1;
  const close = circles.filter(q => Math.abs(Math.hypot(q.x - last.x, q.y - last.y) - step) <= apart);
  for (let k = 0; k < 20000; k++) {
    const a = 2 * Math.PI * k / 20000, x = last.x + step * Math.cos(a), y = last.y + step * Math.sin(a);
    const outside = x < square.left + room || x > square.right - room || y < square.top + room || y > square.bottom - room;
    assert.ok(outside || close.some(q => Math.hypot(q.x - x, q.y - y) < apart), `${seed}: another point still fits`);
  }
  return circles.length;
}

test('012: equal steps inside a square, no overlapping points, until no further point fits', () => {
  const seeds = process.env.SWEEP_012 ? process.env.SWEEP_012.split(',') : ['test', '2026-12-31', 'test:012-20261231:1', 'test:012-20261231:2'];
  const counts = seeds.map(check);
  if (process.env.SWEEP_012) console.log(`points: ${Math.min(...counts)} to ${Math.max(...counts)}`);
});

test('012: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('012-20261231.md', read('../instructions/012-20261231.md'));
  assert.equal(instruction.text, note.text);
  assert.equal(instruction.title, note.title);
  assert.deepEqual(draw('test'), draw('test'));
  assert.notDeepEqual(draw('test'), draw('alternate'));
});
