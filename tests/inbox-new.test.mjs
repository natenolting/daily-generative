import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextSlug, formatNote } from '../tools/inbox-new.mjs';
import { parseNote } from '../tools/inbox.mjs';

test('suggests the next numbered, dated slug', () => {
  const day = new Date(2026, 11, 17);
  assert.equal(nextSlug(['20261214.md', '002-20261215.md', '003-20261217.js', 'README.md'], day), '004-20261217');
  assert.equal(nextSlug([], day), '002-20261217');
});

test('formatted notes round-trip through the validator', () => {
  const fields = { title: 'Arcs', quote: 'Draw four arcs.\n\nDo not touch.', notes: 'sparse', credit: 'Example' };
  const note = parseNote('arcs.md', formatNote(fields));
  assert.deepEqual(note, { id: 'arcs', title: 'Arcs', text: 'Draw four arcs.\n\nDo not touch.', notes: 'sparse', credit: 'Example' });
  assert.equal(formatNote({ quote: 'Draw a line.' }), '> Draw a line.\n');
});
