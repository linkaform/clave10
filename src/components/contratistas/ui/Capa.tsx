"use client";
// Capa flotante que nunca se recorta. Diseño: c10-pop.js de Inicio.dc.html: una lista o
// panel que vive dentro de algo con scroll o recorte (modal, panel de filtros, tarjeta)
// se pinta como capa fija sobre todo, 6px abajo de su control, y abre hacia arriba
// sola si abajo no cabe.
//
// Va sobre Radix Popover: dentro de un modal de Radix, Esc y el clic fuera cierran
// primero la capa y el foco no se escapa. Al cerrar por Esc o por elegir, el foco
// regresa al control; si se cerró por un clic o un Tab hacia otro lado, se queda ahí.
//
//   <Capa abierto={a} onCambio={setA} ancla={<button>…</button>}>
//     <div role="listbox">…</div>
//   </Capa>
import { useRef, type ReactElement, type ReactNode } from "react";
import * as P from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";
import { useAcentoPortal } from "./acento";

export function Capa({
  abierto, onCambio, ancla, children, ancho = "ancla", alinear = "start", lado = "bottom", className, enfocarAlAbrir = false, etiqueta, rol = "dialog",
}: {
  abierto: boolean;
  onCambio: (abierto: boolean) => void;
  /** El control que la abre. Se envuelve con un div que es el ancla (no recibe el clic: lo maneja el control). */
  ancla: ReactElement;
  children: ReactNode;
  /** "ancla" = mismo ancho que el control; un número = px fijos. */
  ancho?: "ancla" | number;
  alinear?: "start" | "center" | "end";
  /** Lado preferido. Si no cabe, Radix la voltea sola. */
  lado?: "top" | "bottom";
  className?: string;
  /** Mueve el foco a la capa al abrir. Los selectores con buscador lo dejan en su input. */
  enfocarAlAbrir?: boolean;
  etiqueta?: string;
  rol?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const fuera = useRef(false);
  const { ancla: marca, acento } = useAcentoPortal(abierto);
  return (
    <P.Root open={abierto} onOpenChange={onCambio}>
      <P.Anchor asChild>
        <div ref={caja} className="relative min-w-0">
          {marca}
          {ancla}
        </div>
      </P.Anchor>
      <P.Portal>
        <P.Content
          side={lado}
          align={alinear}
          sideOffset={6}
          collisionPadding={8}
          avoidCollisions
          role={rol}
          aria-label={etiqueta}
          data-c10-acc={acento}
          data-c10-capa=""
          onOpenAutoFocus={(e) => !enfocarAlAbrir && e.preventDefault()}
          // El Esc que cierra la capa es solo suyo: no llega a los demás que escuchan Esc
          // (filtros, panel de detalle), sin importar el orden en que se registraron. Los
          // registrados antes ya corrieron y ven la capa abierta: salen solos. Ojo: mientras
          // la capa esté abierta, ningún onKeyDown de React recibe Esc (onKeyDownCapture sí).
          onEscapeKeyDown={(e) => e.stopImmediatePropagation()}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (!fuera.current) caja.current?.querySelector<HTMLElement>("button:not([tabindex='-1']),input")?.focus({ preventScroll: true });
            fuera.current = false;
          }}
          // El clic en el propio control lo maneja él (abre/cierra); no cuenta como "fuera".
          onInteractOutside={(e) => {
            if (caja.current?.contains(e.target as Node)) e.preventDefault();
            else fuera.current = true;
          }}
          style={{
            width: ancho === "ancla" ? "var(--radix-popover-trigger-width)" : ancho,
            maxHeight: "var(--radix-popover-content-available-height)",
          }}
          className={cn("z-[2000] font-[Arial,Helvetica,sans-serif] outline-none c10-menu-in", className)}
        >
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}

/** Lo que comparten las listas de los selectores: radio 12, sombra de menú. */
export const CLASE_MENU =
  "flex flex-col gap-0.5 overflow-y-auto rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line),0_12px_28px_rgba(15,23,42,.12)] [scrollbar-width:thin]";
