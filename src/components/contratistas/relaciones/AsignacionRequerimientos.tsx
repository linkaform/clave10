"use client";
// MX-05 · Asignación de requerimientos: contratista × requerimiento de empresa con casillas.
// Ficha: lkf-claude, contratistas_mx05_asignacion.md.
// Diseño: plataforma.dc.html, crqTab (~2809) y crqVals (~5787). Datos: MX-05-B
// (get/save_asignacion_requerimientos). Solo existe del lado contratista.
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, RotateCw } from "lucide-react";
import { Boton, BotonIcono, Buscador, EstadoVacio, Paginacion, avisar, tipoVacio, useTabla } from "@/components/contratistas/ui";
import { ConFiltros, FiltroChips, FiltrosCabecera, enLista, useFiltros } from "@/components/contratistas/filtros";
import { MatrizCasillas, type ColumnaCasillas, type FilaCasillas } from "@/components/contratistas/matriz";
import { textoAviso, textoVigencia } from "@/components/contratistas/requerimientos/requerimientos";
import { BASE, hrefPestana } from "@/lib/contratistas/contexto";
import { getAsignacionRequerimientos, saveAsignacionRequerimientos } from "@/services/contratistas";
import type { ColumnaAsignacion, FilaAsignacion, Requerimiento } from "@/types/contratistas";
import { urlSegura } from "@/components/contratistas/sesiones/sesiones";
import { ESTATUS_RELACION } from "./relacionesLista";

const AVISO_ENTRADA = "Marca los requerimientos de empresa que se solicitarán a cada contratista. Se administran en Configuración.";

export function AsignacionRequerimientos() {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();

  // El buscador va al back: también busca por correo de los contactos.
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const avisado = useRef(false);
  useEffect(() => {
    if (avisado.current) return;
    avisado.current = true;
    avisar(AVISO_ENTRADA, "info");
  }, []);

  const q0 = useQuery({
    queryKey: ["contratistas", "asignacion", { search }],
    queryFn: () => getAsignacionRequerimientos({ search: search || undefined, limit: 200 }),
    placeholderData: keepPreviousData,
  });

  const f = useFiltros({ estatus: [] as string[], requerimiento: [] as string[] });
  const v = f.valores;

  const reqs = useMemo(() => q0.data?.requerimientos ?? [], [q0.data]);
  const base = useMemo(() => q0.data?.items ?? [], [q0.data]);
  const activos = base.filter((r) => r.editable).length;
  const datos = useMemo(() => base.filter((r) => enLista(v.estatus, r.estatus)), [base, v.estatus]);
  const tabla = useTabla({ datos, columnas: [], getId: (r) => r.relacion_id, porPagina: 25 });

  const controles = (
    <>
      <FiltroChips
        titulo="Estatus" valor={v.estatus} onCambio={(x) => f.poner("estatus", x)}
        opciones={ESTATUS_RELACION.map((e) => ({ valor: e, cuenta: base.filter((r) => r.estatus === e).length }))}
      />
      <FiltroChips
        titulo="Requerimiento" valor={v.requerimiento} onCambio={(x) => f.poner("requerimiento", x)}
        opciones={reqs.map((r) => ({ valor: r.id, etiqueta: r.nombre, cuenta: r.solicitados }))}
      />
    </>
  );

  const columnas = useMemo<ColumnaCasillas[]>(
    () =>
      reqs
        .filter((r) => enLista(v.requerimiento, r.id))
        .map((r) => ({
          id: r.id,
          etiqueta: r.nombre,
          tooltip: <TooltipRequerimiento r={r} activos={activos} onVer={() => router.push(`${BASE}/configuracion?tab=requerimientos&rq=${r.id}`)} />,
        })),
    [reqs, v.requerimiento, activos, router],
  );

  const filas = tabla.getRowModel().rows.map((x) => filaDe(x.original));
  // Todo lo guardado (no solo la página): el borrador compara contra esto.
  const asignadas = useMemo(() => Object.fromEntries(base.map((r) => [r.relacion_id, r.asignados])), [base]);

  const guardar = async (cambios: Record<string, string[]>) => {
    await saveAsignacionRequerimientos(Object.entries(cambios).map(([relacion_id, requerimientos]) => ({ relacion_id, requerimientos })));
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["contratistas", "asignacion"] }),
      qc.invalidateQueries({ queryKey: ["contratistas", "relaciones"] }),
      qc.invalidateQueries({ queryKey: ["contratistas", "cumplimiento"] }),
    ]);
  };

  const vacio = (
    <div className="flex min-h-[240px] items-center justify-center border-t border-c10-line">
      <EstadoVacio
        tipo={tipoVacio({ error: q0.error, filtrando: !!q.trim() || f.activos })}
        accion={q0.error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q0.refetch()}>Reintentar</Boton> : undefined}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista
        titulo="Asignación de requerimientos" kpi={datos.length} cargando={q0.isLoading} onRecargar={() => q0.refetch()}
        antes={<BotonIcono titulo="Volver a Cumplimiento" icono={<ArrowLeft />} onClick={() => router.push(hrefPestana(pathname, "cumplimiento"), { scroll: false })} />}
      >
        <FiltrosCabecera angosto vista="tabla" cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar contratista" className="w-[260px]" />
      </CabeceraLista>

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista="tabla" tope="96px">
        {q0.isLoading ? (
          <div className="flex min-h-[240px] items-center justify-center rounded-xl bg-c10-surface text-sm text-c10-meta ring-1 ring-c10-line">Cargando…</div>
        ) : !reqs.length && !q0.error ? (
          <div className="rounded-xl bg-c10-surface ring-1 ring-c10-line">
            <EstadoVacio tipo="sin-registros" titulo="Sin requerimientos de empresa" texto="No hay requerimientos activos de ámbito Empresa. Se dan de alta en Configuración." />
          </div>
        ) : (
          <MatrizCasillas
            filas={q0.error ? [] : filas}
            columnas={columnas}
            asignadas={asignadas}
            onGuardar={guardar}
            etiquetaFila="Contratista"
            unidad={["contratista", "contratistas"]}
            mensajeGuardado="Se guardó la asignación de requerimientos"
            onFilaClick={(fila) => fila.editable !== false && router.push(`${BASE}/contratistas/${fila.id}`)}
            paginacion={() => <Paginacion tabla={tabla} />}
            vacio={vacio}
            stickyTop={0}
          />
        )}
      </ConFiltros>
    </div>
  );
}

const filaDe = (r: FilaAsignacion): FilaCasillas => ({
  id: r.relacion_id,
  nombre: r.contratista.razon_social,
  subtitulo: r.contratista.rfc,
  punto: r.estatus === "Activo" ? { color: "rgb(22 163 74)", titulo: "Activo" } /* verde de estatus, igual en ambos modos */ : { color: "var(--c10-faint, #94A3B8)", titulo: r.estatus },
  editable: r.editable,
  motivoBloqueo: "Contratista inactivo",
});

function TooltipRequerimiento({ r, activos, onVer }: { r: ColumnaAsignacion; activos: number; onVer: () => void }) {
  // La columna trae solo lo que pide el tooltip; los textos de CF-01 leen esos mismos campos.
  const req = r as unknown as Requerimiento;
  const campos: [string, string][] = [
    ["Tipo", r.tipo],
    ["Vigencia", textoVigencia(req)],
    ["Avisos de vencimiento", textoAviso(req) ?? "---"],
    ["Requiere acuse", r.requiere_acuse ? "Sí" : "No"],
    ["Limitante", r.limitante ? "Sí" : "No"],
    ["Solicitado a", `${r.solicitados} de ${activos} contratistas`],
  ];
  const url = urlSegura(r.plataforma_url) ?? "";
  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm font-semibold text-c10-title">{r.nombre}</span>
      <dl className="m-0 flex flex-col gap-2">
        {campos.map(([k, val]) => (
          <div key={k} className="flex items-start justify-between gap-3 text-xs">
            <dt className="text-c10-meta">{k}</dt>
            <dd className={`m-0 text-right font-medium ${val === "---" ? "text-c10-faint" : "text-c10-title"}`}>{val}</dd>
          </div>
        ))}
        <div className="flex items-start justify-between gap-3 text-xs">
          <dt className="text-c10-meta">Plataforma</dt>
          <dd className="m-0 min-w-0 text-right font-medium text-c10-title">
            {url ? (
              <a href={url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 text-c10-acc hover:underline">
                <span className="truncate">{url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span>
                <ExternalLink className="size-3 shrink-0" />
              </a>
            ) : (
              r.plataforma || <span className="text-c10-faint">---</span>
            )}
          </dd>
        </div>
      </dl>
      <Boton tam="sm" onClick={onVer}>Ver Requerimiento</Boton>
    </div>
  );
}
