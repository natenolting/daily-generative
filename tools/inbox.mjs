import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function parseNote(filename, source) {
  const id = filename.replace(/\.md$/, '');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || filename !== id + '.md' || id === 'catalog')
    throw new Error('Use a lowercase hyphenated Markdown slug (not catalog)');
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const quote = [];
  let title = null, notes = null, credit = null, section = null;
  for (const line of lines) {
    if (!line.trim()) { if (section === 'quote') section = null; continue; }
    if (line.startsWith('>')) {
      if (section !== 'quote' && quote.length) throw new Error('Use one contiguous instruction quote');
      if (notes !== null || credit !== null) throw new Error('Place the instruction quote before notes and credit');
      quote.push(line.replace(/^> ?/, '')); section = 'quote'; continue;
    }
    if (line.startsWith('# ')) {
      if (title !== null || quote.length || notes !== null || credit !== null) throw new Error('Use one optional title before the quote');
      title = line.slice(2).trim();
      if (!title) throw new Error('Title cannot be empty');
      section = null; continue;
    }
    if (line.startsWith('Notes:')) {
      if (!quote.length || notes !== null || credit !== null) throw new Error('Place one Notes field after the quote and before Credit');
      notes = line.slice(6).trim(); section = 'notes'; continue;
    }
    if (line.startsWith('Credit:')) {
      if (!quote.length || credit !== null) throw new Error('Place one Credit field after the quote');
      credit = line.slice(7).trim();
      if (!credit) throw new Error('Credit cannot be empty');
      section = null; continue;
    }
    if (section === 'notes') { notes += '\n' + line; continue; }
    throw new Error('Unexpected content outside instruction quote, title or metadata');
  }
  const text = quote.join('\n');
  if (!text.trim()) throw new Error('A nonempty instruction quote is required');
  return { id, title, text, notes, credit };
}

export async function validateInbox(root) {
  const entries = await readdir(path.join(root, 'inbox'), { withFileTypes: true });
  const existing = new Set(await readdir(path.join(root, 'instructions')));
  const valid = [], errors = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === 'README.md' || !entry.name.endsWith('.md')) continue;
    try {
      if (!entry.isFile()) throw new Error('Instruction must be a regular file');
      const note = parseNote(entry.name, await readFile(path.join(root, 'inbox', entry.name), 'utf8'));
      if (existing.has(note.id + '.js') || existing.has(note.id + '.md')) throw new Error('Instruction ID already exists');
      valid.push(note);
    } catch (error) { errors.push({ file: entry.name, message: error.message }); }
  }
  return { valid, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const result = await validateInbox(root);
  // Do not echo private notes into shared logs.
  console.log(JSON.stringify({ valid: result.valid.map(n => n.id), errors: result.errors }, null, 2));
  if (result.errors.length) process.exitCode = 1;
}
