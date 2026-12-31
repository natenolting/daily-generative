// 012-20261231
INSTRUCTIONS.push({
  id: '012-20261231',
  title: 'Accumulation',
  text: 'Place a point anywhere within a square. Place a second point at a fixed distance from the first. Continue placing points at the same distance from the preceding point, without overlapping any existing point. Connect each point to its predecessor. Continue until no further point can be placed.',
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const TAU = 2 * Math.PI;
    const side = W - 2 * MARGIN;
    const left = MARGIN, top = (H - side) / 2;
    const mod = a => ((a % TAU) + TAU) % TAU;

    const size = rng.range(9, 15);             // diameter of a point
    const apart = size + 1;                    // centres never closer than this
    const step = side * rng.range(0.16, 0.5);  // the fixed distance
    // The walk tries to make this same turn at every point.
    const turn = rng.pick([-1, 1]) * rng.range(0.3, 0.95) * Math.PI;

    // Centres stay far enough inside for the whole point to be in the square.
    const x0 = left + size / 2 + 1, x1 = left + side - size / 2 - 1;
    const y0 = top + size / 2 + 1, y1 = top + side - size / 2 - 1;

    const cell = apart, grid = new Map();
    const key = (i, j) => i * 10000 + j;
    const points = [];
    const add = q => {
      points.push(q);
      const k = key(Math.floor(q.x / cell), Math.floor(q.y / cell));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(q);
    };

    // Every direction from `c` that is not allowed, as [from, to] arcs in
    // 0..TAU: those leaving the square and those overlapping a point.
    const blockedArcs = c => {
      const arcs = [];
      const block = (mid, half) => {
        const a = mod(mid - half), b = a + 2 * half;
        if (b > TAU) arcs.push([a, TAU], [0, b - TAU]); else arcs.push([a, b]);
      };
      for (const [mid, room] of [[0, x1 - c.x], [Math.PI / 2, y1 - c.y], [Math.PI, c.x - x0], [1.5 * Math.PI, c.y - y0]])
        if (room < step) block(mid, Math.acos(Math.max(-1, room / step)));
      const reach = step + apart;
      for (let i = Math.floor((c.x - reach) / cell); i <= Math.floor((c.x + reach) / cell); i++) {
        for (let j = Math.floor((c.y - reach) / cell); j <= Math.floor((c.y + reach) / cell); j++) {
          for (const q of grid.get(key(i, j)) || []) {
            const d = Math.hypot(q.x - c.x, q.y - c.y);
            if (d <= step - apart || d >= step + apart) continue;
            block(Math.atan2(q.y - c.y, q.x - c.x), Math.acos((d * d + step * step - apart * apart) / (2 * d * step)));
          }
        }
      }
      return arcs.sort((a, b) => a[0] - b[0]);
    };

    // The free direction nearest to `want`, or null when every direction is
    // blocked, which is exactly when no further point can be placed.
    const nearestFree = (c, want) => {
      const EPS = 1e-7;
      const free = [];
      let end = 0;
      for (const [a, b] of blockedArcs(c)) {
        if (a > end + 2 * EPS) free.push([end + EPS, a - EPS]);
        end = Math.max(end, b);
      }
      if (TAU > end + 2 * EPS) free.push([end + EPS, TAU - EPS]);
      let best = null;
      for (const [a, b] of free) {
        if (want >= a && want <= b) return want;
        for (const e of [a, b]) {
          const off = Math.min(mod(e - want), mod(want - e));
          if (!best || off < best.off) best = { off, e };
        }
      }
      return best && best.e;
    };

    add({ x: rng.range(x0, x1), y: rng.range(y0, y1) });
    let heading = rng.range(0, TAU);
    for (;;) {
      const c = points[points.length - 1];
      const dir = nearestFree(c, mod(heading + turn));
      if (dir === null) break;
      add({ x: c.x + step * Math.cos(dir), y: c.y + step * Math.sin(dir) });
      heading = dir;
    }

    p.push();
    p.stroke('#ffffff');
    p.noFill();
    p.strokeWeight(0.5);
    for (let i = 1; i < points.length; i++) p.line(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y);
    p.fill('#000000');
    p.strokeWeight(1);
    for (const q of points) p.circle(q.x, q.y, size - 1);
    p.pop();
  },
});
