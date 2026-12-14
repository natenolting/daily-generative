// Loaded only in the export browser. No change to the standard p5 renderer.
window.renderVectorFrames = function (id, seed, n) {
  if (!['grid-walk', 'bands', 'nearest'].includes(id))
    throw new Error('Instruction has not been qualified for vector export: ' + id);
  if (typeof seed !== 'string' || !seed.trim() || !Number.isInteger(n) || n < 1 || n > 9)
    throw new Error('Invalid vector render parameters');
  const instruction = INSTRUCTIONS.find(i => i.id === id);
  const escape = value => String(value).replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'})[c]);
  const number = value => {
    if (!Number.isFinite(value)) throw new Error('Invalid SVG coordinate');
    return String(value);
  };
  function execute(index) {
    const elements = [], defs = [], stack = [];
    let state = { stroke: INK, fill: INK, weight: 1, cap: 'round', clip: null };
    let vertices = null, pendingRect = null;
    const attrs = () => ' stroke="' + escape(state.stroke) + '" fill="' + escape(state.fill) +
      '" stroke-width="' + number(state.weight) + '" stroke-linecap="' + state.cap +
      '" stroke-linejoin="miter"' + (state.clip ? ' clip-path="url(#' + state.clip + ')"' : '');
    const rect = (x, y, w, h) => '<rect x="' + number(x) + '" y="' + number(y) +
      '" width="' + number(w) + '" height="' + number(h) + '"';
    const circle = (x, y, r) => '<circle cx="' + number(x) + '" cy="' + number(y) +
      '" r="' + number(r) + '"';
    const push = () => stack.push({ ...state });
    const pop = () => {
      if (!stack.length) throw new Error('Unbalanced drawing state');
      state = stack.pop();
    };
    const context = {
      save: push, restore: pop,
      beginPath() { pendingRect = null; },
      rect(x,y,w,h) { pendingRect = rect(x,y,w,h) + '/>'; },
      clip() {
        if (!pendingRect || state.clip) throw new Error('Unsupported clipping operation');
        const name = 'clip-' + defs.length;
        defs.push('<clipPath id="' + name + '">' + pendingRect + '</clipPath>');
        state.clip = name;
      },
    };
    const p = new Proxy({
      ROUND: 'round', drawingContext: context,
      push, pop,
      stroke(value) { state.stroke = value; },
      fill(value) { state.fill = value; },
      noStroke() { state.stroke = 'none'; },
      noFill() { state.fill = 'none'; },
      strokeWeight(value) { state.weight = value; },
      strokeCap(value) { if (value !== 'round') throw new Error('Unsupported cap'); state.cap = value; },
      line(x1,y1,x2,y2) {
        elements.push('<line x1="' + number(x1) + '" y1="' + number(y1) +
          '" x2="' + number(x2) + '" y2="' + number(y2) + '"' + attrs() + '/>');
      },
      circle(x,y,d) { elements.push(circle(x,y,d/2) + attrs() + '/>'); },
      point(x,y) {
        if (state.stroke !== 'none') elements.push(circle(x,y,state.weight/2) +
          ' fill="' + escape(state.stroke) + '" stroke="none"/>');
      },
      beginShape() { vertices = []; },
      vertex(x,y) { if (!vertices) throw new Error('Missing beginShape'); vertices.push(number(x) + ',' + number(y)); },
      endShape() {
        if (!vertices) throw new Error('Missing beginShape');
        elements.push('<polyline points="' + vertices.join(' ') + '"' + attrs() + '/>');
        vertices = null;
      },
    }, { get(target, key) {
      if (!Object.hasOwn(target, key)) throw new Error('Unsupported vector drawing operation: ' + String(key));
      return target[key];
    }});
    if (instruction.ink !== undefined) { p.stroke(instruction.ink); p.fill(instruction.ink); }
    instruction.draw(p, makeRng(seed + ':' + id + ':' + index));
    if (stack.length || vertices) throw new Error('Unbalanced drawing operation');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H +
      '" viewBox="0 0 ' + W + ' ' + H + '"><title>' + escape(instruction.title) +
      ' — execution ' + index + '</title><defs>' + defs.join('') + '</defs>' +
      rect(0,0,W,H) + ' fill="' + escape(instruction.bg || BG) + '"/>' +
      elements.join('') + '</svg>\n';
  }
  return Array.from({length:n}, (_, i) => execute(i+1));
};
