// Use the existing browser; never alter the artwork canvas or original PNGs.
export async function contactSheet(page, frames, { title, seed, post, columns = 3 }) {
  if (!Number.isInteger(columns) || columns < 2 || columns > 5)
    throw new Error('Contact sheet columns must be an integer from 2 to 5');
  if (!frames.length || frames.length > 10)
    throw new Error('Contact sheet requires 1 to 10 frames');
  return page.evaluate(async ({ frames, title, seed, post, columns }) => {
    const images = await Promise.all(frames.map(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return image;
    }));
    const gutter = 24, tileW = 320, tileH = 400, labelH = 36, headerH = 104;
    const cols = Math.min(columns, images.length);
    const rows = Math.ceil(images.length / cols);
    const canvas = document.createElement('canvas');
    canvas.width = gutter + cols * (tileW + gutter);
    canvas.height = headerH + gutter + rows * (tileH + labelH + gutter);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#eae7e0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1a1a1a';
    ctx.font = '24px Georgia';
    ctx.fillText(title, gutter, 36, canvas.width - 2 * gutter);
    ctx.font = '16px sans-serif';
    ctx.fillText('Post ' + String(post).padStart(3, '0') + ' | Seed: ' + seed,
      gutter, 66, canvas.width - 2 * gutter);
    ctx.fillText('Instruction card + ' + (images.length - 1) + ' executions',
      gutter, 88, canvas.width - 2 * gutter);
    for (const [i, image] of images.entries()) {
      const x = gutter + (i % cols) * (tileW + gutter);
      const y = headerH + gutter + Math.floor(i / cols) * (tileH + labelH + gutter);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, y, tileW, tileH);
      const scale = Math.min(tileW / image.naturalWidth, tileH / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      ctx.drawImage(image, x + (tileW - w) / 2, y + (tileH - h) / 2, w, h);
      ctx.strokeStyle = '#b9b5ad';
      ctx.strokeRect(x - 0.5, y - 0.5, tileW + 1, tileH + 1);
      ctx.fillStyle = '#1a1a1a';
      ctx.font = '16px sans-serif';
      ctx.fillText(i === 0 ? '00 | Instruction' : String(i).padStart(2, '0') + ' | Execution',
        x, y + tileH + 24);
    }
    return canvas.toDataURL('image/png');
  }, { frames, title, seed, post, columns });
}
