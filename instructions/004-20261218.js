// 004-20261218
INSTRUCTIONS.push({
  id: '004-20261218',
  title: '20261218',
  text: 'Select 50 points evenly distributed on the canvas\n\n1. Select two points\n2. Draw a smooth Bézier curving path between the two points\n3. Find another point that has not been drawn to.\n4. Continue the smooth Bézier curving path to the next point\n5. Loop back to 3 for the rest of the points.',
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const average = (W + H) / 2;
    const thin = 0.02 * average, thick = 0.10 * average;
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

    // Visiting order: start at a random point and its nearest neighbour, then
    // always go to the nearest point not yet drawn to.
    const order = [points.splice(rng.int(0, points.length - 1), 1)[0]];
    while (points.length) {
      const last = order[order.length - 1];
      let k = 0;
      points.forEach((q, i) => { if (Math.hypot(q.x - last.x, q.y - last.y) < Math.hypot(points[k].x - last.x, points[k].y - last.y)) k = i; });
      order.push(points.splice(k, 1)[0]);
    }
    points.push(...order);

    // One smooth path: Catmull-Rom tangents turned into cubic Bézier control
    // points, so the curve passes through every point without corners.
    const at = i => points[Math.max(0, Math.min(points.length - 1, i))];
    const bezier = (a, b, c, d, t) => {
      const u = 1 - t;
      return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    };

    p.push();
    // Curves can swing past the points. Clip to the drawing window so the
    // margin and footer stay clear.
    p.drawingContext.beginPath();
    p.drawingContext.rect(left, top, right - left, bottom - top);
    p.drawingContext.clip();
    p.stroke('#ffffff');
    p.noFill();
    p.strokeCap(p.ROUND);
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      const steps = Math.max(24, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 3));
      let prev = p1;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const next = { x: bezier(p1.x, c1.x, c2.x, p2.x, t), y: bezier(p1.y, c1.y, c2.y, p2.y, t) };
        // Stroke swells from 2% at each point to 10% between points.
        p.strokeWeight(thin + (thick - thin) * Math.sin(Math.PI * t));
        p.line(prev.x, prev.y, next.x, next.y);
        prev = next;
      }
    }
    p.pop();
  },
});
