import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseNote } from '../tools/inbox.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('../index.html');
const makeRng = new Function(`${html.slice(html.indexOf('function hashSeed('), html.indexOf('// ---------- helpers'))}; return makeRng;`)();
const list = [];
new Function('W', 'H', 'MARGIN', 'INSTRUCTIONS', read('../instructions/013-20270101.js'))(1080, 1350, 90, list);
const instruction = list[0];
const surface = { left: 90, right: 990, top: 90, bottom: 1260 };

// Each line sets its own stroke weight, then draws one or more pieces: lines
// near the end are cut where they run off the bottom of the surface.
function draw(seed) {
  const lines = [];
  instruction.draw({
    ROUND: 'round', push() {}, pop() {}, noFill() {}, fill() { throw new Error('013 draws strokes only'); },
    stroke(c) { assert.equal(c, '#ffffff'); }, strokeCap() {}, strokeJoin() {},
    strokeWeight(weight) { lines.push({ weight, pieces: [] }); },
    beginShape() { lines.at(-1).pieces.push([]); }, vertex(x, y) { lines.at(-1).pieces.at(-1).push({ x, y }); },
    endShape(mode) { assert.equal(mode, undefined, 'lines are open'); },
  }, makeRng(seed));
  return lines;
}

const toSeg = (q, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
};

function check(seed) {
  const lines = draw(seed);
  assert.ok(lines.length > 100, `${seed}: only ${lines.length} lines`);
  for (const { pieces } of lines) for (const q of pieces.flat())
    assert.ok(q.x >= surface.left && q.x <= surface.right && q.y >= surface.top && q.y <= surface.bottom + 1e-9, `${seed}: outside the surface`);

  // The first line crosses the surface, close to horizontal but not ruled.
  assert.equal(lines[0].pieces.length, 1, seed);
  const first = lines[0].pieces[0], ys = first.map(q => q.y);
  assert.deepEqual([first[0].x, first.at(-1).x], [surface.left, surface.right], seed);
  const height = Math.max(...ys) - Math.min(...ys);
  assert.ok(height > 0.5 && height < 16, `${seed}: first line varies by ${height} px`);

  // Height of each line at every 3 px column, where it is still on the surface.
  const columns = lines.map(l => new Map(l.pieces.flat().filter(q => (q.x - surface.left) % 3 === 0).map(q => [q.x, q.y])));
  for (let n = 1; n < lines.length; n++) {
    // Immediately below the line before it, everywhere, and never an exact copy.
    const gaps = [];
    for (const [x, y] of columns[n]) {
      const above = columns[n - 1].get(x);
      assert.ok(above !== undefined, `${seed}: line ${n} has nothing above it at ${x}`);
      gaps.push(y - above);
    }
    assert.ok(Math.min(...gaps) >= 3 - 1e-6 && Math.max(...gaps) <= 13 + 1e-6, `${seed}: line ${n} is ${Math.min(...gaps)} to ${Math.max(...gaps)} px below`);
    if (gaps.length > 100) assert.ok(Math.max(...gaps) - Math.min(...gaps) > 0.3, `${seed}: line ${n} is a perfect copy`);

    // Strokes never touch.
    const room = (lines[n].weight + lines[n - 1].weight) / 2;
    const segs = lines[n - 1].pieces.flatMap(P => P.slice(1).map((b, i) => [P[i], b]));
    const near = new Map();
    for (const s of segs) for (let c = Math.floor(s[0].x / 15) - 1; c <= Math.floor(s[1].x / 15) + 1; c++) { if (!near.has(c)) near.set(c, []); near.get(c).push(s); }
    for (const q of lines[n].pieces.flat()) for (const [a, b] of near.get(Math.floor(q.x / 15)) || [])
      if (toSeg(q, a, b) <= room) assert.fail(`${seed}: lines ${n - 1} and ${n} touch`);
  }

  // Filled: in every column the lowest line is within one spacing of the bottom.
  for (const x of columns[0].keys()) {
    const lowest = Math.max(...columns.map(c => c.get(x) ?? 0));
    assert.ok(lowest >= surface.bottom - 13, `${seed}: unfilled at ${x}`);
  }
  return lines.length;
}

test('013: each hand-drawn line follows just below the last, never touching, until the surface is filled', () => {
  const n = Number(process.env.SWEEP_013) || 0;
  const seeds = n ? Array.from({ length: 100 }, (_, i) => `sweep-${n}-${i}`) : ['test', '2027-01-01', 'test:013-20270101:1', 'test:013-20270101:4'];
  const counts = seeds.map(check);
  if (n) console.log(`lines: ${Math.min(...counts)} to ${Math.max(...counts)}`);
});

test('013: original quote remains exact and seeds are repeatable and variable', () => {
  const note = parseNote('013-20270101.md', read('../instructions/013-20270101.md'));
  assert.equal(instruction.text, note.text);
  assert.equal(instruction.title, note.title);
  assert.deepEqual(draw('test'), draw('test'));
  assert.notDeepEqual(draw('test'), draw('alternate'));
});
