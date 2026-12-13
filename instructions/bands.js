// bands
INSTRUCTIONS.push({
  id: 'bands',
  title: 'Bands',
  text: 'Divide the surface into horizontal bands of unequal height. Fill each band with parallel lines at one of four angles: 0°, 45°, 90°, 135°. No two neighboring bands share an angle.',
  draw(p, rng) {
    const n = rng.int(3, 9);
    const cuts = Array.from({ length: n - 1 }, () => rng.random()).sort((a, b) => a - b);
    const edges = [0, ...cuts, 1].map(t => MARGIN + t * (H - 2 * MARGIN));
    const gap = rng.range(10, 22);
    p.stroke(INK); p.strokeWeight(rng.range(1.5, 3));
    let prev = -1;
    for (let i = 0; i < n; i++) {
      let a; do { a = rng.int(0, 3); } while (a === prev);
      prev = a;
      hatch(p, MARGIN, edges[i], W - MARGIN, edges[i + 1], a * 45, gap);
    }
  }
});
