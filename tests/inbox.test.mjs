import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { parseNote, validateInbox } from '../tools/inbox.mjs';

test('preserves quoted instruction wording and separates private notes', () => {
  const note = parseNote('arcs.md', '# Arcs\n\n> Draw four arcs.\n> Do not touch.\n\nNotes: sparse\nKeep it black.\nCredit: Example');
  assert.deepEqual(note, {
    id: 'arcs', title: 'Arcs', text: 'Draw four arcs.\nDo not touch.',
    notes: 'sparse\nKeep it black.', credit: 'Example',
  });
  assert.equal(parseNote('untitled.md', '> Draw a line.').title, null);
});

test('rejects malformed notes', () => {
  for (const [name, source] of [
    ['Bad Name.md', '> Line'], ['catalog.md', '> Line'], ['a.md', '# Title'],
    ['a.md', '> First\n\n> Second'], ['a.md', 'Notes: private\n> Line'],
    ['a.md', '> Line\nCredit:'], ['a.md', '> Line\nUnexpected'],
  ]) assert.throws(() => parseNote(name, source));
});

test('inbox validation skips README and detects existing artwork IDs', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'daily-inbox-'));
  try {
    await mkdir(path.join(root, 'inbox'));
    await mkdir(path.join(root, 'instructions'));
    await writeFile(path.join(root, 'inbox/README.md'), 'Documentation');
    await writeFile(path.join(root, 'inbox/valid.md'), '> Draw a line.');
    await writeFile(path.join(root, 'inbox/bands.md'), '> Draw bands.');
    await writeFile(path.join(root, 'instructions/bands.js'), '');
    const result = await validateInbox(root);
    assert.deepEqual(result.valid.map(note => note.id), ['valid']);
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0].file, 'bands.md');
  } finally { await rm(root, { recursive: true, force: true }); }
});
