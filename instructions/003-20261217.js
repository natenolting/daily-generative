// 003-20261217
INSTRUCTIONS.push({
  id: '003-20261217',
  title: 'No. 002 - 20261217',
  text: "Start by finding 500 evenly spaced points on the canvas.\n1. Pick one point and make a circle centered on that point; its radius is 1% of the canvas's average height and width.\nIf this circle overlaps any other circle, invert the fill where the two overlap.\nLoop back to 1 for the remaining 499 points, increasing the circle radius by 0.15% each time the loop runs.",
  font: 'EB Garamond',
  bg: '#000000',
  ink: '#ffffff',
  draw(p, rng) {
    const columns = 20, rows = 25;
    const width = W - 2 * MARGIN, height = H - 2 * MARGIN - 60;
    const points = Array.from({ length: columns * rows }, (_, i) => ({
      x: MARGIN + (i % columns + 0.5) * width / columns,
      y: MARGIN + (Math.floor(i / columns) + 0.5) * height / rows,
    }));
    for (let i = points.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [points[i], points[j]] = [points[j], points[i]];
    }
    const average = (W + H) / 2;
    p.push();
    // The growing circles extend beyond the drawing window. Clip them so the
    // margin and footer remain clear, without altering centers or radii.
    p.drawingContext.beginPath();
    p.drawingContext.rect(MARGIN, MARGIN, width, height);
    p.drawingContext.clip();
    p.noStroke();
    p.fill('#ffffff');
    // White difference inverts the existing fill: even coverage is black,
    // odd coverage is white, including regions shared by three or more disks.
    p.blendMode(p.DIFFERENCE);
    points.forEach((point, i) => {
      const radius = average * (0.01 + i * 0.0015);
      p.circle(point.x, point.y, radius * 2);
    });
    p.pop();
  },
});
