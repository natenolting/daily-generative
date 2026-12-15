import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createManifest } from '../tools/manifest.mjs';
import { buildGallery } from '../tools/gallery.mjs';

test('public export selects only artwork, original instruction, credit and medium', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'daily-gallery-'));
  try {
    const archive = path.join(root,'archive');
    const dir = path.join(archive,'post-001');
    await mkdir(dir,{recursive:true});
    const png = Buffer.from('89504e470d0a1a0a0000000d494844520000043800000546','hex');
    const files = ['00-card.png','01.png','02.png','contact-sheet.png'].map((name,i) =>
      ({name,bytes:Buffer.concat([png,Buffer.from([i])])}));
    files.push({name:'caption.txt',bytes:Buffer.from('PRIVATE-CAPTION')});
    const manifest = createManifest({instruction:{id:'bands',title:'PRIVATE-TITLE',text:'Draw <lines>.\nRepeat.',credit:'Instruction by Sol <LeWitt>'},
      post:1,seed:'PRIVATE-SEED',variations:2,source:{commit:'a'.repeat(40),dirty:false},browser:'test',files});
    for(const {name,bytes} of files) await writeFile(path.join(dir,name),bytes);
    await writeFile(path.join(dir,'manifest.json'),JSON.stringify(manifest));
    const dest=path.join(root,'site');
    await assert.rejects(buildGallery(archive,[],dest),/Select/);
    await assert.rejects(buildGallery(archive,[{post:1,execution:0,medium:'p5.js'}],dest),/requires/);
    await assert.rejects(buildGallery(archive,[{post:1,execution:3,medium:'p5.js'}],dest),/not found/);
    const selected=[{post:1,execution:2,medium:'Creative code, p5.js <test>'}];
    assert.equal(await buildGallery(archive,selected,dest),1);
    assert.deepEqual((await readdir(dest)).sort(),['images','index.html']);
    assert.deepEqual(await readdir(path.join(dest,'images')),['work-0001.png']);
    assert.deepEqual(await readFile(path.join(dest,'images','work-0001.png')),files[2].bytes);
    const html=await readFile(path.join(dest,'index.html'),'utf8');
    assert.ok(html.includes('Draw &lt;lines&gt;.\nRepeat.'));
    assert.ok(html.includes('Creative code, p5.js &lt;test&gt;'));
    assert.ok(html.includes('<p class="credit">Instruction by Sol &lt;LeWitt&gt;</p>'));
    for(const secret of ['PRIVATE-','manifest.json','contact-sheet.png','00-card.png','<script'])
      assert.ok(!html.includes(secret),secret);
    await assert.rejects(buildGallery(archive,selected,dest),/EEXIST/);
    await assert.rejects(buildGallery(archive,[...selected,...selected],path.join(root,'other')),/Duplicate/);
  } finally {await rm(root,{recursive:true,force:true});}
});
