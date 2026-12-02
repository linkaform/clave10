"use client";

import * as React from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Selector (data-attr) del boton de la tabla que cambia de log sin cerrar el panel. */
  keepOpenSelector: string;
  children: React.ReactNode;
  /** Ancho fijo (px) mientras haya otro panel a un lado (p. ej. la incidencia abierta desde el rondin); null = el normal. */
  forcedWidth?: number | null;
  /** Separacion (px) desde el borde derecho: deja libre el lugar de otro panel pegado a la derecha. */
  rightOffset?: number;
  /** Con forcedWidth, arrastrar el borde izquierdo llama aqui con el nuevo ancho (px) en vez de cambiar el propio. */
  onForcedResize?: (width: number) => void;
  /** Avisa cuando empieza/termina un arrastre (para apagar animaciones de otros paneles). */
  onDraggingChange?: (dragging: boolean) => void;
  /** Apaga la animacion de ancho/posicion (p. ej. mientras se arrastra otro panel). */
  suspendTransition?: boolean;
}

const MIN_WIDTH = 420;
const DEFAULT_WIDTH = 768; // respaldo (SSR / sin ventana)

// Ancho inicial: 55% de la pantalla, entre 768 y 1100 px (en pantallas chicas no pasa de la ventana).
const initialWidth = () =>
  typeof window === "undefined"
    ? DEFAULT_WIDTH
    : Math.min(window.innerWidth, Math.min(1100, Math.max(DEFAULT_WIDTH, Math.round(window.innerWidth * 0.55))));

// Panel lateral sin overlay: la tabla sigue clicable, un clic afuera lo cierra
// (salvo sobre el ojito de otra fila, que solo cambia el contenido). El ancho
// se arrastra desde el borde izquierdo o se alterna con el boton de ampliar.
export function ResizableLogSheet({ open, onOpenChange, title, keepOpenSelector, children, forcedWidth = null, rightOffset = 0, onForcedResize, onDraggingChange, suspendTransition = false }: Props) {
  const [width, setWidth] = React.useState(DEFAULT_WIDTH);
  const [maximized, setMaximized] = React.useState(false);
  const resizedByUser = React.useRef(false);
  const [dragging, setDragging] = React.useState(false);

  // Cada vez que se abre toma el ancho inicial, salvo que el usuario ya lo haya arrastrado.
  React.useEffect(() => {
    if (open && !resizedByUser.current) setWidth(initialWidth());
  }, [open]);

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setMaximized(false);
    setDragging(true);
    onDraggingChange?.(true);
    const split = forcedWidth != null && !!onForcedResize;
    if (!split) resizedByUser.current = true;
    const onMove = (ev: PointerEvent) => {
      if (split) {
        // Borde izquierdo de un panel que tiene otro a su derecha (rightOffset).
        onForcedResize!(Math.min(window.innerWidth - rightOffset - 120, Math.max(MIN_WIDTH, window.innerWidth - rightOffset - ev.clientX)));
      } else {
        setWidth(Math.min(window.innerWidth, Math.max(MIN_WIDTH, window.innerWidth - ev.clientX)));
      }
    };
    const onUp = () => {
      setDragging(false);
      onDraggingChange?.(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        side="right"
        className="p-0 flex flex-col sm:max-w-none"
        data-panel-lateral=""
        style={{
          width: maximized ? "100vw" : forcedWidth ?? width,
          maxWidth: "100vw",
          // Ampliado cubre a los paneles hermanos (lista / rondin / incidencia); al restaurar vuelve al reparto.
          right: maximized ? 0 : rightOffset,
          zIndex: maximized ? 60 : undefined,
          // Al abrir/cerrar la incidencia al lado el panel se desliza (no salta); durante un arrastre, sin animacion.
          transition: dragging || suspendTransition ? "none" : "width 300ms ease-in-out, right 300ms ease-in-out",
        }}
        overlayClassName="hidden"
        onInteractOutside={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest(keepOpenSelector)) e.preventDefault();
          // El panel de incidencia que se abre al lado no debe cerrar este.
          if (target?.closest("[data-incidencia-panel]")) e.preventDefault();
          // Otro panel lateral abierto al lado (p. ej. lista de rondines + detalle) tampoco cierra este.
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
        <div
          onPointerDown={startResize}
          title="Arrastra para cambiar el tamaño"
          className="absolute left-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-blue-400/60 z-10"
        />
        <Button
          variant="ghost"
          size="icon"
          title={maximized ? "Restaurar tamaño" : "Ampliar"}
          className="absolute top-2.5 right-11 z-10 h-8 w-8"
          onClick={() => setMaximized((m) => !m)}
        >
          {maximized ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </Button>
        {children}
      </SheetContent>
    </Sheet>
  );
}
