// Keep tests/history-baseline.json in step with the approved instructions on main.
//
//   node tools/baseline.mjs check   list instruction files not yet covered by a baseline (exit 1 if any)
//   node tools/baseline.mjs add     append one `additional` entry covering them at the current commit
//
// `add` never edits existing entries. Run it on a clean checkout of main after Nate merges an artwork,
// then open a separate preservation PR with the result.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const REVIEW_SEEDS = ['test', 'regression-2', 'regression-3'];
const REVIEW_POST = 1;
const REVIEW_VARIATIONS = 6;

const blobHash = bytes => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');

export async function instructionFiles(root) {
  const names = await readdir(path.join(root, 'instructions'));
  return names.filter(n => n.endsWith('.js') && n !== 'catalog.js').sort().map(n => 'instructions/' + n);
}

export async function uncovered(root, baseline) {
  const covered = new Map();
  for (const entry of [baseline, ...(baseline.additional || [])])
    for (const [file, hash] of Object.entries(entry.instructions)) covered.set(file, hash);
  const missing = [];
  for (const file of await instructionFiles(root)) {
    const hash = blobHash(await readFile(path.join(root, file)));
    if (!covered.has(file)) missing.push({ file, hash });
  }
  return missing;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const baselinePath = path.join(root, 'tests/history-baseline.json');
  const [command, ...extra] = process.argv.slice(2);
  try {
    if (!['check', 'add'].includes(command) || extra.length) throw new Error('Usage: baseline check | add');
    const baseline = JSON.parse(await readFile(baselinePath, 'utf8'));
    const missing = await uncovered(root, baseline);
    if (command === 'check') {
      if (missing.length) {
        console.log('Not yet protected by the history baseline:\n' + missing.map(m => '  ' + m.file).join('\n'));
        process.exitCode = 1;
      } else console.log('All instructions are covered by the history baseline');
    } else {
      if (!missing.length) { console.log('Nothing to add'); process.exit(0); }
      const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
      if (git(['status', '--porcelain'])) throw new Error('Run on a clean checkout of main');
      baseline.additional = [...(baseline.additional || []), {
        commit: git(['rev-parse', 'HEAD']),
        instructions: Object.fromEntries(missing.map(m => [m.file, m.hash])),
        seeds: REVIEW_SEEDS, post: REVIEW_POST, variations: REVIEW_VARIATIONS,
      }];
      await writeFile(baselinePath, JSON.stringify(baseline, null, 2) + '\n');
      console.log('Added baseline entry for:\n' + missing.map(m => '  ' + m.file).join('\n'));
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
