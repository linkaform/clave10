"use client";
// Pestañas laterales de Cumplimiento en Mi empresa (diseño de Claude Design): Empresa (ME-07),
// Empleados y Sesiones (MX-04) y Activos, que se ve deshabilitada porque aún no tiene ficha.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CUMPLIMIENTO, CUMPLIMIENTO_EMPLEADOS, CUMPLIMIENTO_SESIONES, hrefPestana } from "@/lib/contratistas/contexto";

const SECCIONES: { key: string | null; etiqueta: string; pendiente?: string }[] = [
  { key: CUMPLIMIENTO, etiqueta: "Empresa" },
  { key: CUMPLIMIENTO_EMPLEADOS, etiqueta: "Empleados" },
  { key: CUMPLIMIENTO_SESIONES, etiqueta: "Sesiones" },
  { key: null, etiqueta: "Activos", pendiente: "Próximamente" },
];

export function SeccionesCumplimiento({ activa, children }: { activa: string; children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex items-start">
      <div className="min-w-0 flex-1">{children}</div>
      <div
        role="tablist"
        aria-label="Tipo de cumplimiento"
        aria-orientation="vertical"
        className="sticky top-[calc(var(--c10-header-h,65px)+96px)] z-[6] flex w-10 shrink-0 flex-col gap-1"
      >
        {SECCIONES.map(({ key, etiqueta, pendiente }) => {
          const on = key === activa;
          const clase = `flex w-10 items-center justify-center rounded-r-xl py-4 text-sm ring-1 ring-c10-line transition-colors [writing-mode:vertical-rl] ${
            on ? "bg-c10-acc font-semibold text-white" : "bg-c10-surface font-medium text-c10-secondary"
          } ${!key ? "cursor-not-allowed opacity-40" : on ? "" : "hover:bg-c10-sunken hover:text-c10-acc"}`;
          if (!key || on) {
            return (
              <span key={etiqueta} role="tab" aria-selected={on} aria-disabled={!key} title={pendiente} className={clase}>
                {etiqueta}
              </span>
            );
          }
          return (
            <Link key={etiqueta} role="tab" aria-selected={false} href={hrefPestana(pathname, key)} scroll={false} className={clase}>
              {etiqueta}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
