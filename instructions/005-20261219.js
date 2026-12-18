// 005-20261219
INSTRUCTIONS.push({
  id: '005-20261219',
  title: '20261219',
  text: "Pick 50 points evenly distributed across the canvas\nPick a point to start\nDraw a smooth Bézier curve from the starting point to the point furthest away, point A\n\n1. From point A, pick a point the furthest away that has not been drawn, point B.\n2. Draw a smooth Bézier curve from point A to point B.\n3. Pick a point furthest away from B that has not been drawn to for the new point A.\n   Loop back to 1 for the remainder of points.",
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const average = (W + H) / 2;
    const thin = 0.005 * average, thick = 0.02 * average;
    const left = MARGIN, top = MARGIN, right = W - MARGIN, bottom = H - MARGIN - 60;
    // Keep points far enough in that the widest stroke, and the curve's swing
    // past a point, stay inside the drawing window.
    const inset = thick;

    // Evenly distributed: best-candidate sampling. Each new point is the
    // candidate farthest from every point already chosen.
    const points = [];
    const candidate = () => ({ x: rng.range(left + inset, right - inset), y: rng.range(top + inset, bottom - inset) });
    const gap = q => points.reduce((best, o) => Math.min(best, Math.hypot(q.x - o.x, q.y - o.y)), Infinity);
    points.push(candidate());
    while (points.length < 50) {
      let best = null, bestGap = -1;
      for (let k = 0; k < 40; k++) {
        const q = candidate(), d = gap(q);
        if (d > bestGap) { best = q; bestGap = d; }
      }
      points.push(best);
    }

    // Visiting order: a random starting point, then always the point
    // furthest from the last one among those not yet drawn to.
    const order = [points.splice(rng.int(0, points.length - 1), 1)[0]];
    while (points.length) {
      const last = order[order.length - 1];
      let k = 0;
      points.forEach((q, i) => { if (Math.hypot(q.x - last.x, q.y - last.y) > Math.hypot(points[k].x - last.x, points[k].y - last.y)) k = i; });
      order.push(points.splice(k, 1)[0]);
    }
    points.push(...order);

    // One smooth path: Catmull-Rom tangents turned into cubic Bézier control
    // points, so the curve passes through every point without corners. Each
    // segment becomes one closed outline whose width swells from 0.5% at each
    // point to 2% between points.
    const bezier = (a, b, c, d, t) => {
      const u = 1 - t;
      return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    };
    const outlines = pts => {
      const at = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
      const shapes = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
        const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
        const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
        const curve = t => ({ x: bezier(p1.x, c1.x, c2.x, p2.x, t), y: bezier(p1.y, c1.y, c2.y, p2.y, t) });
        const steps = Math.max(24, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 3));
        const sides = [[], []];
        for (let s = 0; s <= steps; s++) {
          const t = s / steps, c = curve(t);
          const ahead = curve(Math.min(1, t + 1e-3)), behind = curve(Math.max(0, t - 1e-3));
          const dx = ahead.x - behind.x, dy = ahead.y - behind.y, len = Math.hypot(dx, dy) || 1;
          const half = (thin + (thick - thin) * Math.sin(Math.PI * t)) / 2;
          sides[0].push([c.x - dy / len * half, c.y + dx / len * half]);
          sides[1].push([c.x + dy / len * half, c.y - dx / len * half]);
        }
        shapes.push([...sides[0], ...sides[1].reverse()]);
      }
      return shapes;
    };

    // Long jumps make wide loops that can swing past the drawing window. If
    // any outline would leave it, pull every point a little toward the
    // centre and rebuild, until the whole path fits.
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    const fits = shapes => shapes.every(v => v.every(([x, y]) => x >= left && x <= right && y >= top && y <= bottom));
    let shapes = outlines(points);
    while (!fits(shapes)) {
      points.forEach(q => { q.x = cx + (q.x - cx) * 0.99; q.y = cy + (q.y - cy) * 0.99; });
      shapes = outlines(points);
    }

    p.push();
    p.noStroke();
    p.fill('#ffffff');
    // White difference inverts where outlines cross, so overlaps turn back
    // to black.
    p.blendMode(p.DIFFERENCE);
    for (const shape of shapes) {
      p.beginShape();
      for (const [x, y] of shape) p.vertex(x, y);
      p.endShape(p.CLOSE);
    }
    p.pop();
  },
});
