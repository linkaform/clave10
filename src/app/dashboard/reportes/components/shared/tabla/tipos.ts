// Especificación de tablas: datos puros; ReportTable solo los pinta
// chip: el texto va en una pastilla gris; mas: cuántos otros hay ("+2"); tip: todos, al pasar el mouse
// pill: el texto va en una pastilla con punto de color (estatus)
export type Cell = { t: string; v?: number | string; col?: string; fw?: number; pill?: { bg: string; dot: string }; chip?: { mas?: number; tip?: string } };
export type TableSpec = {
  id: string; title: string; short: string; cap?: string;
  cols: { t: string; r?: boolean }[];
  rows: Cell[][];
  rk?: string[][]; // estatus de cada fila, para los filtros rápidos
  ids?: string[]; // registro de cada fila, para abrir su detalle (onFila de ReportTable)
  grp?: boolean[]; // filas encabezado de grupo (las demás son su detalle)
};
