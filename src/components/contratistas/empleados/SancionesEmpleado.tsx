"use client";
// ME-05 · Pestaña Sanciones del empleado: tabla con filtro de estatus y buscador, Levantar
// Sanción, detalle, editar, imprimir acta y eliminar. Ficha: lkf-claude,
// contratistas_me05_empleado_contratos.md. Diseño: plataforma.dc.html, edTSan (~4101–4124),
// svOpen (~4125–4148) y sanRows (~8225–8240).
//
// Editan, eliminan e imprimen solo quien registró la sanción (`editable` del back); la
// empresa sancionada la ve y puede comentarla. El acta es el PDF provisional del back.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, Loader2, Paperclip, Pencil, Plus, Printer, RotateCw, ShieldCheck, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Boton, BotonIcono, Buscador, CLASE_CHIP, ChipEstado, ChipFolio, ChipKpi, EstadoVacio, Modal, ModalConfirmar, Paginacion, Tabla, avisar, tipoVacio, useTabla,
} from "@/components/contratistas/ui";
import { FiltroChips, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { deleteSancion, imprimirActa, listSanciones } from "@/services/contratistas";
import type { EmpleadoContratista, Sancion } from "@/types/contratistas";
import { EvidenciasSancion } from "./EvidenciasSancion";
import { ModalSancion } from "./ModalSancion";
import {
  ESTATUS_SANCION, TONO_SANCION, detalleSancion, fechaComentario, fechaSancion, folioSancion, textoDias, tipoSancion, tituloSancion,
} from "./sancionesEmpleado";

const COLUMNAS: ColumnDef<Sancion, unknown>[] = [
  {
    id: "folio", header: "Folio", accessorFn: (s) => s.folio, meta: { principal: true },
    cell: ({ row: { original: s } }) => <ChipFolio folio={folioSancion(s)} />,
  },
  {
    id: "motivo", header: "Motivo", enableSorting: false, meta: { minimo: 220 },
    cell: ({ row: { original: s } }) => {
      const det = detalleSancion(s);
      return (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-c10-title">{tituloSancion(s)}</span>
          {det && <span className="line-clamp-3 text-xs leading-[1.45] text-c10-meta" title={det}>{det}</span>}
        </span>
      );
    },
  },
  {
    id: "fecha", header: "Fecha", accessorFn: (s) => s.fecha ?? "", meta: { minimo: 100 },
    cell: ({ row: { original: s } }) => <span className="whitespace-nowrap tabular-nums">{fechaSancion(s)}</span>,
  },
  {
    id: "dias", header: "Días sin acceso", enableSorting: false, meta: { minimo: 130 },
    cell: ({ row: { original: s } }) => (
      <span className={cn("whitespace-nowrap tabular-nums", s.dias_sin_acceso ? "font-medium text-amber-700" : "text-c10-faint")}>
        {textoDias(s.dias_sin_acceso)}
      </span>
    ),
  },
  {
    id: "evidencias", header: "Evidencias", enableSorting: false, meta: { minimo: 110 },
    cell: ({ row: { original: s } }) => (
      <span
        title={`${s.evidencias} ${s.evidencias === 1 ? "evidencia" : "evidencias"}`}
        className={cn(CLASE_CHIP, "gap-1 tabular-nums", s.evidencias ? "bg-c10-acc-l text-c10-acc-h" : "bg-c10-sunken text-c10-faint")}
      >
        <Paperclip className="size-3" aria-hidden />
        {s.evidencias}
      </span>
    ),
  },
  {
    id: "registro", header: "Registró", enableSorting: false, meta: { minimo: 160 },
    cell: ({ row: { original: s } }) => <span className="block truncate" title={s.registro}>{s.registro || "---"}</span>,
  },
  {
    id: "estatus", header: "Estatus", enableSorting: false,
    cell: ({ row: { original: s } }) => <ChipEstado texto={s.estatus} tono={TONO_SANCION[s.estatus]} />,
  },
];
const mensaje = (err: unknown, otro: string) => (err instanceof Error && err.message ? err.message : otro);
const SOLO_QUIEN_REGISTRA = "Solo quien registró la sanción puede hacerlo";

export function SancionesEmpleado({ e }: { e: EmpleadoContratista }) {
  const qc = useQueryClient();
  const clave = ["contratistas", "empleados", "sanciones", e.id];
  const q = useQuery({ queryKey: clave, queryFn: () => listSanciones({ empleado_id: e.id, sujeto_tipo: "Empleado", limit: 200 }) });
  const [busca, setBusca] = useState("");
  const f = useFiltros({ estatus: [] as string[] }, { url: false });
  const v = f.valores;

  const [ver, setVer] = useState<Sancion | null>(null);
  const [form, setForm] = useState<{ s: Sancion | null } | null>(null);
  const [eliminar, setEliminar] = useState<Sancion | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [imprimiendo, setImprimiendo] = useState<string | null>(null);

  const base = useMemo(() => q.data?.items ?? [], [q.data]);
  const datos = useMemo(
    () =>
      base.filter(
        (s) => enLista(v.estatus, s.estatus) && coincide(busca, s.folio, s.motivo, s.motivo_otro, detalleSancion(s), s.registro),
      ),
    [base, v, busca],
  );
  const tabla = useTabla({ datos, columnas: COLUMNAS, getId: (s) => s.id, porPagina: 25 });

  const refrescar = () =>
    Promise.all([qc.invalidateQueries({ queryKey: clave }), qc.invalidateQueries({ queryKey: ["contratistas", "sanciones"] })]);

  const imprimir = async (s: Sancion) => {
    setImprimiendo(s.id);
    avisar("Generando acta administrativa");
    try {
      const r = await imprimirActa(s.id);
      window.open(r.acta.file_url, "_blank", "noopener");
      if (ver?.id === s.id) setVer(r.sancion);
      await refrescar();
    } catch (err) {
      avisar(mensaje(err, "No se pudo generar el acta"), "error");
    } finally {
      setImprimiendo(null);
    }
  };

  const confirmarEliminar = async () => {
    if (!eliminar) return;
    setEliminando(true);
    try {
      await deleteSancion(eliminar.id);
      await refrescar();
      avisar("Se eliminó la sanción");
      if (ver?.id === eliminar.id) setVer(null);
      setEliminar(null);
    } catch (err) {
      avisar(mensaje(err, "No se pudo eliminar la sanción"), "error");
    } finally {
      setEliminando(false);
    }
  };

  const editarDesde = (s: Sancion) => {
    setVer(null);
    setForm({ s });
  };

  const filtrando = !!busca.trim() || f.activos;
  const controles = (
    <FiltroChips
      titulo="Estatus"
      opciones={ESTATUS_SANCION.map((s) => ({ valor: s, cuenta: base.filter((x) => x.estatus === s).length }))}
      valor={v.estatus}
      onCambio={(x) => f.poner("estatus", x)}
    />
  );

  return (
    <>
      {/* Cabecera (diseño: título y KPI; a la derecha filtros, buscador y Levantar Sanción). */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3">
        <div className="flex items-center gap-2.5">
          <h3 className="m-0 text-base font-semibold text-c10-title">Sanciones</h3>
          <ChipKpi n={base.length} />
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <FiltrosCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
          <Buscador value={busca} onChange={(ev) => setBusca(ev.target.value)} placeholder="Buscar sanción o motivo" className="w-[260px] max-w-full" />
          <Boton icono={<Plus />} onClick={() => setForm({ s: null })}>Levantar Sanción</Boton>
        </div>
      </div>

      <div className="flex flex-col">
        <Tabla
          tabla={tabla}
          fijarPrincipal
          anchoPrincipal={120}
          cargando={q.isLoading}
          nombreFila={(s) => `#${folioSancion(s)}`}
          vacio={
            q.error ? (
              <EstadoVacio
                tipo={tipoVacio({ error: q.error })}
                accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q.refetch()}>Reintentar</Boton>}
              />
            ) : filtrando ? (
              <EstadoVacio tipo="sin-resultados" texto="No hay sanciones que coincidan con la búsqueda o los filtros." />
            ) : (
              <div role="status" className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <span className="flex size-12 items-center justify-center rounded-full bg-c10-sunken text-c10-faint">
                  <ShieldCheck className="size-6" aria-hidden />
                </span>
                <span className="text-sm text-c10-meta">El empleado no tiene sanciones registradas.</span>
              </div>
            )
          }
          acciones={(s) => (
            <>
              <BotonIcono titulo="Ver sanción" icono={<Eye />} enTabla onClick={() => setVer(s)} />
              {s.editable && <BotonIcono titulo="Editar sanción" icono={<Pencil />} enTabla onClick={() => setForm({ s })} />}
              <BotonIcono
                titulo={s.editable ? "Imprimir acta" : SOLO_QUIEN_REGISTRA}
                icono={imprimiendo === s.id ? <Loader2 className="animate-spin" /> : <Printer />}
                enTabla
                disabled={!s.editable || !!imprimiendo}
                onClick={() => imprimir(s)}
              />
              {s.editable && <BotonIcono titulo="Eliminar sanción" icono={<Trash2 />} enTabla peligro onClick={() => setEliminar(s)} />}
            </>
          )}
        />
        {!!datos.length && <Paginacion tabla={tabla} />}
      </div>

      <DetalleSancion
        s={ver}
        onCerrar={() => setVer(null)}
        onEditar={editarDesde}
        onImprimir={imprimir}
        imprimiendo={!!ver && imprimiendo === ver.id}
      />

      <ModalSancion
        abierto={!!form}
        onCerrar={() => setForm(null)}
        empleado={e}
        sancion={form?.s}
        onGuardada={refrescar}
      />

      <ModalConfirmar
        abierto={!!eliminar}
        onCancelar={() => !eliminando && setEliminar(null)}
        onConfirmar={confirmarEliminar}
        titulo="¿Eliminar sanción?"
        descripcion="Se eliminará la sanción, sus comentarios y evidencias del historial del empleado. Esta acción no se puede deshacer."
        etiqueta="Eliminar Sanción"
        peligro
        icono={<Trash2 />}
        cargando={eliminando}
        elemento={eliminar && `${tituloSancion(eliminar)} · ${e.nombre}`}
      />
    </>
  );
}

/** Detalle (diseño: svOpen): datos, comentarios y evidencias; editar e imprimir arriba. */
function DetalleSancion({
  s, onCerrar, onEditar, onImprimir, imprimiendo,
}: {
  s: Sancion | null;
  onCerrar: () => void;
  onEditar: (s: Sancion) => void;
  onImprimir: (s: Sancion) => void;
  imprimiendo: boolean;
}) {
  const evidencias = s?.comentarios.flatMap((c) => c.evidencias) ?? [];
  const comentarios = s?.comentarios.filter((c) => c.texto.trim()) ?? [];
  const campos: [string, string][] = s
    ? [
        ["Fecha", fechaSancion(s)],
        ["Tipo", tipoSancion(s)],
        ["Días sin acceso", textoDias(s.dias_sin_acceso)],
        ["Registró", s.registro || "---"],
      ]
    : [];
  return (
    <Modal
      abierto={!!s}
      onCerrar={onCerrar}
      ancho={600}
      titulo={
        s && (
          <span className="flex flex-col gap-2">
            <span>{tituloSancion(s)}</span>
            <span className="flex items-center gap-2">
              <ChipFolio folio={folioSancion(s)} />
              <ChipEstado texto={s.estatus} tono={TONO_SANCION[s.estatus]} />
            </span>
          </span>
        )
      }
      acciones={
        s && (
          <>
            {s.editable && <BotonIcono titulo="Editar sanción" icono={<Pencil />} onClick={() => onEditar(s)} />}
            <BotonIcono
              titulo={s.editable ? "Imprimir acta" : SOLO_QUIEN_REGISTRA}
              icono={imprimiendo ? <Loader2 className="animate-spin" /> : <Printer />}
              disabled={!s.editable || imprimiendo}
              onClick={() => onImprimir(s)}
            />
          </>
        )
      }
      pie={
        <>
          <Boton variante="cancelar" className="ml-auto w-40" onClick={onCerrar}>Cerrar</Boton>
          {s?.editable && <Boton className="w-40" icono={<Pencil />} onClick={() => onEditar(s)}>Editar Sanción</Boton>}
        </>
      }
    >
      {s && (
        <>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-c10-panel p-4">
            {campos.map(([k, val]) => (
              <div key={k} className="flex flex-col gap-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-c10-label">{k}</span>
                <span className="text-sm tabular-nums text-c10-title">{val}</span>
              </div>
            ))}
            {s.motivo === "Otro" && s.motivo_otro && (
              <div className="col-span-2 flex flex-col gap-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-c10-label">Motivo</span>
                <span className="text-sm text-c10-title">{s.motivo_otro}</span>
              </div>
            )}
            {!!comentarios.length && (
              <div className="col-span-2 flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-c10-label">Comentarios</span>
                {comentarios.map((c, i) => (
                  <div key={i} className="flex flex-col gap-0.5">
                    <span className="whitespace-pre-wrap break-words text-sm text-c10-title">{c.texto}</span>
                    <span className="text-[11px] text-c10-faint">{[c.autor, fechaComentario(c.fecha)].filter(Boolean).join(" · ")}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <Paperclip className="size-4 text-c10-faint" aria-hidden />
              <span className="text-sm font-semibold text-c10-title">Evidencia</span>
              <span className={cn(CLASE_CHIP, "tabular-nums", evidencias.length ? "bg-c10-acc-l text-c10-acc-h" : "bg-c10-sunken text-c10-faint")}>
                {evidencias.length}
              </span>
            </div>
            {evidencias.length ? (
              <EvidenciasSancion evidencias={evidencias} />
            ) : (
              <span className="text-sm text-c10-meta">Sin evidencias adjuntas.</span>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
