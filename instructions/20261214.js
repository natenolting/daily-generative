// 20261214
INSTRUCTIONS.push({
  id: '20261214',
  title: '20261214',
  font: 'EB Garamond',
  text: 'Start with three line segments that do not touch one another.\nAdd another line segment only touches two of the existing line segments. \nLoop over the previous instruction 996 times',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const triangle = [
      [rng.range(400, 680), rng.range(140, 230)],
      [rng.range(900, W - MARGIN), rng.range(1050, 1190)],
      [rng.range(MARGIN, 180), rng.range(1000, 1190)],
    ];
    const supports = triangle.map((a, i) => ({
      a: lerp(a, triangle[(i + 1) % 3], 0.06),
      b: lerp(a, triangle[(i + 1) % 3], 0.94),
      drawn: true,
    }));
    // Corner edges close the working polygon but are never drawn.
    const boundary = supports.flatMap((edge, i) => [edge, {
      a: edge.b, b: supports[(i + 1) % 3].a, drawn: false,
    }]);
    const area = edges => Math.abs(edges.reduce((sum, e) =>
      sum + e.a[0] * e.b[1] - e.a[1] * e.b[0], 0)) / 2;
    const cell = edges => ({ edges, area: area(edges) });
    const cells = [cell(boundary)];
    p.stroke('#ffffff');
    p.strokeCap(p.SQUARE);
    p.strokeWeight(1.2);
    for (const e of supports) p.line(...e.a, ...e.b);
    p.strokeWeight(0.65);

    // One addition followed by 996 repeats: 997 added segments, 1,000 total.
    // A chord inside a convex cell touches only its two selected boundary
    // segments. Invisible corner edges are never eligible for attachment.
    for (let step = 0; step < 997; step++) {
      let largest = 0;
      for (let i = 1; i < cells.length; i++) {
        if (cells[i].area > cells[largest].area) largest = i;
      }
      const { edges } = cells.splice(largest, 1)[0];
      const eligible = edges.map((e, i) => ({ e, i })).filter(({ e }) => e.drawn);
      const first = rng.int(0, eligible.length - 1);
      const picked = [eligible.splice(first, 1)[0], rng.pick(eligible)]
        .sort((a, b) => a.i - b.i);
      const [i, j] = picked.map(({ i }) => i);
      const a = lerp(edges[i].a, edges[i].b, rng.range(0.25, 0.75));
      const b = lerp(edges[j].a, edges[j].b, rng.range(0.25, 0.75));
      p.line(...a, ...b);
      cells.push(cell([
        { a, b: edges[i].b, drawn: true },
        ...edges.slice(i + 1, j),
        { a: edges[j].a, b, drawn: true },
        { a: b, b: a, drawn: true },
      ]), cell([
        { a: b, b: edges[j].b, drawn: true },
        ...edges.slice(j + 1), ...edges.slice(0, i),
        { a: edges[i].a, b: a, drawn: true },
        { a, b, drawn: true },
      ]));
    }
  }
});
