import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { uncovered } from './baseline.mjs';

const slug = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value !== 'catalog';
export function validateInstructionQueue(queue) {
  if (queue?.schemaVersion !== 1 || !['pause', 'repeat-last'].includes(queue.whenEmpty) || !Array.isArray(queue.entries)) throw new Error('Invalid instruction queue');
  const keys = new Set();
  for (const entry of queue.entries) {
    if (!slug(entry?.key) || !slug(entry?.instruction) || keys.has(entry.key)) throw new Error('Queue entries need unique slug keys and valid instruction IDs');
    keys.add(entry.key);
  }
  return queue;
}

export function consumedQueueKeys(queue, state) {
  const published = Object.values(state.days || {}).filter(day => day.status === 'published').sort((a, b) => a.post - b.post);
  const consumed = new Set(published.map(day => day.queueKey).filter(Boolean));
  // Adopt pre-queue publications once, without requeueing an instruction already posted.
  for (const day of published.filter(day => !day.queueKey && !day.queueSelection && day.instruction)) {
    const entry = queue.entries.find(entry => entry.key === entry.instruction && entry.instruction === day.instruction && !consumed.has(entry.key));
    if (entry) consumed.add(entry.key);
  }
  return consumed;
}

export function selectInstruction(config, state) {
  if (!config.queue) return { instruction: config.instruction, queueSelection: 'legacy' };
  const queue = validateInstructionQueue(config.queue);
  const consumed = consumedQueueKeys(queue, state);
  const next = queue.entries.find(entry => !consumed.has(entry.key));
  if (next) return { instruction: next.instruction, queueKey: next.key, queueSelection: 'queued' };
  if (queue.whenEmpty === 'pause') return null;
  const last = Object.values(state.days || {}).filter(day => day.status === 'published' && day.instruction).sort((a, b) => b.post - a.post)[0];
  return { instruction: last?.instruction || config.instruction, queueSelection: 'repeat-last' };
}

export async function loadPublishingConfig(root) {
  const config = JSON.parse(await readFile(path.join(root, 'config/instagram.json'), 'utf8'));
  config.queue = validateInstructionQueue(JSON.parse(await readFile(path.join(root, 'config/instruction-queue.json'), 'utf8')));
  return config;
}

export async function instructionIsPreserved(root, id) {
  if (!slug(id)) return false;
  const baseline = JSON.parse(await readFile(path.join(root, 'tests/history-baseline.json'), 'utf8'));
  const file = `instructions/${id}.js`;
  const expected = [baseline, ...(baseline.additional || [])].flatMap(entry => Object.entries(entry.instructions || {})).find(([name]) => name === file)?.[1];
  if (!expected) return false;
  let bytes;
  try { bytes = await readFile(path.join(root, file)); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  const actual = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
  const html = await readFile(path.join(root, 'index.html'), 'utf8');
  return actual === expected && html.includes(`<script src="${file}"></script>`);
}

export async function instructionReadiness(root, config, state, date) {
  if (state.accountId !== config.accountId || state.username !== config.username || !Number.isSafeInteger(state.nextPost)) throw new Error('Unexpected publishing ledger');
  const selection = selectInstruction(config, state);
  const remaining = config.queue ? config.queue.entries.filter(entry => !consumedQueueKeys(config.queue, state).has(entry.key)).length : null;
  const common = { date, queuedRemaining: remaining, nextInstruction: selection?.instruction || null };
  const today = state.days?.[date];
  const pending = Object.values(state.days || {}).find(day => day.status !== 'published');
  if (pending) return { ...common, ready: false, status: 'blocked', post: pending.post,
    reason: `Unfinished post ${pending.post} for ${pending.date} needs recovery before a new publication` };
  if (today?.status === 'published') return { ...common, ready: true, status: 'already-published', post: today.post, instruction: today.instruction || null };
  if (!selection) return { ...common, ready: false, status: 'queue-empty', reason: 'No approved instruction is queued. Publishing will pause until a new one is approved.' };
  if (!await instructionIsPreserved(root, selection.instruction)) return { ...common, ready: false, status: 'not-preserved', instruction: selection.instruction,
    reason: 'The next instruction needs its merged preservation baseline before it can publish.' };
  const baseline = JSON.parse(await readFile(path.join(root, 'tests/history-baseline.json'), 'utf8'));
  if ((await uncovered(root, baseline)).length) return { ...common, ready: false, status: 'not-preserved', instruction: selection.instruction,
    reason: 'A merged instruction still needs preservation before the production baseline gate permits publishing.' };
  return { ...common, ready: true, status: 'ready', post: state.nextPost, ...selection };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  try {
    const [command, id, key, ...extra] = process.argv.slice(2);
    const file = path.join(root, 'config/instruction-queue.json');
    const queue = validateInstructionQueue(JSON.parse(await readFile(file, 'utf8')));
    if (command === 'list' && id === undefined) {
      console.log(JSON.stringify(queue, null, 2));
    } else if (command === 'add' && slug(id) && !extra.length) {
      if (!await instructionIsPreserved(root, id)) throw new Error('Only registered artwork matching its merged preservation baseline can be queued by this command');
      queue.entries.push({ key: key || id, instruction: id });
      validateInstructionQueue(queue);
      await writeFile(file, JSON.stringify(queue, null, 2) + '\n');
      console.log(`Queued ${id}; commit and review this configuration change before it becomes live`);
    } else if (command === 'remove' && slug(id) && key === undefined) {
      const index = queue.entries.findIndex(entry => entry.key === id);
      if (index < 0) throw new Error('Queue key not found');
      queue.entries.splice(index, 1);
      await writeFile(file, JSON.stringify(queue, null, 2) + '\n');
      console.log(`Removed queue key ${id}; existing publication history is retained`);
    } else throw new Error('Usage: instruction-queue list | add <approved-id> [unique-key] | remove <key>');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
