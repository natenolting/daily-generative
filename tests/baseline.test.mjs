import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { uncovered } from '../tools/baseline.mjs';

test('baseline check lists instruction files missing from every entry, ignoring the catalog', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'daily-baseline-'));
  try {
    await mkdir(path.join(dir, 'instructions'));
    for (const name of ['old.js', 'new.js', 'catalog.js', 'new.md'])
      await writeFile(path.join(dir, 'instructions', name), '// ' + name + '\n');
    const baseline = { instructions: { 'instructions/old.js': 'x' }, additional: [] };
    const missing = await uncovered(dir, baseline);
    assert.deepEqual(missing.map(m => m.file), ['instructions/new.js']);
    assert.match(missing[0].hash, /^[0-9a-f]{40}$/);
    baseline.additional.push({ instructions: { 'instructions/new.js': missing[0].hash } });
    assert.deepEqual(await uncovered(dir, baseline), []);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
