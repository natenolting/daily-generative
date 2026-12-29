// 010-20261228
INSTRUCTIONS.push({
  id: '010-20261228',
  title: 'Clusters',
  text: "1. Create a cluster of 100 shapes, including triangles, circles, and diamonds. Tightly pack the shapes without overlapping any other shape in the cluster. This cluster can not overlap any other cluster.\n   Repeat #1 nine times",
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const average = (W + H) / 2;
    const thinnest = 0.0001 * average, thickest = 0.005 * average;
    const left = MARGIN, top = MARGIN, right = W - MARGIN, bottom = H - MARGIN - 60;
    const gap = 1; // black space between neighbouring strokes

    // Every shape is a circle, an equilateral triangle or a diamond (a
    // rhombus taller than it is wide). All three have an incircle, so moving
    // every edge out by d is the same shape scaled about its centre to
    // inradius r + d. A mitred stroke of width w covers r - w/2 to r + w/2.
    // `outline(s, d)` is the shape grown by d, as a polygon (or a circle).
    const outline = (s, d) => {
      const k = (s.r + d) / s.r;
      if (s.kind === 'circle') return { circle: true, x: s.x, y: s.y, r: s.r + d };
      return { pts: s.unit.map(q => ({ x: s.x + q.x * k, y: s.y + q.y * k })) };
    };
    const make = (kind, size, turn) => {
      if (kind === 'circle') return { kind, r: size, R: size, unit: null };
      if (kind === 'triangle') {
        const unit = [0, 1, 2].map(i => ({ x: size * Math.cos(turn + 2 * Math.PI * i / 3), y: size * Math.sin(turn + 2 * Math.PI * i / 3) }));
        return { kind, r: size / 2, R: size, unit };
      }
      // Diamond: half-diagonals h (long) and h / stretch (short).
      const h = size, v = size / rng.range(1.4, 1.8);
      const c = Math.cos(turn), sn = Math.sin(turn);
      const unit = [[0, -h], [v, 0], [0, h], [-v, 0]].map(([x, y]) => ({ x: x * c - y * sn, y: x * sn + y * c }));
      return { kind, r: h * v / Math.hypot(h, v), R: h, unit };
    };

    // Exact overlap test between two grown shapes (polygons are convex).
    const edgesOf = pts => pts.map((a, i) => [a, pts[(i + 1) % pts.length]]);
    const distToPoly = (q, pts) => {
      let inside = true, best = Infinity;
      for (const [a, b] of edgesOf(pts)) {
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2));
        best = Math.min(best, Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy));
        if (dx * (q.y - a.y) - dy * (q.x - a.x) < 0) inside = false;
      }
      return inside ? -best : best;
    };
    const separated = (P, Q) => [[P, Q], [Q, P]].some(([U, V]) => edgesOf(U).some(([a, b]) => {
      const nx = b.y - a.y, ny = a.x - b.x; // outward for clockwise-in-screen (counter-clockwise maths) order
      return V.every(q => (q.x - a.x) * nx + (q.y - a.y) * ny > 0);
    }));
    const overlap = (A, B) => {
      if (A.circle && B.circle) return Math.hypot(A.x - B.x, A.y - B.y) <= A.r + B.r;
      if (A.circle) return distToPoly(A, B.pts) <= A.r;
      if (B.circle) return distToPoly(B, A.pts) <= B.r;
      return !separated(A.pts, B.pts);
    };

    // One cluster, built around (0, 0). Each new shape slides in from the
    // centre along several directions and takes the closest spot where it
    // fits, so the shapes pack tightly.
    const cluster = scale => {
      const kinds = ['triangle', 'circle', 'diamond'];
      const placed = [];
      let edge = 0;
      for (let n = 0; n < 100; n++) {
        // The first three are one of each kind, so every cluster has all three.
        const kind = n < 3 ? kinds[n] : rng.pick(kinds);
        const s = make(kind, scale * Math.pow(rng.range(0.15, 1), 1.5), rng.range(0, 2 * Math.PI));
        s.weight = Math.exp(rng.range(Math.log(thinnest), Math.log(thickest)));
        s.pad = s.weight / 2 + gap / 2; // grow by this much for spacing tests
        // Keep every polygon in one winding order, which `separated` relies on.
        if (s.unit && edgesOf(s.unit).reduce((t, [a, b]) => t + a.x * b.y - b.x * a.y, 0) < 0) s.unit.reverse();
        let best = null;
        const tries = placed.length ? 8 : 1;
        // The middle is already full, so each slide starts just inside the
        // cluster's current edge rather than at the centre.
        const start = Math.max(0, edge - 1.5 * scale);
        for (let t = 0; t < tries; t++) {
          const ang = rng.range(0, 2 * Math.PI), ux = Math.cos(ang), uy = Math.sin(ang);
          const fits = r => {
            s.x = r * ux; s.y = r * uy;
            const mine = outline(s, s.pad);
            return !placed.some(o => {
              const reach = s.R * (s.r + s.pad) / s.r + o.R * (o.r + o.pad) / o.r;
              return Math.hypot(s.x - o.x, s.y - o.y) < reach && overlap(mine, outline(o, o.pad));
            });
          };
          let r = start;
          if (placed.length && fits(r)) {
            // Started in open space: slide inward until the next step would
            // hit something, so the shape always ends up against a neighbour.
            while (r > 0 && fits(r - 1)) r -= 1;
          } else {
            for (let guard = 0; guard < 4000; guard++) {
              s.x = r * ux; s.y = r * uy;
              // Jump past any shape whose incircle certainly collides.
              let jumped = false;
              for (const o of placed) {
                const need = s.r + s.pad + o.r + o.pad;
                const dx = s.x - o.x, dy = s.y - o.y;
                if (dx * dx + dy * dy < need * need) {
                  const along = (o.x - s.x) * ux + (o.y - s.y) * uy, perp2 = dx * dx + dy * dy - along * along;
                  r += Math.max(0.25, along + Math.sqrt(Math.max(0, need * need - perp2)));
                  jumped = true;
                  break;
                }
              }
              if (jumped) continue;
              if (fits(r)) break;
              r += 1;
            }
          }
          s.x = r * ux; s.y = r * uy;
          if (!best || r < best.r) best = { r, x: s.x, y: s.y };
          if (!placed.length) break;
        }
        s.x = best.x; s.y = best.y;
        placed.push(s);
        edge = Math.max(edge, Math.hypot(s.x, s.y) + s.R * (s.r + s.pad) / s.r);
      }
      const reach = Math.max(...placed.map(s => Math.hypot(s.x, s.y) + s.R * (s.r + s.weight / 2) / s.r));
      return { shapes: placed, reach };
    };

    // Ten clusters, each kept inside its own circle; the circles never meet,
    // so no cluster overlaps another. Cluster sizes vary. If the ten do not
    // all fit in the window, every cluster is rebuilt a little smaller.
    let size = 22;
    for (let attempt = 0; ; attempt++) {
      if (attempt > 40) throw new Error('010: could not fit ten clusters');
      const built = Array.from({ length: 10 }, () => cluster(size * rng.range(0.55, 1)));
      built.sort((a, b) => b.reach - a.reach);
      const spots = [];
      let ok = true;
      for (const c of built) {
        let spot = null;
        for (let t = 0; t < 600 && !spot; t++) {
          const x = rng.range(left + c.reach, right - c.reach), y = rng.range(top + c.reach, bottom - c.reach);
          if (right - left < 2 * c.reach || bottom - top < 2 * c.reach) break;
          if (spots.every(o => Math.hypot(x - o.x, y - o.y) > c.reach + o.c.reach + 12)) spot = { x, y, c };
        }
        if (!spot) { ok = false; break; }
        spots.push(spot);
      }
      if (!ok) { size *= 0.95; continue; }

      p.push();
      p.noFill();
      p.stroke('#ffffff');
      p.strokeJoin(p.MITER);
      for (const { x, y, c } of spots) {
        for (const s of c.shapes) {
          p.strokeWeight(s.weight);
          if (s.kind === 'circle') p.circle(x + s.x, y + s.y, 2 * s.r);
          else {
            p.beginShape();
            for (const q of s.unit) p.vertex(x + s.x + q.x, y + s.y + q.y);
            p.endShape(p.CLOSE);
          }
        }
      }
      p.pop();
      return;
    }
  },
});
