"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, FolderCheck, ListChecks, Table2 } from "lucide-react";
import { ProveedorCabecera } from "@/components/contratistas/CabeceraLista";
import { ContratoEmpleados } from "@/components/contratistas/contratos/ContratoEmpleados";
import { ContratoGenerales } from "@/components/contratistas/contratos/ContratoGenerales";
import { ContratoIncidencias } from "@/components/contratistas/contratos/ContratoIncidencias";
import { ContratoRequerimientos } from "@/components/contratistas/contratos/ContratoRequerimientos";
import { ContratosLista } from "@/components/contratistas/contratos/ContratosLista";
import { PUNTO_ESTATUS, tituloEstatus } from "@/components/contratistas/contratos/contratoGenerales";
import { ActivosEmpresa } from "@/components/contratistas/empresa/ActivosEmpresa";
import { CumplimientoDocumental } from "@/components/contratistas/empresa/CumplimientoDocumental";
import { DocumentosEmpresa } from "@/components/contratistas/empresa/DocumentosEmpresa";
import { GeneralesMiEmpresa } from "@/components/contratistas/empresa/GeneralesMiEmpresa";
import { SeccionesCumplimiento } from "@/components/contratistas/empresa/SeccionesCumplimiento";
import { UbicacionesEmpresa } from "@/components/contratistas/empresa/UbicacionesEmpresa";
import {
  CumplimientoEmpleados, EmpleadosContratistas, EmpleadosEmpresa, EmpleadosRelacion, SesionesEmpleados,
} from "@/components/contratistas/empleados";
import { AsignacionRequerimientos } from "@/components/contratistas/relaciones/AsignacionRequerimientos";
import { CumplimientoContratistas } from "@/components/contratistas/relaciones/CumplimientoContratistas";
import { RelacionDocumentos, RelacionGenerales } from "@/components/contratistas/relaciones/RelacionDetalle";
import { RelacionSubcontratistas } from "@/components/contratistas/relaciones/RelacionSubcontratistas";
import { RelacionesLista } from "@/components/contratistas/relaciones/RelacionesLista";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { BASE, CUMPLIMIENTO, CUMPLIMIENTO_EMPLEADOS, CUMPLIMIENTO_SESIONES, hrefPestana, nombreCorto } from "@/lib/contratistas/contexto";
import type { Tono } from "@/mappers/contratistas.mapper";

const TONO_PILL: Record<Tono, string> = {
  success: "bg-green-100 text-green-700",
  warning: "bg-amber-100 text-amber-700",
  danger: "bg-red-100 text-red-700",
  info: "bg-blue-100 text-blue-700",
  neutral: "bg-slate-100 text-slate-600",
};

function Pill({ texto, tono }: { texto: string; tono: Tono }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ${TONO_PILL[tono]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {texto}
    </span>
  );
}

/**
 * Marco de todas las pantallas de Contratistas (F0-03): migas, título del
 * registro abierto, barra de pestañas por modo y acento de color. El contenido
 * de cada pestaña lo pone su tarea; mientras no exista se muestra cuál es.
 */
export function ContratistasShell({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const ctx = useContratistasContexto();
  const { modo, etiquetas, pestanas, pestana, acento, contraparte, contrato, relacion } = ctx;

  const desdeContrato = modo === "contrato" ? ctx.desde : undefined;
  // Cumplimiento de Mi empresa (Empresa y Empleados) usa la misma cabecera de una fila que las
  // listas: KPI junto al título, buscador a la izquierda de las tabs y vista a la derecha.
  const cumplimientoPropio =
    modo === "propio" && [CUMPLIMIENTO, CUMPLIMIENTO_EMPLEADOS, CUMPLIMIENTO_SESIONES].includes(pestana.activa.key);
  const conHuecos = modo === "lista" || cumplimientoPropio;
  // Huecos de la cabecera de una sola fila (CabeceraLista).
  const [huecoAntes, setHuecoAntes] = useState<HTMLElement | null>(null);
  const [huecoKpi, setHuecoKpi] = useState<HTMLElement | null>(null);
  const [huecoAcciones, setHuecoAcciones] = useState<HTMLElement | null>(null);
  const [huecoVista, setHuecoVista] = useState<HTMLElement | null>(null);
  const huecos = useMemo(
    () => ({ antes: huecoAntes, kpi: huecoKpi, acciones: huecoAcciones, vista: huecoVista }),
    [huecoAntes, huecoKpi, huecoAcciones, huecoVista],
  );

  const migaBase =
    modo === "propio"
      ? { label: "Mi empresa", href: `${BASE}/mi-empresa` }
      : modo === "contrato"
        ? { label: "Contratos", href: ctx.desde }
        : { label: etiquetas.kPl, href: `${BASE}/${etiquetas.cli ? "clientes" : "contratistas"}` };

  return (
    <div
      data-c10-acc={acento}
      className="min-h-[calc(100vh-var(--c10-header-h,65px))] bg-c10-canvas font-[Arial,Helvetica,sans-serif]"
    >
      {/* UI spec §2: todo el ancho disponible, sin max-width; gutter de página 24px. */}
      <main className="flex w-full flex-col gap-6 px-4 pb-20 pt-6 min-[1080px]:px-6">
        <div className="sticky top-[var(--c10-header-h,65px)] z-20 -mx-4 flex flex-wrap items-end justify-between gap-x-5 gap-y-3 bg-c10-canvas px-4 py-2 min-[1080px]:mx-0 min-[1080px]:px-0">
          <div className="flex min-w-0 flex-col gap-1.5">
            <nav aria-label="Migas" className="flex min-w-0 items-center gap-1.5 text-[13px] text-c10-meta">
              <Link href={migaBase.href} className="hover:text-c10-acc">
                {migaBase.label}
              </Link>
              <ChevronRight className="h-3.5 w-3.5 text-c10-faint" aria-hidden />
              {/* En el detalle, la razón social completa entre la lista y la pestaña. */}
              {modo === "detalle" && contraparte && (
                <>
                  <span className="max-w-[360px] truncate">{contraparte.razon_social}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-c10-faint" aria-hidden />
                </>
              )}
              <span className="font-medium text-c10-label">{pestana.activa.miga ?? pestana.activa.label}</span>
            </nav>

            {modo === "detalle" && (
              <div className="flex min-w-0 items-center gap-2.5">
                <Link
                  href={migaBase.href}
                  title={`Regresar a ${etiquetas.kPl}`}
                  aria-label={`Regresar a ${etiquetas.kPl}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-c10-surface text-c10-secondary ring-1 ring-c10-line hover:text-c10-acc"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Link>
                <h1 className="truncate text-2xl font-semibold tracking-[-0.025em] text-c10-title">
                  {contraparte ? nombreCorto(contraparte.razon_social) : ctx.isLoading ? "Cargando…" : "—"}
                </h1>
                {relacion && (
                  <Pill texto={relacion.estatus} tono={relacion.estatus === "Activo" ? "success" : "neutral"} />
                )}
              </div>
            )}

            {modo === "contrato" && (
              <div className="flex min-w-0 items-center gap-2.5">
                <Link
                  href={ctx.desde}
                  title="Regresar"
                  aria-label="Regresar"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-c10-surface text-c10-secondary ring-1 ring-c10-line hover:text-c10-acc"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Link>
                <h1 className="truncate text-2xl font-semibold tracking-[-0.025em] text-c10-title" title={contrato?.objeto}>
                  {contrato ? contrato.objeto : ctx.isLoading ? "Cargando…" : "—"}
                </h1>
                {contrato && (
                  // ME-10: punto de estatus con tooltip ("Contrato pausado"), como empModeCto del diseño.
                  <span
                    role="img"
                    title={tituloEstatus(contrato.estatus)}
                    aria-label={tituloEstatus(contrato.estatus)}
                    className={`ml-1 size-2.5 shrink-0 rounded-full ${PUNTO_ESTATUS[contrato.estatus].punto} ${PUNTO_ESTATUS[contrato.estatus].anillo}`}
                  />
                )}
              </div>
            )}

            {modo === "propio" && (
              <div className="flex min-w-0 items-center gap-2.5">
                <h1 className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-c10-title min-[1080px]:text-[32px]">Mi empresa</h1>
                {cumplimientoPropio && <span ref={setHuecoKpi} className="flex items-center gap-1" />}
              </div>
            )}

            {/* Contratistas / Clientes: una sola fila (UI spec §2). El título es el de la pestaña y
                cada lista manda a los huecos su KPI, sus filtros, su buscador y su vista. */}
            {modo === "lista" && (
              <div className="flex min-w-0 items-center gap-2.5">
                <span ref={setHuecoAntes} className="contents" />
                <h1 className="truncate text-2xl font-semibold leading-tight tracking-[-0.025em] text-c10-title min-[1080px]:text-[32px]">
                  {pestana.activa.label}
                </h1>
                <span ref={setHuecoKpi} className="flex items-center gap-1" />
              </div>
            )}
          </div>

          <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
            {conHuecos && <div ref={setHuecoAcciones} className="flex flex-wrap items-center gap-2 empty:hidden" />}
            <div
              role="tablist"
              aria-label="Secciones"
              className="flex max-w-full overflow-x-auto rounded-lg bg-c10-surface ring-1 ring-c10-line"
            >
              {pestanas.map((p, i) => {
                const on = p.key === pestana.resaltada;
                return (
                  <Link
                    key={p.key}
                    role="tab"
                    aria-selected={on}
                    href={hrefPestana(pathname, p.key, desdeContrato)}
                    scroll={false}
                    className={`flex h-10 shrink-0 items-center whitespace-nowrap px-4 text-sm transition-colors ${
                      i ? "border-l border-c10-line" : ""
                    } ${on ? "bg-c10-acc font-semibold text-white" : "font-medium text-c10-secondary hover:bg-c10-sunken"}`}
                  >
                    {p.label}
                  </Link>
                );
              })}
            </div>
            {ctx.verCumplimiento && (
              // R-05: solo en el detalle de un contratista. En Mi empresa Cumplimiento es pestaña.
              <Link
                href={hrefPestana(pathname, "cumplimiento")}
                scroll={false}
                title="Ver cumplimiento"
                aria-label="Ver cumplimiento"
                aria-current={pestana.activa.key === "cumplimiento" ? "page" : undefined}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ring-1 ring-c10-line transition-colors [&_svg]:size-4 ${
                  pestana.activa.key === "cumplimiento"
                    ? "bg-c10-acc text-white"
                    : "bg-c10-surface text-c10-secondary hover:bg-c10-sunken hover:text-c10-acc"
                }`}
              >
                <FolderCheck aria-hidden />
              </Link>
            )}
            {conHuecos && <div ref={setHuecoVista} className="flex items-center empty:hidden" />}
            {modo === "lista" && !etiquetas.cli && <ModosContratistas />}
          </div>
        </div>

        {ctx.error ? (
          <div className="rounded-xl bg-red-50 p-6 text-sm text-red-700 ring-1 ring-red-200">
            No se pudo cargar: {ctx.error.message}
          </div>
        ) : (
          <ProveedorCabecera value={conHuecos ? huecos : null}>{children ?? <Pestana />}</ProveedorCabecera>
        )}
      </main>
    </div>
  );
}

/** Contenido de la pestaña activa: la de su tarea si ya existe. */
function Pestana() {
  const { modo, lado, pestana } = useContratistasContexto();
  const key = pestana.activa.key;
  // ME-01: Generales de Mi empresa (editable, contactos y panel de pendientes).
  if (modo === "propio" && key === "generales") return <GeneralesMiEmpresa />;
  if (modo === "propio" && key === "documentos") return <DocumentosEmpresa />;
  if (modo === "propio" && key === "empleados") return <EmpleadosEmpresa />;
  // Cumplimiento con sus pestañas laterales: Empresa (ME-07, el del contratista en R-05 sigue
  // pendiente), Empleados (MX-04, empleado × requerimiento de ámbito Persona) y Sesiones
  // (MX-04, empleado × sesión con su asistencia).
  if (modo === "propio" && (key === CUMPLIMIENTO || key === CUMPLIMIENTO_EMPLEADOS || key === CUMPLIMIENTO_SESIONES)) {
    return (
      <SeccionesCumplimiento activa={key}>
        {key === CUMPLIMIENTO ? <CumplimientoDocumental /> : key === CUMPLIMIENTO_EMPLEADOS ? <CumplimientoEmpleados /> : <SesionesEmpleados />}
      </SeccionesCumplimiento>
    );
  }
  // ME-08: activos de la empresa activa (los de un contratista en R-05 siguen pendientes).
  if (modo === "propio" && key === "activos") return <ActivosEmpresa />;
  // ME-02: las pantallas de Ubicaciones y Áreas de la cuenta, dentro de Mi empresa.
  if (modo === "propio" && key === "ubicaciones") return <UbicacionesEmpresa />;
  // R-04: misma lista en Contratistas y en Clientes.
  if (modo === "lista" && (key === "contratistas" || key === "clientes")) return <RelacionesLista />;
  if (modo === "lista" && key === "asignacion") return <AsignacionRequerimientos />;
  if (modo === "lista" && key === "cumplimiento") return <CumplimientoContratistas />;
  // R-06: empleados de todos mis contratistas (solo lectura, con columna Contratista).
  if (modo === "lista" && key === "empleados") return <EmpleadosContratistas />;
  // Mismo componente en Mi empresa, Contratistas / Clientes y el detalle de una relación.
  if (key === "contratos" && modo !== "contrato") return <ContratosLista />;
  // R-05: detalle de un cliente/contratista, en solo lectura.
  if (modo === "detalle") {
    if (key === "generales") return <RelacionGenerales />;
    if (key === "documentos") return <RelacionDocumentos />;
    if (key === "subcontratistas") return <RelacionSubcontratistas />;
    // R-06: la misma lista acotada a los empleados de este contratista.
    if (key === "empleados" && lado === "ctr") return <EmpleadosRelacion />;
  }
  if (modo === "contrato") {
    if (key === "generales") return <ContratoGenerales />;
    if (key === "empleados") return <ContratoEmpleados />;
    if (key === "documentos") return <ContratoDocumentos />;
    if (key === "requerimientos") return <ContratoRequerimientos />;
    if (key === "incidencias") return <ContratoIncidencias />;
  }
  return <PestanaPendiente />;
}

/** ME-11 · Documentos del contrato: la lista de ME-06 con los del contratista ligados al contrato. */
function ContratoDocumentos() {
  const { contrato, perspectiva } = useContratistasContexto();
  if (!contrato || !perspectiva) return null;
  return <DocumentosEmpresa contratoId={contrato.id} dueno={contrato.contratista} soloLectura={perspectiva.somosCliente} />;
}

/** Lo que se ve en una pestaña que todavía no se construye. */
function PestanaPendiente() {
  const { pestana, etiquetas, editable, soloLectura } = useContratistasContexto();
  return (
    <section className="flex flex-col items-center gap-2 rounded-xl bg-c10-surface px-6 py-16 text-center ring-1 ring-c10-line-card">
      <span className="rounded-full bg-c10-acc-l px-3 py-1 text-xs font-semibold text-c10-acc">
        {pestana.activa.tarea}
      </span>
      <h2 className="text-lg font-semibold text-c10-title">{pestana.activa.label}</h2>
      <p className="max-w-md text-sm text-c10-meta">
        Esta sección la construye la tarea {pestana.activa.tarea} del plan de contratistas.
        {soloLectura && ` En el detalle de un ${etiquetas.kSgL} se verá en solo lectura.`}
        {!soloLectura && !editable && " Aquí no se edita."}
      </p>
    </section>
  );
}

/**
 * Botones de modo de la lista de Contratistas (ccTb / ccTg / crq del diseño): tabla,
 * cumplimiento (MX-01) y asignación de requerimientos (MX-05). Fuera de Contratistas
 * y sus dos matrices se ven deshabilitados con "Disponible en Contratistas".
 */
function ModosContratistas() {
  const pathname = usePathname();
  const { pestana } = useContratistasContexto();
  const key = pestana.activa.key;
  const dis = !["contratistas", "cumplimiento", "asignacion"].includes(key);
  const modos = [
    { key: "contratistas", titulo: "Ver listado de contratistas", icono: <Table2 aria-hidden />, on: key === "contratistas" || key === "contratos", siempre: true },
    { key: "cumplimiento", titulo: "Ver cumplimiento de contratistas", icono: <FolderCheck aria-hidden />, on: key === "cumplimiento" },
    { key: "asignacion", titulo: "Asignación de requerimientos", icono: <ListChecks aria-hidden />, on: key === "asignacion" },
  ];
  return (
    <div className="flex shrink-0 overflow-hidden rounded-lg bg-c10-surface ring-1 ring-c10-line">
      {modos.map((m, i) => {
        const off = dis && !m.siempre;
        const clase = `flex h-10 w-10 items-center justify-center transition-colors [&_svg]:size-4 ${i ? "border-l border-c10-line" : ""} ${
          m.on ? "bg-c10-acc text-white" : "text-c10-secondary"
        } ${off ? "cursor-not-allowed opacity-40" : m.on ? "" : "hover:bg-c10-sunken hover:text-c10-acc"}`;
        const titulo = off ? "Disponible en Contratistas" : m.titulo;
        return off || m.on ? (
          <span key={m.key} role="button" aria-disabled={off} aria-pressed={m.on} title={titulo} aria-label={titulo} className={clase}>{m.icono}</span>
        ) : (
          <Link key={m.key} href={hrefPestana(pathname, m.key)} scroll={false} title={titulo} aria-label={titulo} className={clase}>{m.icono}</Link>
        );
      })}
    </div>
  );
}
