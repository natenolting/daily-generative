import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { validateInstructionQueue, selectInstruction, instructionIsPreserved, instructionReadiness } from '../tools/instruction-queue.mjs';

const queue = { schemaVersion: 1, whenEmpty: 'pause', entries: [
  { key: '002', instruction: 'arcs' }, { key: '003', instruction: 'lines' },
] };
const config = { accountId: '123', username: 'asinterpreted', instruction: 'old', queue };
const state = days => ({ accountId: '123', username: 'asinterpreted', nextPost: 2, days });

test('queue advances in order only after a successful publication', () => {
  assert.equal(selectInstruction(config, state({})).instruction, 'arcs');
  assert.equal(selectInstruction(config, state({ d: { status: 'uncertain', queueKey: '002', post: 2 } })).instruction, 'arcs');
  assert.equal(selectInstruction(config, state({ d: { status: 'published', queueKey: '002', post: 2 } })).instruction, 'lines');
  assert.equal(selectInstruction(config, state({ a: { status: 'published', queueKey: '002', post: 2 }, b: { status: 'published', queueKey: '003', post: 3 } })), null);
});

test('stable queue keys survive reordering and permit explicit repeat entries', () => {
  const reordered = { ...config, queue: { ...queue, entries: [queue.entries[1], queue.entries[0], { key: '004', instruction: 'arcs' }] } };
  const history = state({ d: { status: 'published', queueKey: '002', instruction: 'arcs', post: 2 } });
  assert.equal(selectInstruction(reordered, history).queueKey, '003');
});

test('pre-queue history adopts a default entry once without consuming explicit future repeats', () => {
  const config = { instruction: 'arcs', queue: { ...queue, entries: [{ key: 'arcs', instruction: 'arcs' }, { key: 'arcs-again', instruction: 'arcs' }] } };
  const history = state({ a: { status: 'published', instruction: 'arcs', post: 2 }, b: { status: 'published', instruction: 'arcs', post: 3 } });
  assert.equal(selectInstruction(config, history).queueKey, 'arcs-again');
});

test('invalid IDs and duplicate keys are rejected before publication', () => {
  assert.throws(() => validateInstructionQueue({ ...queue, entries: [queue.entries[0], queue.entries[0]] }), /unique/);
  assert.throws(() => validateInstructionQueue({ ...queue, entries: [{ key: 'bad', instruction: '../inbox' }] }), /valid/);
});

test('readiness detects an empty queue, unfinished work, and artwork without preservation', async () => {
  const empty = { ...config, queue: { ...queue, entries: [] } };
  assert.equal((await instructionReadiness('/unused', empty, state({}), '2026-12-16')).status, 'queue-empty');
  assert.equal((await instructionReadiness('/unused', config, state({ d: { status: 'uncertain', date: '2026-12-15', post: 2 } }), '2026-12-16')).status, 'blocked');
  const dir = await mkdtemp(path.join(tmpdir(), 'instruction-ready-'));
  try {
    await mkdir(path.join(dir, 'tests')); await mkdir(path.join(dir, 'instructions'));
    await writeFile(path.join(dir, 'tests/history-baseline.json'), JSON.stringify({ instructions: {} }));
    assert.equal(await instructionIsPreserved(dir, 'arcs'), false);
    assert.equal((await instructionReadiness(dir, config, state({}), '2026-12-16')).status, 'not-preserved');
    const bytes = Buffer.from('// approved drawing\n');
    const hash = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    await writeFile(path.join(dir, 'instructions/arcs.js'), bytes);
    await writeFile(path.join(dir, 'index.html'), '<script src="instructions/arcs.js"></script>');
    await writeFile(path.join(dir, 'tests/history-baseline.json'), JSON.stringify({ instructions: { 'instructions/arcs.js': hash } }));
    const ready = await instructionReadiness(dir, config, state({}), '2026-12-16');
    assert.equal(ready.ready, true); assert.equal(ready.queueKey, '002'); assert.equal(ready.queuedRemaining, 2);
    await writeFile(path.join(dir, 'instructions/arcs.js'), '// changed');
    assert.equal(await instructionIsPreserved(dir, 'arcs'), false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
