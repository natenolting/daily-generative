// 013-20270101
INSTRUCTIONS.push({
  id: '013-20270101',
  title: 'Imperfect Repetition',
  text: 'Draw a horizontal line without the aid of a ruler. Draw another line immediately below it, attempting to reproduce the first line as accurately as possible. Repeat, using only the most recently drawn line as a reference, until the surface is filled.',
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const left = MARGIN, top = MARGIN, bottom = H - MARGIN;
    const DX = 3, N = (W - 2 * MARGIN) / DX + 1;
    const NEAREST = 3, FARTHEST = 13; // vertical distance between neighbouring lines
    const STEEPEST = 1.2;             // slope the hand never exceeds
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // The hand. Its habits stay the same for the whole drawing.
    const spacing = rng.range(5, 6.5);         // the distance it aims for
    const tremor = rng.range(0.35, 0.8);       // unsteadiness
    const exaggerate = rng.range(0.03, 0.09);  // makes small bumps a bit bigger...
    const enough = rng.range(9, 26);           // ...until they are about this tall, px
    const lag = rng.pick([-1, 1]) * rng.range(0, 2.2); // copies a bit to one side, px
    const slips = rng.range(0.03, 0.12);       // chance of a slip in each line

    // A smooth random wobble between -1 and 1 with knots `reach` px apart.
    const wobble = reach => {
      const start = rng.random(), k = Array.from({ length: Math.ceil(N * DX / reach) + 3 }, () => rng.range(-1, 1));
      return i => {
        const t = i * DX / reach + start, j = Math.floor(t), f = t - j, s = f * f * (3 - 2 * f);
        return k[j] * (1 - s) + k[j + 1] * s;
      };
    };
    const average = (line, reach) => {
      const r = Math.round(reach / DX), sum = [0];
      for (const y of line) sum.push(sum[sum.length - 1] + y);
      return line.map((_, i) => {
        const a = Math.max(0, i - r), b = Math.min(N, i + r + 1);
        return (sum[b] - sum[a]) / (b - a);
      });
    };
    // Ease any slope steeper than STEEPEST by moving the line down, never up.
    const ease = line => {
      for (let i = 1; i < N; i++) line[i] = Math.max(line[i], line[i - 1] - STEEPEST * DX);
      for (let i = N - 2; i >= 0; i--) line[i] = Math.max(line[i], line[i + 1] - STEEPEST * DX);
      return line;
    };

    const first = () => {
      const slow = wobble(260), mid = wobble(70), fast = wobble(18);
      return ease(Array.from({ length: N }, (_, i) => top + 7 + 4 * slow(i) + 1.6 * mid(i) + 0.4 * fast(i)));
    };

    // Reproduce a line just below. The line above is the only thing it sees.
    const reproduce = above => {
      const seen = average(above, 6), around = average(above, 80);
      const slow = wobble(200), mid = wobble(55), fast = wobble(16);
      let slip = () => 0;
      if (rng.random() < slips) {
        const at = rng.range(0, N - 1), wide = rng.range(8, 34) / DX, size = rng.pick([-1, 1]) * rng.range(3, 7);
        slip = i => size * Math.exp(-(((i - at) / wide) ** 2));
      }
      return ease(above.map((y, i) => {
        const from = clamp(i - lag / DX, 0, N - 1), j = Math.min(N - 2, Math.floor(from));
        const copied = seen[j] + (seen[j + 1] - seen[j]) * (from - j);
        const error = tremor * (0.7 * slow(i) + 0.9 * mid(i) + 0.45 * fast(i)) + slip(i);
        const bump = clamp(seen[i] - around[i], -1.5 * enough, 1.5 * enough);
        const aim = copied + spacing + exaggerate * bump * (1 - (bump / enough) ** 2) + error;
        return y + clamp(aim - y, NEAREST, FARTHEST);
      }));
    };

    p.push();
    p.noFill();
    p.stroke('#ffffff');
    p.strokeCap(p.ROUND);
    p.strokeJoin(p.ROUND);
    // Lines run off the bottom edge of the surface; stop once a whole line would.
    for (let line = first(); Math.min(...line) <= bottom; line = reproduce(line)) {
      p.strokeWeight(rng.range(1, 1.5));
      let open = false;
      for (let i = 0; i < N; i++) {
        const x = left + i * DX, y = line[i], on = y <= bottom;
        const cross = i > 0 && on !== (line[i - 1] <= bottom)
          ? x - DX + DX * (bottom - line[i - 1]) / (y - line[i - 1]) : null;
        if (on && !open) { p.beginShape(); open = true; if (cross !== null) p.vertex(cross, bottom); }
        if (on) p.vertex(x, y);
        if (!on && open) { p.vertex(cross, bottom); p.endShape(); open = false; }
      }
      if (open) p.endShape();
    }
    p.pop();
  },
});
