"use client";
// CF-02 · Piezas de la lista y el detalle de servicios, perfiles y equipos: chips de
// requerimientos por ámbito con su tooltip, e íconos de categoría y de tipo de equipo.
// Diseño: plataforma.dc.html, chips() en svVals (~7655), SV_CI / EQ_CI / EQ_TI (~4820–4822).
import { type ReactNode } from "react";
import {
  Ambulance, ArrowUpFromLine, BrickWall, Briefcase, Bug, Car, Construction, Drill, Droplets, Flame, Forklift, Gauge, Hammer, HardHat,
  Link2, Milestone, Monitor, Package, PlugZap, Ruler, Shapes, ShieldCheck, SprayCan, Tractor, Trees, Truck, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CLASE_CHIP } from "@/components/contratistas/ui";
import { useGlobo } from "@/components/contratistas/ui/Globo";
import { TONO } from "@/components/contratistas/ui/tonos";
import { ChipAmbito } from "@/components/contratistas/ligar";
import { etiquetaAmbito, iconoAmbito } from "@/components/contratistas/ligar/piezas";
import type { Ambito } from "@/types/contratistas";
import { AMBITOS } from "./recursos";

const ICONO_CATEGORIA: Record<string, LucideIcon> = {
  Mantenimiento: Wrench, "Construcción": BrickWall, "Limpieza y sanitización": SprayCan, "Instalaciones técnicas": PlugZap,
  "Logística y transporte": Forklift, Seguridad: ShieldCheck, "Tecnología y TI": Monitor, "Jardinería y paisajismo": Trees,
  "Fumigación y control de plagas": Bug,
  "Herramientas manuales": Hammer, "Herramientas eléctricas portátiles": Drill, "Herramientas neumáticas e hidráulicas": Gauge,
  "Equipos de soldadura y corte": Flame, "Equipos de generación y energía": Zap, "Equipos de izaje menor y accesorios": Link2,
  "Equipos para trabajo en altura": ArrowUpFromLine, "Equipos de medición y prueba": Ruler, "Equipos de limpieza y bombeo": Droplets,
  "Equipo menor de construcción": HardHat, "Vehículos ligeros": Car, "Vehículos de carga (transporte)": Truck,
  "Maquinaria de movimiento de tierras": Tractor, "Equipos de izaje": Construction, "Equipos para trabajos en altura": ArrowUpFromLine,
  "Equipos de manejo de materiales": Forklift, "Maquinaria de compactación y pavimentación": Milestone,
  "Vehículos especiales o de servicio": Ambulance, "Equipo menor o portátil": Package, Otros: Shapes,
};

export const iconoCategoria = (c?: string | null) => (c && ICONO_CATEGORIA[c]) || Briefcase;
export const iconoClase = (c?: string | null) => (c === "Vehículo" ? Truck : Wrench);

/** Texto con ícono gris (columna Categoría / Tipo y datos del detalle). */
export function ConIcono({ Icono, children }: { Icono: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-sm text-c10-title">
      <Icono className="size-4 shrink-0 text-c10-meta" aria-hidden />
      <span className="min-w-0 [text-wrap:pretty]">{children}</span>
    </span>
  );
}

const TONO_AMBITO: Record<Ambito, string> = {
  // Los mismos tonos que ChipAmbito (F0-15).
  Empresa: TONO.success.chip,
  Persona: TONO.info.chip,
  Equipo: "bg-violet-100 text-violet-700",
};

/**
 * Columna Requerimientos: un chip por ámbito con su contador; el tooltip lista los nombres.
 * Sin requerimientos: "---".
 */
export function ChipsRequerimientos({ reqs }: { reqs: { nombre: string; ambito?: Ambito }[] }) {
  const grupos = AMBITOS.map((a) => ({ ambito: a, nombres: reqs.filter((r) => r.ambito === a).map((r) => r.nombre) })).filter((g) => g.nombres.length);
  const sinAmbito = reqs.filter((r) => !r.ambito).map((r) => r.nombre);
  if (!reqs.length) return <span className="text-c10-faint">---</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {grupos.map((g) => (
        <ChipConLista key={g.ambito} titulo={`Requerimientos de ${etiquetaAmbito(g.ambito).toLowerCase()}`} lista={g.nombres} ambito={g.ambito} />
      ))}
      {!!sinAmbito.length && <ChipConLista titulo="Requerimientos" lista={sinAmbito} />}
    </span>
  );
}

function ChipConLista({ titulo, lista, ambito }: { titulo: string; lista: string[]; ambito?: Ambito }) {
  const { props, globo } = useGlobo(
    <>
      <span className="flex items-center gap-2">
        {ambito && <ChipAmbito ambito={ambito} />}
        <span className="text-xs tabular-nums text-c10-meta">{lista.length} {lista.length === 1 ? "requerimiento" : "requerimientos"}</span>
      </span>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {lista.map((x) => (
          <li key={x} className="text-[13px] leading-[1.35] text-c10-title [text-wrap:pretty]">{x}</li>
        ))}
      </ul>
    </>,
  );
  return (
    <>
      <span
        {...props}
        aria-label={`${titulo}: ${lista.join(", ")}`}
        className={cn(
          CLASE_CHIP, "cursor-default gap-1.5 outline-none focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--c10-acc)_20%,transparent)]",
          ambito ? TONO_AMBITO[ambito] : "bg-c10-sunken text-c10-label",
        )}
      >
        {ambito && <IconoAmbito ambito={ambito} />}
        {ambito ? etiquetaAmbito(ambito) : "Sin ámbito"}
        <span className="tabular-nums opacity-80">{lista.length}</span>
      </span>
      {globo}
    </>
  );
}

function IconoAmbito({ ambito }: { ambito: Ambito }) {
  const Icono = iconoAmbito(ambito);
  return <Icono className="size-3" aria-hidden />;
}
