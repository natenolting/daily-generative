import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { contactSheet } from '../tools/contact-sheet.mjs';

test('contact sheet includes each frame in order and preserves aspect ratio', async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage();
    const frames = await page.evaluate(() => ['#ff0000', '#00ff00', '#0000ff', '#ffff00'].map(color => {
      const canvas = document.createElement('canvas');
      canvas.width = 108; canvas.height = 135;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 108, 135);
      return canvas.toDataURL('image/png');
    }));
    const url = await contactSheet(page, frames, { title: 'Test', seed: 'test', post: 1, columns: 3 });
    const result = await page.evaluate(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width; canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return { width: canvas.width, height: canvas.height,
        pixels: [[184,328],[528,328],[872,328],[184,788]].map(([x,y]) =>
          Array.from(ctx.getImageData(x,y,1,1).data)) };
    }, url);
    assert.equal(result.width, 1056);
    assert.equal(result.height, 1048);
    assert.deepEqual(result.pixels, [[255,0,0,255],[0,255,0,255],[0,0,255,255],[255,255,0,255]]);
    await assert.rejects(contactSheet(page, frames, { columns: 1 }), /columns/);
  } finally { await browser.close(); }
});
