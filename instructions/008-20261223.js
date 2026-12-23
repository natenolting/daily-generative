// 008-20261223
INSTRUCTIONS.push({
  id: '008-20261223',
  title: '10000 triangles',
  text: "10000 triangles. Triangle edges and stroke can not overlap. Triangle can be drawn inside other triangle.",
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const average = (W + H) / 2;
    const thinnest = 0.0001 * average, thickest = 0.01 * average;
    const left = MARGIN, top = MARGIN, right = W - MARGIN, bottom = H - MARGIN - 60;
    const area = ([a, b, c]) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;
    const side = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
    // Incentre and inradius. Moving every side of a triangle in or out by d
    // gives the same triangle scaled about its incentre to inradius r ± d.
    const incircle = t => {
      const [a, b, c] = t, la = side(b, c), lb = side(c, a), lc = side(a, b), s = la + lb + lc;
      return { x: (la * a.x + lb * b.x + lc * c.x) / s, y: (la * a.y + lb * b.y + lc * c.y) / s, r: 2 * area(t) / s };
    };
    const scaled = (t, ic, r) => t.map(q => ({ x: ic.x + (q.x - ic.x) * r / ic.r, y: ic.y + (q.y - ic.y) * r / ic.r }));

    // One cell's nest: triangles inside triangles, all sharing the cell's
    // incentre. Each nest gets a stroke width between 0.01% and 1% of the
    // average side, skewed hard toward hairlines: 10000 triangles only fit if
    // heavy lines are rare. Between one stroke and the next there is always a
    // black gap.
    const nest = t => {
      const ic = incircle(t), out = [];
      const base = thinnest * Math.pow(thickest / thinnest, Math.pow(rng.random(), 3));
      let edge = ic.r - rng.range(0.75, 1.5); // outer edge of the next stroke: half the gap to the neighbouring cell
      for (;;) {
        const w = Math.min(thickest, Math.max(thinnest, base * rng.range(0.6, 1.6)));
        const r = edge - w / 2;
        if (r - w / 2 < Math.max(1, w)) break; // keep a visible hole in the middle
        out.push({ pts: scaled(t, ic, r), weight: w });
        edge = r - w / 2 - Math.max(0.75, w * rng.range(0.6, 1.4));
      }
      return out;
    };

    // Cells: the drawing window cut into triangles, as in 007, so cells never
    // overlap. Keep cutting until the nests hold at least 10000 triangles.
    const corner = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
    const cells = (rng.random() < 0.5
      ? [[corner[0], corner[1], corner[2]], [corner[0], corner[2], corner[3]]]
      : [[corner[0], corner[1], corner[3]], [corner[1], corner[2], corner[3]]]).map(t => ({ t, nest: nest(t) }));
    let total = cells.reduce((s, c) => s + c.nest.length, 0);
    while (total < 10000) {
      const weights = cells.map(c => (area(c.t) >= 200 ? Math.pow(area(c.t), 0.7) : 0));
      if (!weights.some(w => w > 0)) throw new Error('008: ran out of room for 10000 triangles');
      let pick = rng.random() * weights.reduce((s, w) => s + w, 0), i = 0;
      while (pick >= weights[i]) pick -= weights[i++];
      const t = cells[i].t;
      const sides = [0, 1, 2].map(k => side(t[k], t[(k + 1) % 3]));
      const k = sides.indexOf(Math.max(...sides));
      const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3];
      const f = rng.range(0.35, 0.65);
      const m = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      const parts = [[a, m, c], [m, b, c]].map(u => ({ t: u, nest: nest(u) }));
      total += parts[0].nest.length + parts[1].nest.length - cells[i].nest.length;
      cells.splice(i, 1, ...parts);
    }
    // Exactly 10000: drop innermost triangles from random nests. Removing one
    // never makes two strokes meet.
    while (total > 10000) {
      const full = cells.filter(c => c.nest.length > 1);
      rng.pick(full).nest.pop();
      total--;
    }

    p.push();
    p.noFill();
    p.stroke('#ffffff');
    p.strokeJoin(p.MITER);
    for (const c of cells) {
      for (const { pts: [a, b, d], weight } of c.nest) {
        p.strokeWeight(weight);
        p.triangle(a.x, a.y, b.x, b.y, d.x, d.y);
      }
    }
    p.pop();
  },
});
