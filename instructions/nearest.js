// nearest
INSTRUCTIONS.push({
  id: 'nearest',
  title: 'Nearest',
  text: 'Draw circles of different sizes so that none touch. From the center of each circle, draw a line to the nearest point on the circle closest to it.',
  draw(p, rng) {
    const target = rng.int(8, 30);
    const circles = [];
    for (let tries = 0; circles.length < target && tries < 5000; tries++) {
      const r = rng.range(20, 160);
      const x = rng.range(MARGIN + r, W - MARGIN - r);
      const y = rng.range(MARGIN + r, H - MARGIN - r);
      if (circles.every(c => Math.hypot(c.x - x, c.y - y) > c.r + r + 12)) circles.push({ x, y, r });
    }
    p.stroke(INK); p.noFill(); p.strokeWeight(3);
    for (const c of circles) p.circle(c.x, c.y, c.r * 2);
    p.strokeWeight(1.5);
    for (const c of circles) {
      let best = null, bd = Infinity;
      for (const o of circles) {
        if (o === c) continue;
        const d = Math.hypot(o.x - c.x, o.y - c.y) - o.r;
        if (d < bd) { bd = d; best = o; }
      }
      if (!best) continue;
      const ang = Math.atan2(c.y - best.y, c.x - best.x);
      p.line(c.x, c.y, best.x + Math.cos(ang) * best.r, best.y + Math.sin(ang) * best.r);
      p.push(); p.noStroke(); p.fill(INK); p.circle(c.x, c.y, 7); p.pop();
    }
  }
});
