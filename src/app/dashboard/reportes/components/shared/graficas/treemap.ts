// Reparte un rectángulo W × H entre los valores (de mayor a menor), con piezas lo más cuadradas
// posible ("squarified treemap"). Regresa un rectángulo por valor, en el mismo orden.
export type Rect = { x: number; y: number; w: number; h: number };

export const repartir = (vals: number[], W: number, H: number): Rect[] => {
  const tot = vals.reduce((a, v) => a + v, 0) || 1;
  let rest = vals.map((v, i) => ({ i, a: (v * W * H) / tot }));
  const out: Rect[] = [];
  let x = 0, y = 0, w = W, h = H;
  type Pieza = (typeof rest)[number];
  const area = (l: Pieza[]) => l.reduce((a, o) => a + o.a, 0);
  // Peor proporción de la fila si se acomoda contra el lado corto
  const peor = (fila: Pieza[], lado: number) => {
    const s = area(fila), as = fila.map(o => o.a);
    return Math.max((lado * lado * Math.max(...as)) / (s * s), (s * s) / (lado * lado * Math.min(...as)));
  };
  while (rest.length) {
    const lado = Math.min(w, h);
    let k = 1;
    while (k < rest.length && peor(rest.slice(0, k + 1), lado) <= peor(rest.slice(0, k), lado)) k++;
    const fila = rest.slice(0, k), s = area(fila);
    rest = rest.slice(k);
    if (w >= h) {
      const cw = s / h;
      let cy = y;
      fila.forEach(o => { out[o.i] = { x, y: cy, w: cw, h: o.a / cw }; cy += o.a / cw; });
      x += cw; w -= cw;
    } else {
      const ch = s / w;
      let cx = x;
      fila.forEach(o => { out[o.i] = { x: cx, y, w: o.a / ch, h: ch }; cx += o.a / ch; });
      y += ch; h -= ch;
    }
  }
  return out;
};
