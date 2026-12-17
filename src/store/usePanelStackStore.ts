import { create } from "zustand";

/**
 * Paneles laterales abiertos (ResizableLogSheet).
 * - order: orden en pantalla (el ultimo en abrirse va a la derecha).
 * - recent: orden de uso; los mas recientes se ven completos y los demas se colapsan
 *   en pestañas verticales cuando no caben.
 * Con dos o mas, los paneles se reparten la pantalla dejando siempre a la vista una
 * parte de la lista de atras (LIST_RESERVE).
 */
interface PanelStackState {
  order: string[];
  recent: string[];
  /** Anchos (px) que el usuario fijo arrastrando un borde; se descartan al abrir, cerrar o expandir un panel. */
  widths: Record<string, number>;
  /** Espacio (px) que el usuario dejo a la lista arrastrando el borde del primer panel; null = LIST_RESERVE. */
  reserve: number | null;
  /** Algun borde se esta arrastrando: todos los paneles apagan su animacion. */
  dragging: boolean;
  register: (id: string) => void;
  unregister: (id: string) => void;
  /** Expande un panel colapsado (pasa a ser el mas reciente). */
  focus: (id: string) => void;
  setWidths: (widths: Record<string, number>) => void;
  setReserve: (reserve: number | null) => void;
  setDragging: (dragging: boolean) => void;
}

const sin = (list: string[], id: string) => list.filter((p) => p !== id);

export const usePanelStackStore = create<PanelStackState>()((set) => ({
  order: [],
  recent: [],
  widths: {},
  reserve: null,
  dragging: false,
  register: (id) =>
    set((s) => (s.order.includes(id) ? s : { order: [...s.order, id], recent: [...sin(s.recent, id), id], widths: {}, reserve: null })),
  unregister: (id) =>
    set((s) => (s.order.includes(id) ? { order: sin(s.order, id), recent: sin(s.recent, id), widths: {}, reserve: null } : s)),
  focus: (id) => set((s) => (s.recent[s.recent.length - 1] === id ? s : { recent: [...sin(s.recent, id), id], widths: {} })),
  setWidths: (widths) => set((s) => ({ widths: { ...s.widths, ...widths } })),
  setReserve: (reserve) => set({ reserve }),
  setDragging: (dragging) => set({ dragging }),
}));

export const PANEL_MIN_WIDTH = 420;
/** Ancho de un panel colapsado (pestaña vertical). */
export const PANEL_TAB_WIDTH = 44;
/** Parte de la pantalla que siempre queda libre para ver la lista de atras (solo en pantallas anchas). */
const LIST_RESERVE = 0.25;
/** Arrastrando o con "Ampliar", los paneles llegan hasta este tanto de la pantalla (la lista no desaparece). */
export const PANEL_MAX_SHARE = 0.95;

export interface PanelSlot {
  width: number;
  /** Distancia desde el borde derecho de la pantalla. */
  right: number;
  /** No cabe completo: se muestra como pestaña vertical; al darle clic se expande. */
  collapsed: boolean;
}

export const listReserve = (screen: number) => (screen >= 1024 ? Math.round(screen * LIST_RESERVE) : 0);

/**
 * Reparto de la pantalla entre los paneles abiertos. null = hay uno solo y usa su propio
 * ancho (panel sobre la tabla). Con varios ocupan la pantalla menos la reserva de la lista,
 * el enfocado mas grande salvo lo que el usuario haya arrastrado. Si no caben todos con el ancho
 * minimo, los usados hace mas tiempo se colapsan en pestañas, sin moverse de su lugar.
 */
export function panelLayout(
  order: string[],
  recent: string[],
  widths: Record<string, number>,
  screen: number,
  reserve: number | null = null,
): Record<string, PanelSlot> | null {
  if (order.length < 2 || screen <= 0) return null;
  const avail = screen - (reserve ?? listReserve(screen));
  const n = order.length;
  let k = n;
  while (k > 1 && k * PANEL_MIN_WIDTH + (n - k) * PANEL_TAB_WIDTH > avail) k--;
  const porUso = [...recent.filter((p) => order.includes(p)), ...order.filter((p) => !recent.includes(p))];
  const expandidos = new Set(porUso.slice(-k));

  const espacio = Math.max(PANEL_MIN_WIDTH, avail - (n - k) * PANEL_TAB_WIDTH);
  const visibles = order.filter((p) => expandidos.has(p));
  const ancho: Record<string, number> = {};
  if (visibles.some((id) => widths[id] == null)) {
    // Drill down: el panel enfocado (el ultimo abierto o expandido) es el mas grande,
    // el doble que cada uno de los demas, que no bajan del ancho minimo.
    const enfocado = porUso[porUso.length - 1];
    const otros = visibles.length - 1;
    const grande = Math.max(
      Math.round(espacio / visibles.length),
      Math.min(Math.round((espacio * 2) / (otros + 2)), espacio - otros * PANEL_MIN_WIDTH),
    );
    const resto = otros ? Math.round((espacio - grande) / otros) : 0;
    visibles.forEach((id) => (ancho[id] = id === enfocado ? grande : resto));
  } else {
    // Anchos que el usuario arrastro, ajustados al espacio disponible.
    const raw = visibles.map((id) => widths[id]);
    const total = raw.reduce((a, b) => a + b, 0) || 1;
    visibles.forEach((id, i) => (ancho[id] = Math.round((raw[i] * espacio) / total)));
  }

  const slots: Record<string, PanelSlot> = {};
  let right = 0;
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    const collapsed = !expandidos.has(id);
    const width = collapsed ? PANEL_TAB_WIDTH : ancho[id];
    slots[id] = { width, right, collapsed };
    right += width;
  }
  return slots;
}
