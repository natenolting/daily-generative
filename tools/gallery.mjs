import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { verifyPackage } from './archive.mjs';
import { postKey } from './publication-record.mjs';

const escape = value => String(value).replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);

export async function buildGallery(root, selection, dest) {
  if (!Array.isArray(selection) || !selection.length) throw new Error('Select at least one artwork explicitly');
  const seen = new Set(), works = [];
  for (const entry of selection) {
    if (!entry || Object.keys(entry).some(key => !['post','execution','medium'].includes(key)) ||
        !Number.isSafeInteger(entry.post) || entry.post < 1 ||
        !Number.isInteger(entry.execution) || entry.execution < 1 ||
        typeof entry.medium !== 'string' || !entry.medium.trim())
      throw new Error('Each selection requires post, execution and nonempty medium');
    const key = postKey(entry.post) + '-' + entry.execution;
    if (seen.has(key)) throw new Error('Duplicate artwork selection: ' + key);
    seen.add(key);
    const {manifest, files} = await verifyPackage(path.join(root, postKey(entry.post)));
    if (manifest.post !== entry.post || entry.execution > manifest.variations)
      throw new Error('Selected execution not found: ' + key);
    const bytes = files.get(String(entry.execution).padStart(2, '0') + '.png');
    works.push({post: entry.post, execution: entry.execution, bytes,
      instruction: manifest.instruction.text, credit: manifest.instruction.credit || null,
      medium: entry.medium.trim()});
  }
  works.sort((a,b) => b.post-a.post || a.execution-b.execution);
  // Public filenames are opaque sequence numbers; no source or seed information.
  // The credit is public (it is on every instruction card and caption) and always travels with the work.
  const sections = works.map((work,i) => {
    const name = 'work-' + String(i+1).padStart(4,'0') + '.png';
    return {name, bytes: work.bytes, html: '<article id="work-' + (i+1) + '"><img src="images/' + name +
      '" alt="Artwork execution" loading="' + (i===0?'eager':'lazy') + '" decoding="async">' +
      '<div class="label"><p class="instruction">' + escape(work.instruction) +
      '</p>' + (work.credit ? '<p class="credit">' + escape(work.credit) + '</p>' : '') +
      '<p class="medium">' + escape(work.medium) + '</p></div></article>'};
  });
  const html = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src \'self\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
    '<title>Daily Generative</title><style>' +
    '*{box-sizing:border-box}body{margin:0;background:#fff;color:#222;font:17px/1.65 Georgia,serif}' +
    'header,main{max-width:760px;margin:auto;padding:24px}header{font:13px/1.5 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}' +
    'article{margin:0 0 90px}img{display:block;width:100%;height:auto}.label{max-width:580px;margin:24px auto 0}' +
    '.instruction{white-space:pre-wrap;margin:0 0 12px}.credit{font-style:italic;margin:0 0 12px}.medium{font:14px/1.5 system-ui,sans-serif;color:#666;white-space:pre-wrap}' +
    '@media(max-width:480px){header,main{padding:16px}article{margin-bottom:56px}}' +
    '</style></head><body><header>Daily Generative</header><main>' +
    sections.map(s=>s.html).join('\n') + '</main></body></html>\n';
  await mkdir(path.dirname(dest), {recursive:true});
  await mkdir(dest);
  try {
    await mkdir(path.join(dest,'images'));
    for (const {name,bytes} of sections) await writeFile(path.join(dest,'images',name),bytes,{flag:'wx'});
    await writeFile(path.join(dest,'index.html'),html,{flag:'wx'});
  } catch(error) { await rm(dest,{recursive:true,force:true}); throw error; }
  return sections.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const {values,positionals} = parseArgs({allowPositionals:true,options:{selection:{type:'string'},out:{type:'string'}}});
    if (positionals.length || !values.selection?.trim() || !values.out?.trim())
      throw new Error('Usage: gallery --selection <private-json-file> --out <new-directory>');
    const root = path.resolve(process.env.DAILY_GENERATIVE_ARCHIVE || fileURLToPath(new URL('../archive/',import.meta.url)));
    const selection = JSON.parse(await readFile(path.resolve(values.selection),'utf8'));
    const count = await buildGallery(root,selection,path.resolve(values.out));
    console.log('Exported ' + count + ' selected artwork executions');
  } catch(error) { console.error(error.message); process.exitCode=1; }
}
