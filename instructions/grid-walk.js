// grid-walk
INSTRUCTIONS.push({
  id: 'grid-walk',
  title: 'Grid walk',
  text: 'Place points on a grid. From any point, draw a line to a neighboring point not yet visited. When stuck, lift the pen and begin again from an unvisited point. Stop when every point has been visited.',
  draw(p, rng) {
    const cols = rng.int(6, 14);
    const cell = (W - 2 * MARGIN) / (cols - 1);
    const rows = Math.floor((H - 2 * MARGIN) / cell) + 1;
    const oy = (H - (rows - 1) * cell) / 2;
    const pos = (c, r) => [MARGIN + c * cell, oy + r * cell];
    const visited = new Set();
    const key = (c, r) => c + ',' + r;
    const unvisited = () => {
      const out = [];
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++)
        if (!visited.has(key(c, r))) out.push([c, r]);
      return out;
    };
    const steps = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
    p.stroke(INK); p.strokeWeight(rng.range(2, 6)); p.strokeCap(p.ROUND); p.noFill();

    let rest = unvisited();
    while (rest.length) {
      let [c, r] = rng.pick(rest);
      visited.add(key(c, r));
      const path = [pos(c, r)];
      while (true) {
        const next = steps.map(([dc, dr]) => [c + dc, r + dr])
          .filter(([nc, nr]) => nc >= 0 && nc < cols && nr >= 0 && nr < rows && !visited.has(key(nc, nr)));
        if (!next.length) break;
        [c, r] = rng.pick(next);
        visited.add(key(c, r));
        path.push(pos(c, r));
      }
      if (path.length === 1) { p.point(...path[0]); }
      else { p.beginShape(); path.forEach(v => p.vertex(...v)); p.endShape(); }
      rest = unvisited();
    }
  }
});
