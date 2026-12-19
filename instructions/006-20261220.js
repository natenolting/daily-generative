// 006-20261220
INSTRUCTIONS.push({
  id: '006-20261220',
  title: '20261220',
  text: "Pick 1000 points on the canvas\nDraw between them with non-straight lines\nNo lines can cross one another",
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const weight = 0.0025 * (W + H) / 2;
    const left = MARGIN, top = MARGIN, right = W - MARGIN, bottom = H - MARGIN - 60;
    const inset = weight;

    // 1000 points scattered at random, never closer than a few strokes, so
    // two lines never melt into one at a point.
    const gap = 4 * weight;
    const cell = gap;
    const grid = new Map();
    const key = (i, j) => i * 4096 + j;
    const points = [];
    while (points.length < 1000) {
      const q = { x: rng.range(left + inset, right - inset), y: rng.range(top + inset, bottom - inset) };
      const ci = Math.floor(q.x / cell), cj = Math.floor(q.y / cell);
      let free = true;
      for (let i = ci - 1; i <= ci + 1 && free; i++) {
        for (let j = cj - 1; j <= cj + 1 && free; j++) {
          for (const o of grid.get(key(i, j)) || []) if (Math.hypot(q.x - o.x, q.y - o.y) < gap) { free = false; break; }
        }
      }
      if (!free) continue;
      points.push(q);
      const k = key(ci, cj);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(q);
    }

    // Which points to join: the shortest web that reaches every point (a
    // minimum spanning tree). As straight lines it never crosses itself.
    const n = points.length;
    const best = new Array(n).fill(Infinity), from = new Array(n).fill(-1), done = new Array(n).fill(false);
    best[0] = 0;
    const edges = [];
    for (let step = 0; step < n; step++) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || best[i] < best[u])) u = i;
      done[u] = true;
      if (from[u] >= 0) edges.push({ a: from[u], b: u, bend: (rng.random() < 0.5 ? -1 : 1) * rng.range(0.25, 0.5) });
      for (let i = 0; i < n; i++) {
        if (done[i]) continue;
        const d = Math.hypot(points[i].x - points[u].x, points[i].y - points[u].y);
        if (d < best[i]) { best[i] = d; from[i] = u; }
      }
    }

    // Each line is a quadratic Bézier arc: its control point sits off the
    // straight line by `bend` times its length. The polyline is what gets
    // drawn and what gets checked.
    const curve = e => {
      const A = points[e.a], B = points[e.b];
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy);
      const C = { x: (A.x + B.x) / 2 - dy * e.bend, y: (A.y + B.y) / 2 + dx * e.bend };
      const steps = Math.max(8, Math.ceil(len / 3));
      const pts = [];
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, u = 1 - t;
        pts.push({ x: u * u * A.x + 2 * u * t * C.x + t * t * B.x, y: u * u * A.y + 2 * u * t * C.y + t * t * B.y });
      }
      pts[0] = { x: A.x, y: A.y };
      pts[steps] = { x: B.x, y: B.y };
      return pts;
    };

    const cross = (p1, p2, p3) => (p2.x - p1.x) * (p3.y - p1.y) - (p2.y - p1.y) * (p3.x - p1.x);
    const pointToSeg = (q, a, b) => {
      const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2)) : 0;
      return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
    };
    const segGap = (a, b, c, d) => {
      const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
      if (((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) && d1 && d2 && d3 && d4) return 0;
      return Math.min(pointToSeg(a, c, d), pointToSeg(b, c, d), pointToSeg(c, a, b), pointToSeg(d, a, b));
    };

    // Find every line that crosses, or passes within one stroke of, another
    // line or the window edge. Lines that share a point may meet there, but
    // nowhere else, and must leave it at a clear angle.
    const near = 3 * weight;
    const minAngle = Math.PI / 9;
    const conflicts = polys => {
      const bad = new Set();
      const segGrid = new Map(), size = 16;
      polys.forEach((pts, e) => {
        for (let s = 0; s < pts.length - 1; s++) {
          const a = pts[s], b = pts[s + 1];
          if (Math.min(a.x, b.x) < left || Math.max(a.x, b.x) > right || Math.min(a.y, b.y) < top || Math.max(a.y, b.y) > bottom) bad.add(e);
          const i0 = Math.floor((Math.min(a.x, b.x) - weight) / size), i1 = Math.floor((Math.max(a.x, b.x) + weight) / size);
          const j0 = Math.floor((Math.min(a.y, b.y) - weight) / size), j1 = Math.floor((Math.max(a.y, b.y) + weight) / size);
          for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const k = key(i, j);
            if (!segGrid.has(k)) segGrid.set(k, []);
            segGrid.get(k).push([e, s]);
          }
        }
      });
      for (const list of segGrid.values()) {
        for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
          const [e, s] = list[x], [f, t] = list[y];
          if (e === f || (bad.has(e) && bad.has(f))) continue;
          const P = polys[e], Q = polys[f];
          const a = P[s], b = P[s + 1], c = Q[t], d = Q[t + 1];
          if (Math.min(a.x, b.x) - Math.max(c.x, d.x) > weight || Math.min(c.x, d.x) - Math.max(a.x, b.x) > weight ||
              Math.min(a.y, b.y) - Math.max(c.y, d.y) > weight || Math.min(c.y, d.y) - Math.max(a.y, b.y) > weight) continue;
          const shared = [edges[e].a, edges[e].b].find(v => v === edges[f].a || v === edges[f].b);
          let limit = weight;
          if (shared !== undefined) {
            const S = points[shared];
            if (pointToSeg(S, a, b) < 1e-9 && pointToSeg(S, c, d) < 1e-9) continue;
            if (Math.min(Math.hypot(a.x - S.x, a.y - S.y), Math.hypot(b.x - S.x, b.y - S.y)) < near &&
                Math.min(Math.hypot(c.x - S.x, c.y - S.y), Math.hypot(d.x - S.x, d.y - S.y)) < near) limit = 0;
          }
          if (segGap(a, b, c, d) <= limit) { bad.add(e); bad.add(f); }
        }
      }
      // Lines that share a point must leave it at least 20 degrees apart.
      const leaving = new Map();
      polys.forEach((pts, e) => {
        const ends = [[edges[e].a, pts[0], pts[1]], [edges[e].b, pts[pts.length - 1], pts[pts.length - 2]]];
        for (const [v, S, next] of ends) {
          if (!leaving.has(v)) leaving.set(v, []);
          leaving.get(v).push([e, Math.atan2(next.y - S.y, next.x - S.x)]);
        }
      });
      for (const list of leaving.values()) {
        for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
          let diff = Math.abs(list[x][1] - list[y][1]) % (2 * Math.PI);
          if (diff > Math.PI) diff = 2 * Math.PI - diff;
          if (diff < minAngle) { bad.add(list[x][0]); bad.add(list[y][0]); }
        }
      }
      return bad;
    };

    // Untangle: a line in trouble first bows the other way, then bows less.
    // It never goes straight: the bend stops at 0.1 of its length.
    const floor = 0.1;
    let polys = edges.map(curve);
    for (let round = 0; round < 60; round++) {
      const bad = conflicts(polys);
      if (!bad.size) break;
      for (const e of bad) {
        const edge = edges[e];
        if (round % 2 === 0) edge.bend = -edge.bend;
        else edge.bend = Math.sign(edge.bend) * Math.max(floor, Math.abs(edge.bend) * 0.75);
        polys[e] = curve(edge);
      }
      if (round === 59) throw new Error('006: could not untangle every line');
    }

    p.push();
    p.noFill();
    p.stroke('#ffffff');
    p.strokeWeight(weight);
    p.strokeCap(p.ROUND);
    p.strokeJoin(p.ROUND);
    for (const pts of polys) {
      p.beginShape();
      for (const q of pts) p.vertex(q.x, q.y);
      p.endShape();
    }
    p.pop();
  },
});
