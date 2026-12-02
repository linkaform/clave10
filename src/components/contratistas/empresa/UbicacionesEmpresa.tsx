"use client";
// ME-02 · Ubicaciones y Áreas de Mi empresa. No tiene diseño: reusa las pantallas de la
// cuenta (/dashboard/ubicaciones y /dashboard/areas) dentro de la pestaña, con un selector
// que cambia de vista sin salir de Contratistas. La empresa propia es la cuenta, así que
// son las mismas ubicaciones y áreas; en el detalle de un contratista no hay Ubicaciones.
// La vista va en ?vista=areas para que recargar o compartir la liga la conserve.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AreasExplorer } from "@/components/Areas/AreasExplorer";
import { UbicacionesExplorer } from "@/components/Ubicaciones/UbicacionesExplorer";

type Vista = "ubicaciones" | "areas";

export function UbicacionesEmpresa() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const vista: Vista = params.get("vista") === "areas" ? "areas" : "ubicaciones";

  const cambiar = (v: Vista) => {
    if (v === vista) return;
    const p = new URLSearchParams(params.toString());
    // El ?id= / ?status= / ?action= de una vista no aplica en la otra.
    ["id", "status", "action"].forEach((k) => p.delete(k));
    if (v === "areas") p.set("vista", "areas");
    else p.delete("vista");
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  };

  const alternar = (
    <div role="tablist" aria-label="Ubicaciones o áreas" className="flex h-10 overflow-hidden rounded-lg bg-c10-surface ring-1 ring-c10-line">
      {(["ubicaciones", "areas"] as const).map((v, i) => (
        <button
          key={v} type="button" role="tab" aria-selected={vista === v} onClick={() => cambiar(v)}
          className={`px-5 text-sm transition-colors ${i ? "border-l border-c10-line" : ""} ${
            vista === v ? "bg-c10-acc font-semibold text-white" : "font-medium text-c10-secondary hover:bg-c10-sunken"}`}
        >
          {v === "ubicaciones" ? "Ubicaciones" : "Áreas"}
        </button>
      ))}
    </div>
  );

  return vista === "areas" ? <AreasExplorer alternar={alternar} embebido /> : <UbicacionesExplorer alternar={alternar} embebido />;
}
