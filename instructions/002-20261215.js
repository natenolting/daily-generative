// 002-20261215
INSTRUCTIONS.push({
  id: '002-20261215',
  title: '20261215',
  text: 'Select 1000 points on the canvas\n1. Between two random points from the selected A and B, draw an arc. This arc can not intersect with any other arcs.\n2. Continue with another arc from B to another point, continuing until an intersection occurs.\nLoop back to 1 until all points are connected or no more can be connected.',
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const weights = [0.02, 0.08, 0.16, 0.12].map(t => t * (W + H) / 2);
    const inset = MARGIN + Math.max(...weights) / 2;
    const points = Array.from({ length: 1000 }, (_, id) => ({
      x: rng.range(inset, W - inset), y: rng.range(inset, H - MARGIN - 60 - Math.max(...weights) / 2), id,
    }));
    const unused = new Set(points.map(point => point.id));
    const arcs = [];
    const tau = Math.PI * 2, sweep = Math.PI / 2, samples = 12;
    const shuffle = values => {
      for (let i = values.length - 1; i > 0; i--) {
        const j = rng.int(0, i); [values[i], values[j]] = [values[j], values[i]];
      }
      return values;
    };
    const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
    const pointSegment2 = (q, a, b) => {
      const length2 = dist2(a, b);
      const t = length2 ? Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / length2)) : 0;
      return (q.x - a.x - t * (b.x - a.x)) ** 2 + (q.y - a.y - t * (b.y - a.y)) ** 2;
    };
    const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const segmentDistance2 = (a, b, c, d) => {
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0;
      return Math.min(pointSegment2(a, c, d), pointSegment2(b, c, d), pointSegment2(c, a, b), pointSegment2(d, a, b));
    };
    const onArc = (arc, angle) => ((angle - arc.start) % tau + tau) % tau <= sweep + 1e-8;
    const makeArc = (a, b, side, weight) => {
      const dx = b.x - a.x, dy = b.y - a.y;
      const cx = (a.x + b.x) / 2 - side * dy / 2;
      const cy = (a.y + b.y) / 2 + side * dx / 2;
      const radius = Math.hypot(dx, dy) / Math.SQRT2;
      if (radius < 1) return null;
      const start = Math.atan2(a.y - cy, a.x - cx) + (side < 0 ? -sweep : 0);
      const poly = Array.from({ length: samples + 1 }, (_, i) => ({
        x: cx + radius * Math.cos(start + sweep * i / samples),
        y: cy + radius * Math.sin(start + sweep * i / samples),
      }));
      // A tube of this sagitta around the polyline contains the exact circle arc.
      const error = radius * (1 - Math.cos(sweep / samples / 2));
      const pad = weight / 2 + error + 0.5;
      const box = { left: Math.min(...poly.map(q => q.x)) - pad, right: Math.max(...poly.map(q => q.x)) + pad,
        top: Math.min(...poly.map(q => q.y)) - pad, bottom: Math.max(...poly.map(q => q.y)) + pad };
      if (box.left < MARGIN || box.right > W - MARGIN || box.top < MARGIN || box.bottom > H - MARGIN - 60) return null;
      return { a, b, cx, cy, radius, start, weight, poly, error, box };
    };
    const exactCrossing = (a, b, shared) => {
      const dx = b.cx - a.cx, dy = b.cy - a.cy, d = Math.hypot(dx, dy);
      if (d < 1e-8) return true; // Conservatively reject coincident circles.
      if (d > a.radius + b.radius + 1e-8 || d < Math.abs(a.radius - b.radius) - 1e-8) return false;
      const along = (a.radius ** 2 - b.radius ** 2 + d ** 2) / (2 * d);
      const height = Math.sqrt(Math.max(0, a.radius ** 2 - along ** 2));
      for (const sign of [-1, 1]) {
        const q = { x: a.cx + along * dx / d - sign * height * dy / d,
          y: a.cy + along * dy / d + sign * height * dx / d };
        if (onArc(a, Math.atan2(q.y - a.cy, q.x - a.cx)) && onArc(b, Math.atan2(q.y - b.cy, q.x - b.cx)) &&
            (!shared || dist2(q, shared) > 1e-8)) return true;
      }
      return false;
    };
    const valid = candidate => {
      if (!candidate) return false;
      for (const existing of arcs) {
        const a = candidate.box, b = existing.box;
        if (a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top) continue;
        const shared = candidate.a.id === existing.b.id ? candidate.a : null;
        if (exactCrossing(candidate, existing, shared)) return false;
        const gap = (candidate.weight + existing.weight) / 2 + candidate.error + existing.error + 1;
        for (let i = 0; i < samples; i++) for (let j = 0; j < samples; j++) {
          // Adjacent strokes may join within their common endpoint's cap region.
          if (shared && [candidate.poly[i], candidate.poly[i + 1], existing.poly[j], existing.poly[j + 1]]
            .every(q => dist2(q, shared) <= (gap * 1.6) ** 2)) continue;
          if (segmentDistance2(candidate.poly[i], candidate.poly[i + 1], existing.poly[j], existing.poly[j + 1]) < gap ** 2) return false;
        }
      }
      return true;
    };
    const freePoints = weight => points.filter(point => unused.has(point.id) && arcs.every(arc => {
      const clearance = (arc.weight + weight) / 2 + arc.error + 1;
      return arc.poly.slice(1).every((q, i) => pointSegment2(point, arc.poly[i], q) >= clearance ** 2);
    }));
    const add = arc => {
      arcs.push(arc); unused.delete(arc.a.id); unused.delete(arc.b.id);
      p.strokeWeight(arc.weight);
      p.arc(arc.cx, arc.cy, arc.radius * 2, arc.radius * 2, arc.start, arc.start + sweep);
    };
    p.noFill(); p.stroke('#ffffff'); p.strokeCap(p.ROUND);
    while (unused.size > 1) {
      let first = null;
      // Exhaust both arc directions for every remaining pair at every permitted width.
      for (const weight of shuffle([...weights])) {
        const available = shuffle(freePoints(weight));
        for (let i = 0; i < available.length && !first; i++) for (let j = i + 1; j < available.length && !first; j++) {
          const side = rng.pick([-1, 1]);
          for (const direction of [side, -side]) {
            const candidate = makeArc(available[i], available[j], direction, weight);
            if (valid(candidate)) { first = candidate; break; }
          }
        }
        if (first) break;
      }
      if (!first) break;
      add(first);
      let end = first.b;
      while (unused.size) {
        const available = freePoints(first.weight);
        if (!available.length) break;
        const candidate = makeArc(end, rng.pick(available), rng.pick([-1, 1]), first.weight);
        if (!valid(candidate)) break; // Stop before drawing the intersecting proposal.
        add(candidate); end = candidate.b;
      }
    }
  }
});
