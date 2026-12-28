// 009-20261228
INSTRUCTIONS.push({
  id: '009-20261228',
  title: '10000 non circular shapes',
  text: "Draw 10000 non circular shapes. Shapes edges and stroke can not overlap but can be drawn inside each other.",
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const average = (W + H) / 2;
    const thinnest = 0.0001 * average, thickest = 0.005 * average;
    const left = MARGIN, top = MARGIN, right = W - MARGIN, bottom = H - MARGIN - 60;

    // One cell's nest: regular polygons of 3 to 6 sides (more sides read as
    // circles when small), one inside the next, sharing a centre, side count
    // and turn. Moving every side of a regular
    // polygon in or out by d gives the same polygon with apothem a ± d, so a
    // mitred stroke of width w covers exactly apothems a - w/2 to a + w/2.
    // Widths run from 0.01% to 0.5% of the average side, skewed toward
    // hairlines so 10000 shapes fit. Between strokes there is always a gap.
    const nest = c => {
      const sides = rng.int(3, 6), turn = rng.range(0, 2 * Math.PI / sides);
      const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
      const room = Math.min(c.x1 - c.x0, c.y1 - c.y0) / 2 - rng.range(0.75, 1.5); // a circle the whole nest stays inside
      const base = thinnest * Math.pow(thickest / thinnest, Math.pow(rng.random(), 3));
      const out = [];
      let edge = room * Math.cos(Math.PI / sides); // apothem of the next stroke's outer edge
      for (;;) {
        const w = Math.min(thickest, Math.max(thinnest, base * rng.range(0.6, 1.6)));
        const a = edge - w / 2;
        if (a - w / 2 < Math.max(1, w)) break; // keep a visible hole in the middle
        const R = a / Math.cos(Math.PI / sides);
        const pts = [];
        for (let k = 0; k < sides; k++) pts.push({ x: cx + R * Math.cos(turn + 2 * Math.PI * k / sides), y: cy + R * Math.sin(turn + 2 * Math.PI * k / sides) });
        out.push({ pts, weight: w });
        edge = a - w / 2 - Math.max(0.75, w * rng.range(0.6, 1.4));
      }
      return out;
    };

    // Cells: the drawing window cut into rectangles, each cut across the
    // longer side, so cells never overlap. Keep cutting until the nests hold
    // at least 10000 shapes.
    const first = { x0: left, y0: top, x1: right, y1: bottom };
    const cells = [{ c: first, nest: nest(first) }];
    let total = cells[0].nest.length;
    const size = c => (c.x1 - c.x0) * (c.y1 - c.y0);
    const weight = c => (Math.min(c.x1 - c.x0, c.y1 - c.y0) >= 12 ? Math.pow(size(c), 0.7) : 0);
    const weights = [weight(first)];
    let sum = weights[0];
    while (total < 10000) {
      if (!(sum > 0)) throw new Error('009: ran out of room for 10000 shapes');
      let pick = rng.random() * sum, i = 0;
      while (i < weights.length - 1 && pick >= weights[i]) pick -= weights[i++];
      const { c } = cells[i], f = rng.range(0.35, 0.65);
      const parts = c.x1 - c.x0 >= c.y1 - c.y0
        ? [{ ...c, x1: c.x0 + (c.x1 - c.x0) * f }, { ...c, x0: c.x0 + (c.x1 - c.x0) * f }]
        : [{ ...c, y1: c.y0 + (c.y1 - c.y0) * f }, { ...c, y0: c.y0 + (c.y1 - c.y0) * f }];
      const made = parts.map(u => ({ c: u, nest: nest(u) }));
      total += made[0].nest.length + made[1].nest.length - cells[i].nest.length;
      cells.splice(i, 1, ...made);
      const w2 = parts.map(weight);
      sum += w2[0] + w2[1] - weights[i];
      weights.splice(i, 1, ...w2);
    }
    // Exactly 10000: drop innermost shapes from random nests. Removing one
    // never makes two strokes meet.
    while (total > 10000) {
      rng.pick(cells.filter(c => c.nest.length > 1)).nest.pop();
      total--;
    }

    p.push();
    p.noFill();
    p.stroke('#ffffff');
    p.strokeJoin(p.MITER);
    for (const c of cells) {
      for (const { pts, weight } of c.nest) {
        p.strokeWeight(weight);
        p.beginShape();
        for (const q of pts) p.vertex(q.x, q.y);
        p.endShape(p.CLOSE);
      }
    }
    p.pop();
  },
});
