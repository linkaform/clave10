"use client";
// ME-11 · Detalle del contrato, pestaña Requerimientos: tabla con sub-pestañas verticales
// (Empresa / Empleados / Activos) e insignia de pendientes; acciones por fila con su motivo
// cuando no aplican (Visualizar, Subir, Revisar, Eliminar). Visualizar abre el panel lateral
// del documento (F0-13) con su archivo, comentarios y versiones (junta 12-18, punto 6); el
// último comentario se sigue viendo en su columna. A la
// derecha, el panel de mapeo de ME-13. Ficha: lkf-claude, contratistas_me11_contrato_pestanas.md.
// Diseño: plataforma.dc.html, ctoRqTab (~2994), tab === "ctoReq" (~5613) y rqRvOpen (~3839).
// Datos: motor de requerimientos (list_cumplimiento, ME-15), documentos (F0-13) y mapeo (ME-13).
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, FileSearch, FileText, MessageSquare, RotateCw, Sparkles, Trash2, Upload, Wrench } from "lucide-react";
import {
  Boton, BotonIcono, Buscador, CLASE_CHIP, ChipEstado, ChipKpi, EstadoVacio, ModalConfirmar, Paginacion, Tabla, avisar, tipoVacio,
  useTabla,
} from "@/components/contratistas/ui";
import { ConFiltros, FiltroChips, FiltroLista, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { Avatar, ChipTipoRequerimiento } from "@/components/contratistas/ligar";
import { ModalRevisarDocumento, PanelDocumento } from "@/components/contratistas/documento";
import { fmtFecha, notaIA } from "@/components/contratistas/documento/formato";
import { UploaderIA, type UploaderIAHandle } from "@/components/contratistas/uploader/UploaderIA";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { cn } from "@/lib/utils";
import {
  commentDocumento, deleteDocumento, getDocumento, getMapeoContrato, listCumplimiento, listDocumentos, listRequerimientos, uploadDocumento,
} from "@/services/contratistas";
import type { Contrato, Documento, Id } from "@/types/contratistas";
import type { ResultadoUploader } from "@/types/contratistas/uploader";
import {
  CATEGORIAS, CONSULTA_SUBIDA_MS, ESTATUS, MAPEADO, PLAZO_DECISION_MS, PLAZO_SUBIDA_MS, POR_ATENDER, SECCIONES, SIN_MAPEAR, TIPOS, TONO_ESTATUS, armarFilas, conSubidas,
  documentoDeFila, mapeoDe, porAtender, puedeEliminar, puedeRevisarFila, puedeSubir, puedeVer, subidaPendiente, tieneEstatus, tituloFila,
  type FilaRequerimiento, type Permiso, type Seccion, type Subida,
} from "./contratoRequerimientos";
import { PanelMapeo } from "./PanelMapeo";
import { useEmpleadosContrato, useLadoContrato, useRefrescarContrato } from "./useContrato";

export function ContratoRequerimientos() {
  const { contrato } = useContratistasContexto();
  if (!contrato) return null;
  return <Requerimientos c={contrato} />;
}

const titulo = (p: Permiso, si: string) => (p.ok ? si : p.motivo);

function Requerimientos({ c }: { c: Contrato }) {
  const { somosContratista } = useLadoContrato();
  const refrescar = useRefrescarContrato(c);
  // Subidas que el motor todavía no refleja (contrato espejo): se re-consulta mientras haya.
  const [subidas, setSubidas] = useState<Record<Id, Subida>>({});
  const [ahora, setAhora] = useState(() => Date.now());
  const esperando = Object.keys(subidas).length > 0;

  const cumQ = useQuery({
    queryKey: ["contratistas", "cumplimiento", { contrato_id: c.id }],
    queryFn: () => listCumplimiento({ contrato_id: c.id }),
    refetchInterval: esperando ? CONSULTA_SUBIDA_MS : false,
  });
  const docsQ = useQuery({
    queryKey: ["contratistas", "documentos", c.contratista.id, "todos"],
    queryFn: () => listDocumentos({ empresa_id: c.contratista.id, limit: 1000 }),
  });
  // Solo para el Tipo; si el requerimiento no está en el catálogo visible queda "Documento".
  const reqsQ = useQuery({ queryKey: ["contratistas", "requerimientos", "todos"], queryFn: () => listRequerimientos({ limit: 1000 }) });
  const mapeoQ = useQuery({ queryKey: ["contratistas", "mapeo", c.id], queryFn: () => getMapeoContrato(c.id) });
  const empleadosQ = useEmpleadosContrato(c);

  const filasMotor = useMemo(
    () =>
      armarFilas({
        c,
        filas: cumQ.data ?? [],
        documentos: docsQ.data?.items ?? [],
        requerimientos: reqsQ.data?.items ?? [],
        mapeo: mapeoQ.data?.filas ?? [],
        empleados: empleadosQ.data?.items ?? [],
      }),
    [c, cumQ.data, docsQ.data, reqsQ.data, mapeoQ.data, empleadosQ.data],
  );
  const filas = useMemo(() => conSubidas(filasMotor, subidas, ahora), [filasMotor, subidas, ahora]);

  useEffect(() => {
    if (!esperando) return;
    const t = setInterval(() => setAhora(Date.now()), CONSULTA_SUBIDA_MS);
    return () => clearInterval(t);
  }, [esperando]);
  // Suelta las subidas que el motor ya alcanzó o que vencieron el plazo.
  useEffect(() => {
    const ids = Object.keys(subidas);
    if (!ids.length) return;
    const vivas = ids.filter((id) => subidaPendiente(filasMotor.find((f) => f.id === id), subidas[id], ahora));
    if (vivas.length === ids.length) return;
    const enMotor = (id: Id) => filasMotor.find((f) => f.id === id);
    if (ids.some((id) => !subidas[id].antes && !vivas.includes(id) && ahora >= subidas[id].hasta && POR_ATENDER.includes(enMotor(id)?.estatus ?? "Aceptado"))) {
      avisar("El cliente todavía no registra el documento; recarga en un momento", "info");
    }
    if (ids.some((id) => subidas[id].antes && !vivas.includes(id))) refrescar(); // el % y el estatus del contrato
    setSubidas(Object.fromEntries(vivas.map((id) => [id, subidas[id]])));
  }, [filasMotor, subidas, ahora, refrescar]);

  // ?seccion= abre una sub-pestaña (desde Activos del contrato).
  const inicial = useSearchParams().get("seccion");
  const [seccion, setSeccion] = useState<Seccion>(SECCIONES.find((s) => s.k === inicial)?.k ?? "Empresa");
  const [q, setQ] = useState("");
  const [mapeoAbierto, setMapeoAbierto] = useState(false);
  const [revisar, setRevisar] = useState<Documento | null>(null);
  /** Documento abierto en el panel lateral. */
  const [abierto, setAbierto] = useState<Documento | null>(null);
  const [eliminar, setEliminar] = useState<FilaRequerimiento | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [subir, setSubir] = useState<FilaRequerimiento | null>(null);
  const uploader = useRef<UploaderIAHandle>(null);
  const input = useRef<HTMLInputElement>(null);

  const f = useFiltros(
    { estatus: [] as string[], categoria: [] as string[], tipo: [] as string[], mapeo: [] as string[], empleado: [] as string[], perfil: [] as string[] },
    { url: false },
  );
  const v = f.valores;
  const cambiarSeccion = (s: Seccion) => {
    if (s === seccion) return;
    setSeccion(s);
    f.limpiar();
  };

  const conSujeto = seccion !== "Empresa";
  const base = useMemo(() => filas.filter((r) => r.seccion === seccion), [filas, seccion]);
  const datos = useMemo(
    () =>
      base.filter(
        (r) =>
          coincide(q, r.requerimiento.nombre, r.periodo, r.sujeto.nombre, r.sujetoSub, r.grupo, r.tipo, r.documento?.nombre) &&
          (!v.estatus.length || v.estatus.some((e) => tieneEstatus(r, e))) &&
          enLista(v.categoria, r.grupo) &&
          enLista(v.tipo, r.tipo) &&
          enLista(v.mapeo, mapeoDe(r)) &&
          enLista(v.empleado, r.sujeto.nombre) &&
          (!v.perfil.length || (r.grupo ?? "").split(", ").some((p) => v.perfil.includes(p))),
      ),
    [base, q, v],
  );

  /* ---------- Filtros ---------- */

  const cuenta = (pasa: (r: FilaRequerimiento) => boolean) => base.filter(pasa).length;
  const valores = (de: (r: FilaRequerimiento) => string[]) =>
    [...new Set(base.flatMap(de))].filter(Boolean).sort((a, b) => a.localeCompare(b, "es"));
  const controles = (
    <>
      <FiltroChips titulo="Estatus" opciones={ESTATUS.map((e) => ({ valor: e, cuenta: cuenta((r) => tieneEstatus(r, e)) }))} valor={v.estatus} onCambio={(x) => f.poner("estatus", x)} />
      {seccion === "Equipo" && (
        <FiltroChips titulo="Categoría" opciones={CATEGORIAS.map((k) => ({ valor: k, cuenta: cuenta((r) => r.grupo === k) }))} valor={v.categoria} onCambio={(x) => f.poner("categoria", x)} />
      )}
      {conSujeto && (
        <FiltroChips titulo="Tipo" opciones={TIPOS[seccion].map((t) => ({ valor: t, cuenta: cuenta((r) => r.tipo === t) }))} valor={v.tipo} onCambio={(x) => f.poner("tipo", x)} />
      )}
      <FiltroChips titulo="Mapeo" opciones={[MAPEADO, SIN_MAPEAR].map((m) => ({ valor: m, cuenta: cuenta((r) => mapeoDe(r) === m) }))} valor={v.mapeo} onCambio={(x) => f.poner("mapeo", x)} />
      {seccion === "Persona" && (
        <>
          <FiltroLista
            titulo="Empleado" placeholder="Busca un empleado"
            opciones={valores((r) => [r.sujeto.nombre]).map((n) => ({ valor: n, cuenta: cuenta((r) => r.sujeto.nombre === n) }))}
            valor={v.empleado} onCambio={(x) => f.poner("empleado", x)}
          />
          <FiltroLista
            titulo="Perfil" placeholder="Busca un perfil"
            opciones={valores((r) => (r.grupo ?? "").split(", ")).map((p) => ({ valor: p, cuenta: cuenta((r) => (r.grupo ?? "").split(", ").includes(p)) }))}
            valor={v.perfil} onCambio={(x) => f.poner("perfil", x)}
          />
        </>
      )}
    </>
  );

  /* ---------- Panel del documento ---------- */

  /** Abre el panel con lo que trae la fila y luego con el documento completo. */
  const abrir = (d: Documento) => {
    setAbierto(d);
    getDocumento(d.id).then((doc) => setAbierto((a) => (a?.id === doc.id ? doc : a))).catch(() => {});
  };
  /** El % y las filas los pone el motor un poco después: mientras, la decisión se ve al momento. */
  const alRevisar = (doc: Documento) => {
    if (doc.estatus === "Aceptado" || doc.estatus === "Rechazado") {
      const hasta = Date.now() + PLAZO_DECISION_MS;
      // Rechazar el nuevo no baja la fila que cumple con lo aprobado antes (f.nuevo).
      // También lo que decidió la IA y una persona corrige (Aceptado → Rechazado o al revés).
      const suyas = filasMotor
        .filter((f) => f.documento?.id === doc.id && !f.nuevo && (f.estatus === "Por revisar" || f.estatus === "Aceptado" || f.estatus === "Rechazado") && f.estatus !== doc.estatus)
        .map((f) => [f.id, { doc, hasta, antes: f.estatus }]);
      setAhora(Date.now());
      setSubidas((x) => ({ ...x, ...Object.fromEntries(suyas) }));
    }
    refrescar();
  };
  const alCambiar = (doc: Documento) => {
    setAbierto((a) => (a?.id === doc.id ? doc : a));
    alRevisar(doc);
  };

  /* ---------- Columnas ---------- */

  const columnas = useMemo<ColumnDef<FilaRequerimiento, unknown>[]>(() => {
    const sujeto = seccion === "Persona" ? "Empleado" : "Activo";
    const grupo = seccion === "Persona" ? "Perfil" : "Categoría";
    return [
      {
        id: "documento", header: "Documento", accessorFn: (r) => r.requerimiento.nombre, meta: { principal: true },
        cell: ({ row: { original: r } }) => <CeldaDocumento r={r} />,
      },
      { id: "mapeo", header: "Mapeo", accessorFn: mapeoDe, meta: { minimo: 200 }, cell: ({ row }) => <CeldaMapeo r={row.original} /> },
      ...(conSujeto
        ? ([{
            id: "sujeto", header: sujeto, accessorFn: (r) => r.sujeto.nombre, meta: { minimo: 220 },
            cell: ({ row: { original: r } }) => (
              <span className="flex min-w-0 items-center gap-2.5">
                {r.seccion === "Persona" ? (
                  <Avatar nombre={r.sujeto.nombre} tam={32} />
                ) : (
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-c10-sunken text-c10-secondary"><Wrench className="size-4" /></span>
                )}
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium text-c10-title" title={r.sujeto.nombre}>{r.sujeto.nombre}</span>
                  {r.sujetoSub && <span className="truncate text-xs tabular-nums text-c10-meta">{r.sujetoSub}</span>}
                </span>
              </span>
            ),
          }] as ColumnDef<FilaRequerimiento, unknown>[])
        : []),
      { id: "vigencia", header: "Vigencia", accessorFn: (r) => r.documento?.vigencia_fin ?? "", cell: ({ row }) => <CeldaVigencia r={row.original} /> },
      ...(conSujeto
        ? ([
            { id: "grupo", header: grupo, accessorFn: (r) => r.grupo ?? "", meta: { minimo: 150 }, cell: ({ row }) => row.original.grupo ?? <span className="text-c10-faint">---</span> },
            { id: "tipo", header: "Tipo", accessorFn: (r) => r.tipo, cell: ({ row }) => <ChipTipoRequerimiento tipo={row.original.tipo} /> },
          ] as ColumnDef<FilaRequerimiento, unknown>[])
        : []),
      {
        id: "estatus", header: "Estatus", accessorFn: (r) => ESTATUS.indexOf(r.estatus),
        cell: ({ row: { original: r } }) => (
          <span className="flex flex-col items-start gap-1">
            <ChipEstado texto={r.estatus} tono={TONO_ESTATUS[r.estatus]} />
            {r.nuevo && (
              <span className="text-xs text-c10-meta" title="Sigue contando lo que el cliente ya había aprobado, mientras esté vigente">
                {r.nuevo === "Rechazado" ? "Archivo nuevo rechazado" : "Archivo nuevo por revisar"}
              </span>
            )}
          </span>
        ),
      },
      { id: "comentarios", header: "Comentarios", enableSorting: false, meta: { minimo: 220 }, cell: ({ row }) => <CeldaComentarios d={row.original.documento} onAbrir={abrir} /> },
    ];
  }, [seccion, conSujeto]);
  const tabla = useTabla({ datos, columnas, getId: (r) => r.id, porPagina: 25 });

  /* ---------- Acciones ---------- */

  const pedirArchivo = (r: FilaRequerimiento) => {
    setSubir(r);
    input.current?.click();
  };
  const guardarSubida = async (res: ResultadoUploader) => {
    if (!subir) return;
    const fila = subir;
    const doc = await uploadDocumento(documentoDeFila(c, fila, res));
    setSubidas((s) => ({ ...s, [fila.id]: { doc, hasta: Date.now() + PLAZO_SUBIDA_MS } }));
    for (const texto of res.comentarios) await commentDocumento(doc.id, texto);
    await refrescar();
  };
  const confirmarEliminar = async () => {
    const d = eliminar?.documento;
    if (!d) return;
    setEliminando(true);
    try {
      await deleteDocumento(d.id);
      avisar("Se eliminó el documento: el requerimiento vuelve a Por subir");
      setEliminar(null);
      await refrescar();
    } catch (e) {
      avisar(e instanceof Error && e.message ? e.message : "No se pudo eliminar el documento", "error");
    } finally {
      setEliminando(false);
    }
  };

  const acciones = (r: FilaRequerimiento) => {
    const ver = puedeVer(r);
    const sub = puedeSubir(r, somosContratista);
    const rev = puedeRevisarFila(r);
    const eli = puedeEliminar(r, somosContratista);
    const etiquetaSubir = r.estatus === "Vencido" || r.nuevo ? "Subir nueva versión" : "Subir";
    return (
      <>
        <BotonIcono titulo={titulo(ver, "Visualizar")} icono={<Eye />} enTabla disabled={!ver.ok} onClick={() => r.documento && abrir(r.documento)} />
        <BotonIcono titulo={titulo(sub, etiquetaSubir)} icono={<Upload />} enTabla disabled={!sub.ok} onClick={() => pedirArchivo(r)} />
        <BotonIcono titulo={titulo(rev, "Revisar")} icono={<FileSearch />} enTabla disabled={!rev.ok} onClick={() => setRevisar(r.documento)} />
        <BotonIcono titulo={titulo(eli, "Eliminar")} icono={<Trash2 />} enTabla peligro disabled={!eli.ok} onClick={() => setEliminar(r)} />
      </>
    );
  };

  /* ---------- Vista ---------- */

  const cargando = cumQ.isLoading || docsQ.isLoading;
  const error = cumQ.error || docsQ.error;
  const filtrando = !!q.trim() || f.activos;
  const vacio = error ? (
    <EstadoVacio
      tipo={tipoVacio({ error })}
      accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => { cumQ.refetch(); docsQ.refetch(); }}>Reintentar</Boton>}
    />
  ) : filtrando ? (
    <EstadoVacio tipo="sin-resultados" titulo="No se encontraron documentos" />
  ) : seccion === "Persona" && !c.empleados.length ? (
    <EstadoVacio tipo="sin-registros" titulo="Liga empleados al contrato para ver sus requerimientos" texto="Cada empleado ligado trae los requerimientos de su perfil." />
  ) : (
    <EstadoVacio tipo="sin-registros" titulo="Sin requerimientos" texto="El contrato no pide requerimientos en esta sección." />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="m-0 text-xl font-semibold tracking-[-0.02em] text-c10-title">Requerimientos</h2>
          <ChipKpi n={datos.length} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FiltrosCabecera angosto vista="tabla" cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
          <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar requerimiento" className="w-[260px]" />
        </div>
      </div>

      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista="tabla" tope="96px">
            <div className="flex items-start">
              <div className="flex min-w-0 flex-1 flex-col gap-4">
                <Tabla
                  tabla={tabla} fijarPrincipal claveAncho={`contrato-req-${seccion}`} anchoPrincipal={300} cargando={cargando} vacio={vacio}
                  nombreFila={tituloFila} acciones={acciones}
                />
                <Paginacion tabla={tabla} />
              </div>
              <PestanasSeccion seccion={seccion} filas={filas} onCambio={cambiarSeccion} />
            </div>
          </ConFiltros>
        </div>
        <PanelMapeo c={c} abierto={mapeoAbierto} onAbrir={() => setMapeoAbierto(true)} onCerrar={() => setMapeoAbierto(false)} />
      </div>

      <input
        ref={input} type="file" hidden accept=".pdf,image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) uploader.current?.abrir(file);
          e.target.value = "";
        }}
      />
      <UploaderIA
        ref={uploader}
        // Con archivo previo va como versión nueva de ese documento: sin detección de duplicados.
        existentes={subir?.documento ? [] : (docsQ.data?.items ?? []).map((d) => ({ id: d.id, folio: d.folio, nombre: d.nombre, archivo_nombre: d.archivo.name }))}
        opcionesMapeo={subir ? [{ id: subir.requerimiento.id, nombre: subir.requerimiento.nombre }] : []}
        opcionesPropietario={subir ? [{ id: subir.sujeto.id, nombre: subir.sujeto.nombre, sub: SECCIONES.find((s) => s.k === subir.seccion)?.etiqueta }] : []}
        requerimientoId={subir?.requerimiento.id}
        propietarioId={subir?.sujeto.id}
        onSubmit={guardarSubida}
      />
      {/* Las versiones nuevas se suben desde la fila, para que queden ligadas al requerimiento. */}
      <PanelDocumento abierto={!!abierto} onCerrar={() => setAbierto(null)} documento={abierto} enTabla puedeSubirVersion={false} onCambio={alCambiar} />
      <ModalRevisarDocumento abierto={!!revisar} onCerrar={() => setRevisar(null)} documento={revisar} onRevisado={alRevisar} />
      <ModalConfirmar
        abierto={!!eliminar}
        onCancelar={() => !eliminando && setEliminar(null)}
        onConfirmar={confirmarEliminar}
        cargando={eliminando}
        titulo="¿Eliminar documento?"
        descripcion="El requerimiento vuelve a Por subir. Esta acción no se puede deshacer."
        elemento={eliminar ? `${tituloFila(eliminar)} · ${eliminar.documento?.archivo.name ?? ""}` : undefined}
        etiqueta="Eliminar Documento"
        peligro
        icono={<Trash2 />}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- piezas */

/** Sub-pestañas verticales a la derecha de la tabla, con insignia roja de pendientes. */
function PestanasSeccion({ seccion, filas, onCambio }: { seccion: Seccion; filas: FilaRequerimiento[]; onCambio: (s: Seccion) => void }) {
  return (
    <div role="tablist" aria-label="Sección" aria-orientation="vertical" className="sticky top-24 flex w-10 shrink-0 flex-col gap-1">
      {SECCIONES.map(({ k, etiqueta }) => {
        const on = k === seccion;
        const n = porAtender(filas, k);
        return (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onCambio(k)}
            className={cn(
              "flex w-10 flex-col items-center justify-center gap-2 whitespace-nowrap rounded-r-xl py-4 text-sm transition-colors duration-150",
              on ? "bg-c10-acc font-semibold text-white" : "bg-c10-surface font-medium text-c10-secondary shadow-[0_0_0_1px_var(--c10-line)] hover:bg-c10-sunken",
            )}
          >
            {n > 0 && (
              <span
                title={`${n} ${n === 1 ? "documento por atender" : "documentos por atender"}`}
                className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold tabular-nums text-white"
              >
                {n}
              </span>
            )}
            <span className="[writing-mode:vertical-rl]">{etiqueta}</span>
          </button>
        );
      })}
    </div>
  );
}

function CeldaDocumento({ r }: { r: FilaRequerimiento }) {
  const d = r.documento;
  const ia = notaIA(d);
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate font-semibold text-c10-title" title={r.requerimiento.nombre}>
        {r.requerimiento.nombre}
        {r.periodo && <span className="ml-1.5 font-normal text-c10-meta">· {r.periodo}</span>}
      </span>
      {d ? (
        <span className="flex min-w-0 items-center gap-1 text-xs text-c10-meta">
          <FileText className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate" title={d.archivo.name}>{d.archivo.name}</span>
          <span className={cn(CLASE_CHIP, "h-[18px] bg-c10-sunken px-1.5 text-[10px] text-c10-label")}>v{d.versiones.length || 1}</span>
        </span>
      ) : (
        <span className="text-xs text-c10-faint">Sin archivo</span>
      )}
      {ia && (
        <span className="flex min-w-0 items-center gap-1 text-xs text-c10-meta">
          <Sparkles className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate" title={ia}>{ia}</span>
        </span>
      )}
    </span>
  );
}

/** Solo se muestra: el combo y la homologación viven en el panel de mapeo (ME-13). */
function CeldaMapeo({ r }: { r: FilaRequerimiento }) {
  if (!r.mapeo) return <span className="text-c10-faint">Sin mapear</span>;
  const { origen, similitud } = r.mapeo;
  return (
    <span className="flex min-w-0 flex-col" title={`El cliente lo pide como «${origen}»`}>
      <span className="truncate text-c10-text">{origen}</span>
      {similitud != null && <span className="text-xs tabular-nums text-c10-meta">{similitud} % coincidencia</span>}
    </span>
  );
}

function CeldaVigencia({ r }: { r: FilaRequerimiento }) {
  const d = r.documento;
  if (!d) return <span className="text-c10-faint">Sin dato</span>;
  // La del archivo nuevo todavía no cuenta.
  if (r.nuevo) {
    const { previa } = r;
    if (!previa) return <span className="text-c10-faint" title="Cuenta la vigencia del documento aprobado antes">Del aprobado antes</span>;
    return previa.vigencia_fin
      ? <span className="whitespace-nowrap tabular-nums" title={`Vigencia de la versión ${previa.version}, la aprobada`}>{fmtFecha(previa.vigencia_fin)}</span>
      : <span className="text-c10-faint">Sin vencimiento</span>;
  }
  if (!d.vigencia_fin) return <span className="text-c10-faint">Sin vencimiento</span>;
  return <span className={cn("whitespace-nowrap tabular-nums", r.estatus === "Vencido" && "font-medium text-red-600")}>{fmtFecha(d.vigencia_fin)}</span>;
}

/** El chip con el número de comentarios abre el panel del documento. */
function CeldaComentarios({ d, onAbrir }: { d: Documento | null; onAbrir: (d: Documento) => void }) {
  const lista = d?.comentarios ?? [];
  const ultimo = lista[lista.length - 1];
  if (!ultimo) return <span className="text-c10-faint">---</span>;
  return (
    <span className="flex min-w-0 items-start gap-2">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-[13px] text-c10-text" title={ultimo.texto}>{ultimo.texto}</span>
        <span className="truncate text-xs text-c10-meta">{ultimo.autor}</span>
      </span>
      <button
        type="button"
        onClick={() => d && onAbrir(d)}
        className={cn(CLASE_CHIP, "cursor-pointer bg-c10-sunken text-c10-label transition-colors hover:bg-c10-acc-l hover:text-c10-acc [&_svg]:size-3")}
        title={`Ver ${lista.length} comentarios`}
      >
        <MessageSquare aria-hidden />
        {lista.length}
      </button>
    </span>
  );
}
