// 007-20261221
INSTRUCTIONS.push({
  id: '007-20261221',
  title: '1000 triangles',
  text: "1000 triangles of various sizes, they can touch but not overlap.",
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const weight = 0.0025 * (W + H) / 2;
    const left = MARGIN, top = MARGIN, right = W - MARGIN, bottom = H - MARGIN - 60;
    const area = ([a, b, c]) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;

    // Start from the drawing window cut into two triangles, then keep cutting
    // one triangle in two, across its longest side, until there are 1000.
    // Pieces of one cut never overlap, so the whole set never overlaps.
    const corner = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
    const tris = rng.random() < 0.5
      ? [[corner[0], corner[1], corner[2]], [corner[0], corner[2], corner[3]]]
      : [[corner[0], corner[1], corner[3]], [corner[1], corner[2], corner[3]]];
    // Various sizes: which triangle gets cut is a weighted draw that favours
    // big ones only a little, so some stay large while others are cut many
    // times. Nothing is cut below a size that still reads as a triangle.
    const smallest = 120;
    while (tris.length < 1000) {
      const weights = tris.map(t => (area(t) / 2 >= smallest ? Math.pow(area(t), 0.6) : 0));
      if (!weights.some(w => w > 0)) throw new Error('007: ran out of triangles big enough to cut');
      let r = rng.random() * weights.reduce((s, w) => s + w, 0), i = 0;
      while (r >= weights[i]) r -= weights[i++];
      const t = tris[i];
      const sides = [0, 1, 2].map(k => Math.hypot(t[(k + 1) % 3].x - t[k].x, t[(k + 1) % 3].y - t[k].y));
      const k = sides.indexOf(Math.max(...sides));
      const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3];
      const f = rng.range(0.35, 0.65);
      const m = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      tris.splice(i, 1, [a, m, c], [m, b, c]);
    }

    p.push();
    p.noFill();
    p.stroke('#ffffff');
    p.strokeWeight(weight);
    p.strokeJoin(p.ROUND);
    for (const [a, b, c] of tris) p.triangle(a.x, a.y, b.x, b.y, c.x, c.y);
    p.pop();
  },
});
