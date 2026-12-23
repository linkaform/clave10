"use client";
// CF-02 · Panel de detalle de un servicio, perfil o equipo: Generales y Aplicación
// (Requerimientos —ligar y remover— y Contratos con su cumplimiento).
// Diseño: plataforma.dc.html, svDetOpen (~2050–2091), svTipOpen (~2092), svLkOpen (~2096)
// y svVals (~7676–7707). Back: get_recurso, get_aplicacion_recurso y save_recurso (CF-02-B).
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { CircleMinus, Eye, Link2, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BASE } from "@/lib/contratistas/contexto";
import {
  BarraCumplimiento, Boton, BotonIcono, Buscador, CLASE_CHIP, ChipFolio, ChipKpi, EstadoVacio, ModalConfirmar, Paginacion, Tabla, avisar,
  tipoVacio, useTabla,
} from "@/components/contratistas/ui";
import { Dato, Datos, PanelDetalle, TarjetaPanel } from "@/components/contratistas/panel";
import { FiltroChips, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { ChipAmbito, ChipTipoRequerimiento, ModalLigarRequerimientos, useResaltados } from "@/components/contratistas/ligar";
import { etiquetaAmbito } from "@/components/contratistas/ligar/piezas";
import { ChipLimitante } from "@/components/contratistas/requerimientos/piezas";
import { textoVigencia } from "@/components/contratistas/requerimientos/requerimientos";
import { getAplicacionRecurso, getRecurso, saveRecurso } from "@/services/contratistas";
import type { AplicacionRecurso, RecursoContrato, Requerimiento, TipoRecurso } from "@/types/contratistas";
import { ConIcono, iconoCategoria, iconoClase } from "./piezas";
import { CLAVE_RECURSOS, CONFIG_RECURSO, recursoCon, requerimientosPermitidos, type MapaReqs } from "./recursos";

export function DetalleRecurso({
  tipo, id, requerimientos, mapa, onCerrar, onEditar, onEliminar, onCambio,
}: {
  tipo: TipoRecurso;
  id: string | null;
  /** Catálogo activo de requerimientos (para ligar y para la vigencia completa). */
  requerimientos: Requerimiento[];
  mapa: MapaReqs;
  onCerrar: () => void;
  onEditar: (r: RecursoContrato) => void;
  onEliminar: (r: RecursoContrato) => void;
  /** Tras ligar o remover: refrescar la lista y lo que dependa del recurso. */
  onCambio: () => Promise<unknown>;
}) {
  const c = CONFIG_RECURSO[tipo];
  const q = useQuery({ queryKey: [...CLAVE_RECURSOS, "detalle", id], queryFn: () => getRecurso(id!), enabled: !!id });
  const r = q.data;
  const [tab, setTab] = useState("generales");
  useEffect(() => setTab("generales"), [id]);
  const CatIcono = iconoCategoria(r?.categoria);
  const ClaseIcono = iconoClase(r?.clase);

  return (
    <PanelDetalle
      abierto={!!id} onCerrar={onCerrar} enTabla etiqueta={`Detalle del ${c.sustantivo}`} sinPie
      titulo={r?.nombre ?? "Cargando…"} cargando={q.isLoading}
      chips={r && (
        <>
          {c.conTipo && r.clase && <span className={cn(CLASE_CHIP, "bg-c10-sunken text-c10-label")}><ClaseIcono className="size-3" aria-hidden />{r.clase}</span>}
          {c.conCategoria && r.categoria && <span className={cn(CLASE_CHIP, "bg-c10-sunken text-c10-label")}><CatIcono className="size-3" aria-hidden />{r.categoria}</span>}
          <span className={cn(CLASE_CHIP, "bg-c10-acc-l tabular-nums text-c10-acc")}>
            {r.requerimientos.length ? `${r.requerimientos.length} ${r.requerimientos.length === 1 ? "requerimiento" : "requerimientos"}` : "---"}
          </span>
        </>
      )}
      acciones={r && (
        <>
          <BotonIcono titulo="Editar" icono={<Pencil />} onClick={() => onEditar(r)} />
          <BotonIcono titulo="Eliminar" icono={<Trash2 />} peligro onClick={() => onEliminar(r)} />
        </>
      )}
      tabs={r ? [{ k: "generales", etiqueta: "Generales" }, { k: "aplicacion", etiqueta: "Aplicación" }] : []}
      tab={tab} onTab={setTab}
    >
      {r && tab === "generales" && (
        <TarjetaPanel titulo="Generales">
          <Datos>
            <Dato nombre={c.etiqueta}>{r.nombre}</Dato>
            {c.conTipo && <Dato nombre="Tipo">{r.clase ? <ConIcono Icono={ClaseIcono}>{r.clase}</ConIcono> : undefined}</Dato>}
            {c.conCategoria && <Dato nombre="Categoría">{r.categoria ? <ConIcono Icono={CatIcono}>{r.categoria}</ConIcono> : undefined}</Dato>}
            <Dato nombre={c.etiquetaDesc} completo>{r.descripcion || undefined}</Dato>
          </Datos>
        </TarjetaPanel>
      )}
      {r && tab === "aplicacion" && <Aplicacion r={r} requerimientos={requerimientos} mapa={mapa} onCambio={onCambio} />}
    </PanelDetalle>
  );
}

/* ---------- Aplicación ---------- */

type SubTab = "requerimientos" | "contratos";

function Aplicacion({ r, requerimientos, mapa, onCambio }: { r: RecursoContrato; requerimientos: Requerimiento[]; mapa: MapaReqs; onCambio: () => Promise<unknown> }) {
  const c = CONFIG_RECURSO[r.tipo];
  const q = useQuery({ queryKey: [...CLAVE_RECURSOS, "aplicacion", r.id], queryFn: () => getAplicacionRecurso(r.id) });
  const a = q.data;
  const [sub, setSub] = useState<SubTab>("requerimientos");
  const [ligar, setLigar] = useState(false);
  const [remover, setRemover] = useState<FilaReq | null>(null);
  const [removiendo, setRemoviendo] = useState(false);
  const { resaltados, resaltar } = useResaltados();
  const ligados = r.requerimientos.map((x) => x.id);

  const subs: { k: SubTab; etiqueta: string; n?: number }[] = [
    { k: "requerimientos", etiqueta: "Requerimientos", n: a?.requerimientos.length },
    { k: "contratos", etiqueta: "Contratos", n: a?.contratos.length },
  ];

  const guardarReqs = async (ids: string[]) => {
    await saveRecurso(recursoCon(r, { requerimientos: ids }), r.id);
    await Promise.all([onCambio(), q.refetch()]);
  };

  const confirmarRemover = async () => {
    if (!remover) return;
    setRemoviendo(true);
    try {
      await guardarReqs(ligados.filter((x) => x !== remover.id));
      avisar("Se removió el requerimiento");
      setRemover(null);
    } catch (e) {
      avisar(e instanceof Error && e.message ? e.message : "No se pudo remover el requerimiento", "error");
    } finally {
      setRemoviendo(false);
    }
  };

  const opciones = useMemo(
    () => requerimientosPermitidos(r.tipo, requerimientos).map((x) => ({ id: x.id, nombre: x.nombre, vigencia: textoVigencia(x), ambito: x.ambito, tipo: x.tipo })),
    [r.tipo, requerimientos],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Aplicación" className="flex flex-wrap gap-2">
          {subs.map((t) => {
            const on = t.k === sub;
            return (
              <button
                key={t.k} type="button" role="tab" aria-selected={on} onClick={() => setSub(t.k)}
                className={cn(
                  "inline-flex h-[30px] items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors duration-150",
                  on ? "bg-c10-acc font-semibold text-white" : "bg-c10-surface font-medium text-c10-label shadow-[0_0_0_1px_var(--c10-line)] hover:text-c10-acc",
                )}
              >
                {t.etiqueta}
                {t.n !== undefined && <span className={cn("text-[11px] tabular-nums", on ? "text-white/80" : "text-c10-meta")}>{t.n}</span>}
              </button>
            );
          })}
        </div>
        {sub === "requerimientos" && (
          <Boton tam="sm" icono={<Link2 />} onClick={() => setLigar(true)} disabled={!a}>Ligar Requerimientos</Boton>
        )}
      </div>

      {sub === "requerimientos" ? (
        <Requerimientos
          a={a} cargando={q.isLoading} error={q.error} conAmbito={(a?.requerimientos ?? []).some((x) => x.ambito !== c.ambito)} mapa={mapa} resaltados={resaltados}
          onRemover={setRemover} unico={ligados.length <= 1}
        />
      ) : (
        <Contratos a={a} cargando={q.isLoading} error={q.error} sustantivo={c.sustantivo} />
      )}

      <ModalLigarRequerimientos
        abierto={ligar} onCerrar={() => setLigar(false)}
        destino={`este ${c.sustantivo}`}
        requerimientos={opciones} ligados={ligados}
        agruparPor="tipo"
        mensajeTodoLigado={c.todoLigado}
        onLigar={async (ids) => {
          await guardarReqs([...ligados, ...ids]);
          resaltar(ids);
        }}
      />

      <ModalConfirmar
        abierto={!!remover} onCancelar={() => setRemover(null)} onConfirmar={confirmarRemover} cargando={removiendo}
        titulo="¿Remover requerimiento?" etiqueta="Remover" peligro icono={<CircleMinus />}
        elemento={remover?.nombre}
        descripcion={`Dejará de solicitarse en los contratos que usan este ${c.sustantivo}.`}
      />
    </div>
  );
}

/** Buscador, filtros y tabla paginada de una sub-pestaña. */
function Lista<T>({
  datos, columnas, getId, cargando, vacio, filtros, buscar, placeholder, onLimpiar, cuenta, nombreFila, acciones, resaltadas,
}: {
  datos: T[];
  columnas: ColumnDef<T, unknown>[];
  getId: (x: T) => string;
  cargando: boolean;
  vacio: ReactNode;
  filtros?: ReactNode;
  buscar: [string, (v: string) => void];
  placeholder: string;
  onLimpiar: () => void;
  cuenta: number;
  nombreFila: (x: T) => string;
  acciones?: (x: T) => ReactNode;
  resaltadas?: string[];
}) {
  const tabla = useTabla({ datos, columnas, getId });
  const [qq, setQq] = buscar;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ChipKpi n={datos.length} />
        <div className="flex items-center gap-2">
          {filtros && <FiltrosCabecera cuenta={cuenta} onLimpiar={onLimpiar} filtros={filtros} />}
          <Buscador value={qq} onChange={(e) => setQq(e.target.value)} placeholder={placeholder} className="w-[240px]" />
        </div>
      </div>
      <Tabla tabla={tabla} cargando={cargando} vacio={vacio} nombreFila={nombreFila} acciones={acciones} resaltadas={resaltadas} />
      <Paginacion tabla={tabla} />
    </div>
  );
}

/** Opciones de un filtro con su contador, solo las que existen en los datos. */
function opcionesDe<T>(base: T[], de: (x: T) => string) {
  const vals = [...new Set(base.map(de))];
  return vals.map((v) => ({ valor: v, cuenta: base.filter((x) => de(x) === v).length }));
}

/* ---------- Requerimientos ---------- */

type FilaReq = AplicacionRecurso["requerimientos"][number] & { vigenciaTxt: string };

function Requerimientos({
  a, cargando, error, conAmbito, mapa, resaltados, onRemover, unico,
}: {
  a?: AplicacionRecurso;
  cargando: boolean;
  error: unknown;
  conAmbito: boolean;
  mapa: MapaReqs;
  resaltados: string[];
  onRemover: (r: FilaReq) => void;
  /** El back pide al menos un requerimiento: el último no se puede remover. */
  unico: boolean;
}) {
  const [q, setQ] = useState("");
  const f = useFiltros({ ambito: [] as string[], tipo: [] as string[], limitante: [] as string[] }, { url: false });
  const base = useMemo<FilaReq[]>(
    () =>
      (a?.requerimientos ?? []).map((x) => {
        // La vigencia completa (recurrencia de exámenes e inspecciones) viene del catálogo.
        const completo = mapa.get(x.id) ?? (x as Requerimiento);
        return { ...x, vigenciaTxt: textoVigencia(completo) };
      }),
    [a, mapa],
  );
  const lim = (x: FilaReq) => (x.limitante ? "Sí" : "No");
  const datos = useMemo(
    () =>
      base.filter(
        (x) => coincide(q, x.nombre, x.descripcion) && enLista(f.valores.ambito, x.ambito) && enLista(f.valores.tipo, x.tipo) && enLista(f.valores.limitante, lim(x)),
      ),
    [base, q, f.valores],
  );
  const columnas = useMemo<ColumnDef<FilaReq, unknown>[]>(
    () => [
      {
        id: "nombre", header: "Requerimiento", accessorFn: (x) => x.nombre, meta: { principal: true },
        cell: ({ row: { original: x } }) => <span className="font-semibold leading-snug text-c10-title [text-wrap:pretty]">{x.nombre}</span>,
      },
      {
        id: "descripcion", header: "Descripción", enableSorting: false, meta: { minimo: 220 },
        cell: ({ row: { original: x } }) => (
          <span className={cn("line-clamp-2 text-[13px] leading-[1.45]", x.descripcion ? "text-c10-secondary" : "text-c10-faint")} title={x.descripcion}>
            {x.descripcion || "---"}
          </span>
        ),
      },
      { id: "vigencia", header: "Vigencia", enableSorting: false, meta: { minimo: 160 }, cell: ({ row }) => <span className="font-medium text-c10-title">{row.original.vigenciaTxt}</span> },
      { id: "ambito", header: "Ámbito", enableSorting: false, meta: { minimo: 120 }, cell: ({ row }) => <ChipAmbito ambito={row.original.ambito} /> },
      { id: "tipo", header: "Tipo", enableSorting: false, meta: { minimo: 128 }, cell: ({ row }) => <ChipTipoRequerimiento tipo={row.original.tipo} /> },
      { id: "limitante", header: "Limitante", enableSorting: false, meta: { minimo: 104 }, cell: ({ row }) => <ChipLimitante si={row.original.limitante} /> },
    ],
    [],
  );
  const controles = (
    <>
      {conAmbito && <FiltroChips titulo="Ámbito" valor={f.valores.ambito} onCambio={(v) => f.poner("ambito", v)} opciones={opcionesDe(base, (x) => x.ambito).map((o) => ({ ...o, etiqueta: etiquetaAmbito(o.valor) }))} />}
      <FiltroChips titulo="Tipo" valor={f.valores.tipo} onCambio={(v) => f.poner("tipo", v)} opciones={opcionesDe(base, (x) => x.tipo)} />
      <FiltroChips titulo="Limitante" valor={f.valores.limitante} onCambio={(v) => f.poner("limitante", v)} opciones={opcionesDe(base, lim)} />
    </>
  );
  return (
    <Lista
      datos={datos} columnas={columnas} getId={(x) => x.id} cargando={cargando} buscar={[q, setQ]} placeholder="Buscar requerimiento"
      nombreFila={(x) => x.nombre} cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} resaltadas={resaltados}
      vacio={<EstadoVacio tipo={tipoVacio({ error, filtrando: !!q.trim() || f.activos })} className="min-h-[200px]" />}
      acciones={(x) => (
        <BotonIcono
          titulo={unico ? "Debe tener al menos un requerimiento" : "Remover"} icono={<CircleMinus />} enTabla peligro
          disabled={unico} onClick={() => onRemover(x)}
        />
      )}
    />
  );
}

/* ---------- Contratos ---------- */

type FilaContrato = AplicacionRecurso["contratos"][number];

const banda = (p: number | null) => (p == null ? "Sin requerimientos" : p >= 90 ? "90% o más" : p > 50 ? "51% a 89%" : "50% o menos");

function Contratos({ a, cargando, error, sustantivo }: { a?: AplicacionRecurso; cargando: boolean; error: unknown; sustantivo: string }) {
  const [q, setQ] = useState("");
  const f = useFiltros({ contratista: [] as string[], cumplimiento: [] as string[] }, { url: false });
  const base = useMemo(() => a?.contratos ?? [], [a]);
  const datos = useMemo(
    () =>
      base.filter(
        (x) => coincide(q, x.folio, x.objeto, x.contratista) && enLista(f.valores.contratista, x.contratista) && enLista(f.valores.cumplimiento, banda(x.cumplimiento_pct)),
      ),
    [base, q, f.valores],
  );
  const nReqs = a?.requerimientos.length ?? 0;
  const columnas = useMemo<ColumnDef<FilaContrato, unknown>[]>(
    () => [
      { id: "folio", header: "Folio", accessorFn: (x) => x.folio, meta: { minimo: 104 }, cell: ({ row }) => <ChipFolio folio={row.original.folio} /> },
      {
        id: "objeto", header: "Contrato", accessorFn: (x) => x.objeto, meta: { principal: true },
        cell: ({ row: { original: x } }) => <span className="font-semibold leading-snug text-c10-title [text-wrap:pretty]">{x.objeto || "---"}</span>,
      },
      { id: "contratista", header: "Contratista", accessorFn: (x) => x.contratista, cell: ({ row }) => <span className="text-c10-title">{row.original.contratista || "---"}</span> },
      {
        id: "cumplimiento", header: "Cumplimiento", accessorFn: (x) => x.cumplimiento_pct ?? -1, meta: { minimo: 200 },
        cell: ({ row: { original: x } }) =>
          x.cumplimiento_pct == null ? (
            <span className="text-c10-faint">Sin requerimientos</span>
          ) : (
            <BarraCumplimiento
              pct={Math.round(x.cumplimiento_pct)}
              detalle={`${Math.round(x.cumplimiento_pct)}% de cumplimiento de los ${nReqs} ${nReqs === 1 ? "requerimiento" : "requerimientos"} del ${sustantivo}`}
            />
          ),
      },
    ],
    [nReqs, sustantivo],
  );
  const controles = (
    <>
      <FiltroChips titulo="Contratista" valor={f.valores.contratista} onCambio={(v) => f.poner("contratista", v)} opciones={opcionesDe(base, (x) => x.contratista)} />
      <FiltroChips titulo="Cumplimiento" valor={f.valores.cumplimiento} onCambio={(v) => f.poner("cumplimiento", v)} opciones={opcionesDe(base, (x) => banda(x.cumplimiento_pct))} />
    </>
  );
  return (
    <Lista
      datos={datos} columnas={columnas} getId={(x) => x.id} cargando={cargando} buscar={[q, setQ]} placeholder="Buscar contrato o contratista"
      nombreFila={(x) => x.folio} cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles}
      vacio={
        <EstadoVacio
          tipo={tipoVacio({ error, filtrando: !!q.trim() || f.activos })} className="min-h-[200px]"
          {...(!error && !base.length ? { titulo: "No se usa en ningún contrato", texto: `Aparece aquí cuando un contrato incluye este ${sustantivo}.` } : {})}
        />
      }
      acciones={(x) => (
        <Link href={`${BASE}/contratos/${x.id}`} title="Ver contrato" aria-label="Ver contrato"
          className="inline-flex size-8 items-center justify-center rounded-lg bg-c10-sunken text-c10-secondary transition-colors hover:bg-c10-acc-l hover:text-c10-acc [&_svg]:size-4">
          <Eye />
        </Link>
      )}
    />
  );
}
