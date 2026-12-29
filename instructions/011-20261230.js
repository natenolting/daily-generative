// 011-20261230
INSTRUCTIONS.push({
  id: '011-20261230',
  title: 'Satilites',
  text: "Create a large cluster of 1000 organic shapes. Tightly pack the shapes without overlapping any other shape in the cluster.\nCreate a small cluster of 100 organic shapes. Tightly pack the shapes without overlapping any other shape in the cluster. This cluster can not overlap any other cluster.\nRepeat the last instruction 9 times.",
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const average = (W + H) / 2;
    const thinnest = 0.0001 * average, thickest = 0.005 * average;
    const left = MARGIN, top = MARGIN, right = W - MARGIN, bottom = H - MARGIN - 60;
    const gap = 1; // black space between neighbouring strokes
    const SIDES = 32;

    // An organic shape: a closed blob whose distance from its centre wobbles
    // with a few slow waves, drawn as a 32-point outline with round joins.
    // `inner` is a circle certainly inside it, `outer` one certainly around it.
    const blob = size => {
      const waves = [2, 3, 4, 5].map(k => ({ k, a: rng.range(0.03, 0.18), f: rng.range(0, 2 * Math.PI) }));
      const unit = [];
      for (let i = 0; i < SIDES; i++) {
        const t = 2 * Math.PI * i / SIDES;
        const r = size * (1 + waves.reduce((s, w) => s + w.a * Math.sin(w.k * t + w.f), 0));
        unit.push({ x: r * Math.cos(t), y: r * Math.sin(t) });
      }
      const radii = unit.map(q => Math.hypot(q.x, q.y));
      const s = { unit, inner: Math.min(...radii) * Math.cos(Math.PI / SIDES), outer: Math.max(...radii) };
      // Stroke width: 0.01% to 0.5% of the average side, log scale, but never
      // so heavy that the stroke fills the shape.
      s.weight = Math.min(Math.exp(rng.range(Math.log(thinnest), Math.log(thickest))), 0.3 * s.inner);
      return s;
    };

    // Exact spacing test: two outlines must stay more than half of each
    // stroke plus the gap apart, and neither may sit inside the other.
    const segDist = (a, b, c, d) => {
      const cross = (o, u, v) => (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x);
      const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
      if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
      const toSeg = (q, u, v) => {
        const dx = v.x - u.x, dy = v.y - u.y, t = Math.max(0, Math.min(1, ((q.x - u.x) * dx + (q.y - u.y) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(q.x - u.x - t * dx, q.y - u.y - t * dy);
      };
      return Math.min(toSeg(a, c, d), toSeg(b, c, d), toSeg(c, a, b), toSeg(d, a, b));
    };
    const world = s => s.unit.map(q => ({ x: s.x + q.x, y: s.y + q.y }));
    // Inside a blob: blobs are star-shaped about their centre, so only the
    // one outline segment facing the point matters.
    const inside = (q, s) => {
      let t = Math.atan2(q.y - s.y, q.x - s.x);
      if (t < 0) t += 2 * Math.PI;
      const i = Math.floor(t / (2 * Math.PI / SIDES)) % SIDES;
      const a = s.unit[i], b = s.unit[(i + 1) % SIDES];
      return (b.x - a.x) * (q.y - s.y - a.y) - (b.y - a.y) * (q.x - s.x - a.x) > 0;
    };
    // Outline points in canvas space and their bounding box, worked out
    // once per position.
    const frame = s => {
      const P = world(s);
      s.P = P;
      s.box = [Math.min(...P.map(q => q.x)), Math.max(...P.map(q => q.x)), Math.min(...P.map(q => q.y)), Math.max(...P.map(q => q.y))];
    };
    const near = (P, [x0, x1, y0, y1], m) => {
      const out = [];
      for (let i = 0; i < SIDES; i++) {
        const a = P[i], b = P[(i + 1) % SIDES];
        if (Math.max(a.x, b.x) >= x0 - m && Math.min(a.x, b.x) <= x1 + m && Math.max(a.y, b.y) >= y0 - m && Math.min(a.y, b.y) <= y1 + m) out.push(i);
      }
      return out;
    };
    const clash = (A, B) => {
      const need = (A.weight + B.weight) / 2 + gap;
      const [ax0, ax1, ay0, ay1] = A.box, [bx0, bx1, by0, by1] = B.box;
      if (ax0 - bx1 > need || bx0 - ax1 > need || ay0 - by1 > need || by0 - ay1 > need) return false;
      const SA = near(A.P, B.box, need), SB = near(B.P, A.box, need);
      for (const i of SA) {
        const a = A.P[i], b = A.P[(i + 1) % SIDES];
        for (const j of SB) {
          const c = B.P[j], d = B.P[(j + 1) % SIDES];
          if (Math.min(a.x, b.x) - Math.max(c.x, d.x) > need || Math.min(c.x, d.x) - Math.max(a.x, b.x) > need ||
              Math.min(a.y, b.y) - Math.max(c.y, d.y) > need || Math.min(c.y, d.y) - Math.max(a.y, b.y) > need) continue;
          if (segDist(a, b, c, d) <= need) return true;
        }
      }
      return inside(A.P[0], B) || inside(B.P[0], A);
    };

    // One cluster, built around (0, 0). Each new shape slides in along a
    // few directions and takes the spot nearest the centre where it fits,
    // always pressed against a neighbour.
    const cluster = (count, scale) => {
      const placed = [];
      const grid = new Map(), cell = 4 * scale;
      const key = (i, j) => i * 100000 + j;
      const nearby = (x, y, reach) => {
        const out = [];
        for (let i = Math.floor((x - reach) / cell); i <= Math.floor((x + reach) / cell); i++)
          for (let j = Math.floor((y - reach) / cell); j <= Math.floor((y + reach) / cell); j++)
            for (const o of grid.get(key(i, j)) || []) out.push(o);
        return out;
      };
      let edge = 0;
      for (let n = 0; n < count; n++) {
        const s = blob(scale * Math.pow(rng.range(0.3, 1), 1.5));
        const fits = (x, y) => {
          s.x = x; s.y = y;
          frame(s);
          return !nearby(x, y, s.outer + 2 * scale + thickest + gap).some(o => {
            const d = Math.hypot(o.x - x, o.y - y), need = (o.weight + s.weight) / 2 + gap;
            return d < o.outer + s.outer + need && (d < o.inner + s.inner || clash(s, o));
          });
        };
        let best = { r: 0, x: 0, y: 0 };
        if (placed.length) {
          best = null;
          const start = Math.max(0, edge - 2 * scale);
          for (let t = 0; t < 8; t++) {
            const ang = rng.range(0, 2 * Math.PI), ux = Math.cos(ang), uy = Math.sin(ang);
            let r = start;
            if (fits(r * ux, r * uy)) {
              while (r > 0 && fits((r - 1) * ux, (r - 1) * uy)) r -= 1;
            } else {
              do r += 1; while (!fits(r * ux, r * uy));
            }
            if (!best || r < best.r) best = { r, x: r * ux, y: r * uy };
          }
        }
        s.x = best.x; s.y = best.y;
        frame(s);
        placed.push(s);
        const k = key(Math.floor(s.x / cell), Math.floor(s.y / cell));
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(s);
        edge = Math.max(edge, Math.hypot(s.x, s.y) + s.outer);
      }
      return { shapes: placed, reach: Math.max(...placed.map(s => Math.hypot(s.x, s.y) + s.outer + s.weight / 2)) };
    };

    // One large cluster of 1000 and ten small satellites of 100 (the small
    // cluster, then nine repeats). Each cluster stays inside its own circle;
    // the circles never meet, so clusters never overlap. If they do not all
    // fit in the window, every cluster is rebuilt with smaller shapes.
    let scale = 8.4;
    for (let attempt = 0; ; attempt++) {
      if (attempt > 30) throw new Error('011: could not fit the clusters');
      const big = cluster(1000, scale);
      const smalls = Array.from({ length: 10 }, () => cluster(100, scale));
      const spots = [];
      const place = c => {
        if (right - left < 2 * c.reach || bottom - top < 2 * c.reach) return false;
        for (let t = 0; t < 800; t++) {
          const x = rng.range(left + c.reach, right - c.reach), y = rng.range(top + c.reach, bottom - c.reach);
          if (spots.every(o => Math.hypot(x - o.x, y - o.y) > c.reach + o.c.reach + 12)) { spots.push({ x, y, c }); return true; }
        }
        return false;
      };
      if (!place(big) || !smalls.every(place)) { scale *= 0.93; continue; }

      p.push();
      p.noFill();
      p.stroke('#ffffff');
      p.strokeJoin(p.ROUND);
      for (const { x, y, c } of spots) {
        for (const s of c.shapes) {
          p.strokeWeight(s.weight);
          p.beginShape();
          for (const q of s.unit) p.vertex(x + s.x + q.x, y + s.y + q.y);
          p.endShape(p.CLOSE);
        }
      }
      p.pop();
      return;
    }
  },
});
