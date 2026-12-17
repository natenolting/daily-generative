import { readdir, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { parseNote } from './inbox.mjs';

/**
 * Suggest the next slug in the `NNN-YYYYMMDD` series, numbering past every
 * existing instruction and inbox note.
 * @param {string[]} names Filenames from `instructions/` and `inbox/`.
 * @param {Date} date Day to stamp into the slug (local time).
 * @returns {string}
 */
export function nextSlug(names, date = new Date()) {
  const numbers = names.map(n => /^(\d{3})-\d{8}\.(md|js)$/.exec(n)).filter(Boolean).map(m => Number(m[1]));
  const next = String(Math.max(1, ...numbers) + 1).padStart(3, '0');
  const day = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  return `${next}-${day}`;
}

/**
 * Build an inbox note in the format `inbox/README.md` describes.
 * @param {{title?: string, quote: string, notes?: string, credit?: string}} fields
 * @returns {string}
 */
export function formatNote({ title, quote, notes, credit }) {
  const parts = [];
  if (title) parts.push(`# ${title}`);
  parts.push(quote.trim().split('\n').map(line => `> ${line}`.trimEnd()).join('\n'));
  if (notes) parts.push(`Notes: ${notes.trim()}`);
  if (credit) parts.push(`Credit: ${credit.trim()}`);
  return parts.join('\n\n') + '\n';
}

async function ask(rl, label) {
  return (await rl.question(label)).trim();
}

async function askLines(rl, label) {
  console.log(label);
  const lines = [];
  for (;;) {
    const line = await rl.question('> ');
    if (!line.trim()) return lines.join('\n');
    lines.push(line);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { title: { type: 'string' }, quote: { type: 'string' }, notes: { type: 'string' }, credit: { type: 'string' } },
  });
  const existing = [...await readdir(path.join(root, 'instructions')), ...await readdir(path.join(root, 'inbox'))];
  const fields = { ...values };
  let slug = positionals[0];

  const interactive = process.stdin.isTTY && !fields.quote;
  if (interactive) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const suggested = slug ?? nextSlug(existing);
    slug = (await ask(rl, `Slug [${suggested}]: `)) || suggested;
    fields.title ??= await ask(rl, 'Title (optional): ');
    fields.quote = await askLines(rl, 'Instruction, verbatim (blank line to finish):');
    fields.notes ??= await ask(rl, 'Notes, private (optional): ');
    fields.credit ??= await ask(rl, 'Credit (optional): ');
    rl.close();
  }
  slug ??= nextSlug(existing);

  if (!fields.quote?.trim()) {
    console.error('An instruction is required: run in a terminal, or pass --quote "..."');
    process.exit(1);
  }
  if (existing.some(n => n === `${slug}.md` || n === `${slug}.js`)) {
    console.error(`${slug} already exists in inbox/ or instructions/`);
    process.exit(1);
  }
  const file = `${slug}.md`;
  const source = formatNote(fields);
  parseNote(file, source); // throws with the validator's own message if the note is malformed
  await writeFile(path.join(root, 'inbox', file), source, { flag: 'wx' });
  console.log(`Created inbox/${file}`);
}
