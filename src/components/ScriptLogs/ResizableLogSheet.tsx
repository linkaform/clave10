"use client";

import * as React from "react";
import { Maximize2, Minimize2, PanelLeftOpen, X } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { PANEL_MAX_SHARE, PANEL_MIN_WIDTH, panelLayout, usePanelStackStore } from "@/store/usePanelStackStore";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Selector (data-attr) del boton de la tabla que cambia de log sin cerrar el panel. */
  keepOpenSelector: string;
  fondo?: boolean;
  children: React.ReactNode;
}

const DEFAULT_WIDTH = 768; // respaldo (SSR / sin ventana)

// Ancho inicial: 55% de la pantalla, entre 768 y 1100 px (en pantallas chicas no pasa de la ventana).
const initialWidth = () =>
  typeof window === "undefined"
    ? DEFAULT_WIDTH
    : Math.min(window.innerWidth, Math.min(1100, Math.max(DEFAULT_WIDTH, Math.round(window.innerWidth * 0.55))));

const useScreenWidth = () => {
  const [w, setW] = React.useState(() => (typeof window === "undefined" ? 0 : window.innerWidth));
  React.useEffect(() => {
    const onResize = () => setW(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return w;
};

// Panel lateral sin overlay: la tabla sigue clicable, un clic afuera lo cierra
// (salvo sobre el ojito de otra fila, que solo cambia el contenido).
// Solo, se pone sobre la tabla y su ancho se arrastra desde el borde izquierdo.
// Con otros paneles abiertos la pantalla se divide en columnas (usePanelStackStore):
// el ultimo en abrirse va a la derecha, los anteriores se recorren a la izquierda,
// siempre queda a la vista una parte de la lista y arrastrar el borde izquierdo reparte
// el espacio con el panel vecino. Los que no caben se colapsan en pestañas verticales.
export function ResizableLogSheet({ open, onOpenChange, title, keepOpenSelector, fondo = false, children }: Props) {
  const id = React.useId();
  const [width, setWidth] = React.useState(DEFAULT_WIDTH);
  // Ampliar es de este panel: se pone encima de los demas al 95% de la pantalla.
  const [maximized, setMaximized] = React.useState(false);
  const resizedByUser = React.useRef(false);
  const screen = useScreenWidth();

  const order = usePanelStackStore((s) => s.order);
  const recent = usePanelStackStore((s) => s.recent);
  const widths = usePanelStackStore((s) => s.widths);
  const reserve = usePanelStackStore((s) => s.reserve);
  const dragging = usePanelStackStore((s) => s.dragging);
  const { register, unregister, focus, setWidths, setReserve, setDragging } = usePanelStackStore.getState();

  React.useEffect(() => {
    if (!open) return;
    register(id);
    return () => unregister(id);
  }, [open, id, register, unregister]);

  // Cada vez que se abre toma el ancho inicial, salvo que el usuario ya lo haya arrastrado.
  React.useEffect(() => {
    if (open && !resizedByUser.current) setWidth(initialWidth());
  }, [open]);

  const layout = open ? panelLayout(order, recent, widths, screen, reserve) : null;
  const slot = layout?.[id] ?? null;
  const colapsado = !!slot?.collapsed && !maximized;

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setMaximized(false);
    setDragging(true);

    // Con columnas: el borde izquierdo es la frontera con el panel expandido de la izquierda
    // (las pestañas colapsadas de en medio no cambian de ancho).
    const visibles = layout ? order.filter((p) => layout[p] && !layout[p].collapsed) : [];
    const idx = visibles.indexOf(id);
    const vecino = idx > 0 ? visibles[idx - 1] : null;
    if (!layout) resizedByUser.current = true;
    const base = layout ? Object.fromEntries(visibles.map((p) => [p, layout[p].width])) : {};
    // Lo que hoy ocupan todos los paneles (expandidos + pestañas); el resto es la lista.
    const ocupado = layout ? Math.max(...Object.values(layout).map((sl) => sl.right + sl.width)) : 0;
    const maximo = Math.round(window.innerWidth * PANEL_MAX_SHARE);

    const onMove = (ev: PointerEvent) => {
      if (layout && vecino) {
        // El panel y su vecino se reparten el mismo espacio; los de la derecha no se mueven.
        const par = base[id] + base[vecino];
        const nuevo = Math.min(par - PANEL_MIN_WIDTH, Math.max(PANEL_MIN_WIDTH, window.innerWidth - layout[id].right - ev.clientX));
        setWidths({ ...base, [id]: nuevo, [vecino]: par - nuevo });
      } else if (layout) {
        // Primera columna: su borde es la frontera con la lista. Crece sobre la lista
        // (hasta PANEL_MAX_SHARE de la pantalla) o le devuelve espacio.
        const limite = base[id] + (maximo - ocupado);
        const nuevo = Math.min(limite, Math.max(PANEL_MIN_WIDTH, window.innerWidth - layout[id].right - ev.clientX));
        setWidths({ ...base, [id]: nuevo });
        setReserve(window.innerWidth - (ocupado + nuevo - base[id]));
      } else {
        setWidth(Math.min(maximo, Math.max(PANEL_MIN_WIDTH, window.innerWidth - ev.clientX)));
      }
    };
    const onUp = () => {
      setDragging(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Con otros paneles al lado no se oscurece nada: taparía al vecino.
  const conFondo = fondo && order.length <= 1;

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        side="right"
        className="p-0 flex flex-col sm:max-w-none"
        data-panel-lateral=""
        style={{
          // Ampliado: 95% de la pantalla encima de los demas. Si no, su columna o su ancho propio.
          width: maximized ? Math.round(screen * PANEL_MAX_SHARE) : slot?.width ?? width,
          maxWidth: "100vw",
          right: maximized ? 0 : slot?.right ?? 0,
          zIndex: maximized ? 60 : undefined,
          // Columna con su vecino a la izquierda: una linea separa los paneles.
          borderLeft: slot && !maximized ? "1px solid rgb(229 231 235)" : undefined,
          // Al abrir/cerrar otro panel este se desliza (no salta); durante un arrastre, sin animacion.
          transition: dragging ? "none" : "width 300ms ease-in-out, right 300ms ease-in-out",
        }}
        overlayClassName="hidden"
        // Va en el mismo portal, justo antes del panel: queda sobre el header y debajo del
        // panel y de los modales que se abran desde él. Un clic en el fondo cierra el panel
        // (no le llega a la lista); escondido (paneles lado a lado) deja pasar los clics.
        backdrop={
          fondo ? (
            <div
              aria-hidden
              onClick={() => onOpenChange(false)}
              className={`fixed inset-0 z-50 bg-black/30 transition-opacity duration-300 animate-in fade-in-0 ${
                conFondo ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            />
          ) : undefined
        }
        onInteractOutside={(e) => {
          const target = e.target as HTMLElement | null;
          // En pantallas tactiles Radix decide hasta el "click": si lo tocado ya se quito del DOM
          // (p. ej. una incidencia del rondin que se cambia por su detalle) no se sabe donde fue el
          // toque y closest() no encuentra el panel; no se cierra por eso.
          if (target && !target.isConnected) {
            e.preventDefault();
            return;
          }
          if (target?.closest(keepOpenSelector)) e.preventDefault();
          // Otro panel lateral abierto al lado (lista / rondin / incidencia...) no cierra este.
          if (target?.closest("[data-panel-lateral]")) e.preventDefault();
          // Un modal abierto encima (p. ej. editar la incidencia desde su panel) no cierra el panel
          // ni con su fondo ni con el foco que se lleva; los paneles hermanos llevan data-panel-lateral.
          if (document.querySelector('[role="dialog"][data-state="open"]:not([data-panel-lateral])')) e.preventDefault();
          // Un SweetAlert abierto (p. ej. "Preparando documento" al imprimir) toma el foco
          // y el clic fuera del panel; eso no debe cerrarlo.
          if (target?.closest(".swal2-container") || document.querySelector(".swal2-container")) e.preventDefault();
          // imprimirUrlEnIframe enfoca un iframe oculto para lanzar el diálogo de impresión.
          if (target?.tagName === "IFRAME") e.preventDefault();
        }}
      >
        <SheetTitle className="sr-only">{title}</SheetTitle>
        {colapsado && (
          // Pestaña vertical: toda la tira expande el panel (y se colapsa el usado hace mas tiempo).
          <div className="group absolute inset-0 z-20 flex flex-col items-center bg-slate-50 transition-colors hover:bg-white">
            {/* Acento azul al pasar el mouse, como la pestaña activa de los paneles. */}
            <span className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-blue-600 opacity-0 transition-opacity group-hover:opacity-100" />
            <button
              type="button"
              title={`Expandir: ${title}`}
              onClick={() => focus(id)}
              className="flex w-full flex-1 flex-col items-center gap-3 pt-4 text-slate-600 group-hover:text-blue-700">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white shadow-sm transition-colors group-hover:border-blue-200 group-hover:bg-blue-50">
                <PanelLeftOpen size={15} />
              </span>
              <span className="min-h-0 overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-semibold tracking-wide [writing-mode:vertical-rl]">
                {title}
              </span>
            </button>
            <button
              type="button"
              title="Cerrar"
              onClick={() => onOpenChange(false)}
              className="mb-3 mt-2 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600">
              <X size={15} />
            </button>
          </div>
        )}
        {!colapsado && <div
          onPointerDown={startResize}
          title="Arrastra para cambiar el tamaño"
          className="absolute left-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-blue-400/60 z-10"
        />}
        {!colapsado && <Button
          variant="ghost"
          size="icon"
          title={maximized ? "Restaurar tamaño" : "Ampliar"}
          className="absolute top-2.5 right-11 z-10 h-8 w-8"
          onClick={() => setMaximized((m) => !m)}
        >
          {maximized ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </Button>}
        {/* Colapsado se queda montado (no pierde su estado), solo oculto detras de la pestaña. */}
        <div className={colapsado ? "hidden" : "contents"}>{children}</div>
      </SheetContent>
    </Sheet>
  );
}
