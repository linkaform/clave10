"use client";
// ME-04 · Pestaña Documentos del detalle del empleado: un renglón por requerimiento
// (expediente base, perfiles y contratos) con su documento más reciente, ordenado por
// urgencia. Abrir, descargar, subir (Por subir, Vencido, Rechazado) y eliminar (Por
// revisar); cada documento despliega sus versiones anteriores. Abrir usa el panel de
// revisar documento (F0-13) y subir, el uploader con IA (F0-10) con el requerimiento y el
// empleado ya elegidos. Sub-pestaña Nómina.
// Diseño: plataforma.dc.html, edTDoc (~3964–3998) y edDocRows (~8296–8329).
import { Fragment, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, CornerDownRight, Download, ExternalLink, Loader2, Plus, RotateCw, Trash2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Boton, BotonIcono, Buscador, ChipEstado, ChipKpi, EstadoVacio, ModalConfirmar, Paginacion, avisar, tipoVacio, useTabla,
} from "@/components/contratistas/ui";
import { FiltroChips, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { ChipMas } from "@/components/contratistas/ligar";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { PanelDocumento } from "@/components/contratistas/documento";
import { documentoInput } from "@/components/contratistas/empresa/documentosEmpresa";
import { UploaderIA, type UploaderIAHandle } from "@/components/contratistas/uploader/UploaderIA";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { BASE, hrefPestana } from "@/lib/contratistas/contexto";
import { commentDocumento, deleteDocumento, getDocumento, listDocumentosEmpleado, listNominaEmpleado, uploadDocumento } from "@/services/contratistas";
import type { Archivo, Documento, DocumentoEmpleadoRenglon, EmpleadoContratista, OrigenDocumentoEmpleado } from "@/types/contratistas";
import type { ResultadoUploader } from "@/types/contratistas/uploader";
import {
  ESTATUS_DOC, ORIGENES, TONO_DOC, claveDoc, nombreDoc, origenFiltro, puedeEliminar, puedeSubir, textoOrigen, textoTambien, vigenciaDoc,
} from "./panelEmpleado";

const ACEPTA = ".pdf,.jpg,.jpeg,.png";
const COLUMNAS = "grid-cols-[132px_minmax(200px,1.6fr)_minmax(150px,1.1fr)_104px_104px_120px_minmax(140px,1fr)]";

const abrirArchivo = (a: Archivo) => window.open(a.file_url, "_blank", "noopener");

/** Origen; el de contrato lleva el folio como liga al contrato (diseño: d.openC). */
function Origen({ o }: { o: OrigenDocumentoEmpleado }) {
  const pathname = usePathname();
  if (o.tipo !== "Contrato" || !o.id) return <span className="truncate" title={textoOrigen(o)}>{textoOrigen(o)}</span>;
  const desde = hrefPestana(pathname, "empleados");
  return (
    <span className="truncate" title={textoOrigen(o)}>
      Contrato{" "}
      <Link href={`${BASE}/contratos/${o.id}?desde=${encodeURIComponent(desde)}`} className="font-medium text-c10-acc hover:underline">
        {o.nombre}
      </Link>
    </span>
  );
}

function descargarArchivo(a: Archivo) {
  const l = document.createElement("a");
  l.href = a.file_url;
  l.download = a.name;
  l.target = "_blank";
  l.rel = "noopener";
  l.click();
}

export function DocumentosEmpleado({
  e, editable, origen,
}: {
  e: EmpleadoContratista;
  editable: boolean;
  /** Filtro de origen al abrir (ME-05: "N de M pendientes" → ["Contrato"]). */
  origen?: string[];
}) {
  const [sub, setSub] = useState<"generales" | "nomina">("generales");
  return (
    <div className="flex min-h-0 flex-col gap-4 md:flex-row">
      <div role="tablist" aria-label="Tipo de documento" aria-orientation="vertical" className="flex shrink-0 gap-1.5 md:w-[120px] md:flex-col">
        {(["generales", "nomina"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={sub === k}
            onClick={() => setSub(k)}
            className={cn(
              "h-9 rounded-lg px-3 text-left text-[13px] transition-[filter] duration-150 hover:brightness-[.96]",
              sub === k ? "bg-c10-acc font-semibold text-white" : "bg-c10-surface font-medium text-c10-secondary shadow-[0_0_0_1px_var(--c10-line)]",
            )}
          >
            {k === "generales" ? "Generales" : "Nómina"}
          </button>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {sub === "generales" ? (
          <Documentos e={e} editable={editable} origen={origen} />
        ) : (
          <Nomina e={e} />
        )}
      </div>
    </div>
  );
}

const COLUMNAS_NOMINA = "grid-cols-[88px_minmax(150px,1fr)_100px_minmax(220px,1.4fr)_110px]";
const moneda = (n: number | null) => (n == null ? "---" : n.toLocaleString("es-MX", { style: "currency", currency: "MXN" }));

/** Sub-pestaña Nómina: XML CFDI de nómina del empleado (diseño: edNomRows ~8329). */
function Nomina({ e }: { e: EmpleadoContratista }) {
  const q = useQuery({ queryKey: ["contratistas", "empleados", "nomina", e.id], queryFn: () => listNominaEmpleado(e.id, { limit: 200 }) });
  const datos = useMemo(() => q.data?.items ?? [], [q.data]);
  const tabla = useTabla({ datos, columnas: COLS, getId: (x) => x.documento_id, porPagina: 25 });
  const filas = tabla.getRowModel().rows.map((r) => r.original);
  return (
    <>
      <div className="flex items-center gap-2.5">
        <h3 className="m-0 text-base font-semibold text-c10-title">XML de nómina</h3>
        <ChipKpi n={datos.length} />
      </div>
      {q.isLoading ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="size-5 animate-spin text-c10-faint" /></div>
      ) : q.error ? (
        <div className="rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">
          <EstadoVacio
            tipo={tipoVacio({ error: q.error })}
            accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q.refetch()}>Reintentar</Boton>}
          />
        </div>
      ) : !datos.length ? (
        <p className="m-0 rounded-xl bg-c10-surface px-5 py-8 text-center text-sm leading-normal text-c10-meta shadow-[0_0_0_1px_var(--c10-line-card)]">
          Sin XML de nómina. Cárgalos desde Documentos y la IA los relacionará con este empleado.
        </p>
      ) : (
        <div className="flex flex-col">
          <div className="overflow-x-auto rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">
            <div className="min-w-[660px]">
              <div className={cn("grid h-10 items-center gap-3 bg-c10-thead px-3 text-xs font-semibold uppercase tracking-[.06em] text-c10-meta", COLUMNAS_NOMINA)}>
                <span />
                <span>Periodo</span>
                <span>Pago</span>
                <span>Folio fiscal</span>
                <span className="text-right">Neto</span>
              </div>
              {filas.map((x) => (
                <div key={x.documento_id} className={cn("grid min-h-[52px] items-center gap-3 border-t border-c10-sunken px-3 py-2 text-sm hover:bg-c10-panel", COLUMNAS_NOMINA)}>
                  <span className="flex items-center gap-1">
                    <BotonIcono titulo="Abrir documento" icono={<ExternalLink />} enTabla onClick={() => abrirArchivo(x.archivo)} />
                    <BotonIcono titulo="Descargar" icono={<Download />} enTabla onClick={() => descargarArchivo(x.archivo)} />
                  </span>
                  <span className="truncate tabular-nums text-c10-title">
                    {x.periodo.inicio && x.periodo.fin ? `${fmtFecha(x.periodo.inicio)} – ${fmtFecha(x.periodo.fin)}` : "---"}
                  </span>
                  <span className="whitespace-nowrap tabular-nums text-c10-secondary">{fmtFecha(x.fecha_pago)}</span>
                  <span className="truncate font-mono text-[12px] text-c10-secondary" title={x.folio_fiscal}>{x.folio_fiscal || "---"}</span>
                  <span className="text-right font-medium tabular-nums text-c10-title">{moneda(x.neto)}</span>
                </div>
              ))}
            </div>
          </div>
          <Paginacion tabla={tabla} />
        </div>
      )}
    </>
  );
}

function Documentos({ e, editable, origen }: { e: EmpleadoContratista; editable: boolean; origen?: string[] }) {
  const qc = useQueryClient();
  const { empresa } = useContratistasContexto();
  const clave = ["contratistas", "empleados", "documentos", e.id];
  const q = useQuery({ queryKey: clave, queryFn: () => listDocumentosEmpleado(e.id, { limit: 1000 }) });
  const [busca, setBusca] = useState("");
  // Al llegar desde Contratos ("N de M pendientes") entra filtrado por origen.
  const f = useFiltros({ estatus: [] as string[], origen: origen ?? ([] as string[]) });
  const v = f.valores;
  const [versiones, setVersiones] = useState<Set<string>>(() => new Set());
  const [destino, setDestino] = useState<DocumentoEmpleadoRenglon | null>(null);
  const [eliminar, setEliminar] = useState<DocumentoEmpleadoRenglon | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [doc, setDoc] = useState<{ id: string; d: Documento | null } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const uploader = useRef<UploaderIAHandle>(null);

  const base = useMemo(() => q.data?.items ?? [], [q.data]);
  const datos = useMemo(
    () =>
      base.filter(
        (r) =>
          enLista(v.estatus, r.estatus) &&
          enLista(v.origen, origenFiltro(r.origen)) &&
          coincide(busca, nombreDoc(r), textoOrigen(r.origen), r.documento?.folio, r.documento?.archivo.name),
      ),
    [base, v, busca],
  );
  const tabla = useTabla({ datos, columnas: COLS, getId: claveDoc, porPagina: 25 });
  const filas = tabla.getRowModel().rows.map((r) => r.original);

  const refrescar = () => Promise.all([qc.invalidateQueries({ queryKey: clave }), qc.invalidateQueries({ queryKey: ["contratistas", "empleados"] })]);

  // La fila elegida queda en estado antes de abrir el selector: así el uploader ya trae
  // su requerimiento y al empleado cuando llega el archivo.
  const pedirArchivo = (r: DocumentoEmpleadoRenglon) => {
    setDestino(r);
    if (input.current) {
      input.current.value = "";
      input.current.click();
    }
  };

  /** onSubmit del uploader (él avisa "Se subió el documento para revisión"). */
  const guardar = async (res: ResultadoUploader) => {
    if (!empresa) throw new Error("No hay empresa activa");
    const r = destino;
    const d = await uploadDocumento({
      ...documentoInput(empresa, { ...res, propietario_id: res.propietario_id ?? e.id }),
      ...(r?.periodo ? { periodo: { clave: r.periodo.clave, inicio: r.periodo.inicio, fin: r.periodo.fin } } : {}),
      reemplaza_id: res.reemplaza_id ?? r?.documento?.id,
    });
    for (const texto of res.comentarios) await commentDocumento(d.id, texto);
    await refrescar();
  };

  const abrir = (id: string) => {
    setDoc({ id, d: null });
    getDocumento(id)
      .then((d) => setDoc((a) => (a?.id === id ? { id, d } : a)))
      .catch((err) => {
        setDoc(null);
        avisar(err instanceof Error && err.message ? err.message : "No se pudo abrir el documento", "error");
      });
  };

  // Catálogos del uploader: los requerimientos de la tabla y el empleado como propietario.
  const opcionesMapeo = useMemo(() => {
    const m = new Map<string, string>();
    base.forEach((r) => r.requerimiento && m.set(r.requerimiento.id, r.requerimiento.nombre));
    return [...m].map(([id, nombre]) => ({ id, nombre }));
  }, [base]);
  const existentes = useMemo(
    () => base.flatMap((r) => (r.documento ? [{ id: r.documento.id, folio: r.documento.folio, nombre: r.documento.nombre, archivo_nombre: r.documento.archivo.name }] : [])),
    [base],
  );

  const confirmarEliminar = async () => {
    const d = eliminar?.documento;
    if (!d) return;
    setEliminando(true);
    try {
      await deleteDocumento(d.id);
      await refrescar();
      avisar(`Se quitó el archivo ${d.archivo.name}`);
      setEliminar(null);
    } catch (err) {
      avisar(err instanceof Error && err.message ? err.message : "No se pudo eliminar el documento", "error");
    } finally {
      setEliminando(false);
    }
  };

  const filtrando = !!busca.trim() || f.activos;
  const cuenta = (pasa: (r: DocumentoEmpleadoRenglon) => boolean) => base.filter(pasa).length;
  const controles = (
    <>
      <FiltroChips titulo="Estatus" opciones={ESTATUS_DOC.map((s) => ({ valor: s, cuenta: cuenta((r) => r.estatus === s) }))} valor={v.estatus} onCambio={(x) => f.poner("estatus", x)} />
      <FiltroChips
        titulo="Origen"
        opciones={ORIGENES.map((o) => ({ valor: o, cuenta: cuenta((r) => origenFiltro(r.origen) === o) })).filter((o) => o.cuenta)}
        valor={v.origen}
        onCambio={(x) => f.poner("origen", x)}
      />
    </>
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <h3 className="m-0 text-base font-semibold text-c10-title">Documentos</h3>
        <ChipKpi n={base.length} />
        <span className="flex-1" />
        <FiltrosCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
        <Buscador value={busca} onChange={(ev) => setBusca(ev.target.value)} placeholder="Buscar documento u origen" className="w-[240px] max-w-full" />
      </div>

      {q.isLoading ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="size-5 animate-spin text-c10-faint" /></div>
      ) : q.error || !datos.length ? (
        <div className="rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">
          {q.error ? (
            <EstadoVacio
              tipo={tipoVacio({ error: q.error })}
              accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q.refetch()}>Reintentar</Boton>}
            />
          ) : filtrando ? (
            <EstadoVacio tipo="sin-resultados" />
          ) : (
            <EstadoVacio tipo="sin-registros" titulo="Sin documentos" texto="Sus perfiles y contratos todavía no piden documentos." />
          )}
        </div>
      ) : (
        <div className="flex flex-col">
          <div className="overflow-x-auto rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">
            <div className="min-w-[960px]">
              <div className={cn("grid h-10 items-center gap-3 bg-c10-thead px-3 text-xs font-semibold uppercase tracking-[.06em] text-c10-meta", COLUMNAS)}>
                <span />
                <span>Documento</span>
                <span>Origen</span>
                <span>Vigencia</span>
                <span>Recurrencia</span>
                <span>Estatus</span>
                <span>Comentario</span>
              </div>
              {filas.map((r) => {
                const k = claveDoc(r);
                const d = r.documento;
                const vers = d ? d.versiones.filter((x) => x.archivo.file_url !== d.archivo.file_url).sort((a, b) => b.numero - a.numero) : [];
                const abierto = versiones.has(k) && vers.length > 0;
                const vig = vigenciaDoc(r);
                const sube = puedeSubir(r);
                const borra = puedeEliminar(r);
                const tambien = textoTambien(r);
                return (
                  <Fragment key={k}>
                    <div className={cn("grid min-h-[56px] items-center gap-3 border-t border-c10-sunken px-3 py-2 text-sm hover:bg-c10-panel", COLUMNAS)}>
                      <span className="flex items-center gap-1">
                        <BotonIcono titulo={d ? "Abrir documento" : "Sin archivo"} icono={<ExternalLink />} enTabla disabled={!d} onClick={() => d && abrir(d.id)} />
                        <BotonIcono titulo={d ? "Descargar" : "Sin archivo"} icono={<Download />} enTabla disabled={!d} onClick={() => d && descargarArchivo(d.archivo)} />
                        {editable && (
                          <BotonIcono
                            titulo={sube ? (d ? "Subir nueva versión" : "Subir documento") : "Solo se puede subir con estatus Por subir, Vencido o Rechazado"}
                            icono={d ? <Upload /> : <Plus />}
                            enTabla
                            disabled={!sube}
                            onClick={() => pedirArchivo(r)}
                          />
                        )}
                        {editable && (
                          <BotonIcono
                            titulo={borra ? "Eliminar documento" : "Solo se pueden eliminar documentos Por revisar"}
                            icono={<Trash2 />}
                            peligro
                            enTabla
                            disabled={!borra}
                            onClick={() => setEliminar(r)}
                          />
                        )}
                      </span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-medium text-c10-title" title={nombreDoc(r)}>{nombreDoc(r)}</span>
                          {vers.length > 0 && (
                            <button
                              type="button"
                              aria-expanded={abierto}
                              title={abierto ? "Ocultar versiones anteriores" : "Ver versiones anteriores"}
                              onClick={() => setVersiones((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
                              className={cn(
                                "inline-flex h-[22px] shrink-0 items-center gap-0.5 rounded-full px-[9px] text-[11px] font-semibold",
                                abierto ? "bg-c10-acc-l text-c10-acc-h" : "bg-c10-sunken text-c10-secondary",
                              )}
                            >
                              {vers.length + 1} versiones
                              <ChevronDown className={cn("size-3 transition-transform", abierto && "rotate-180")} />
                            </button>
                          )}
                        </span>
                        {d && <span className="truncate text-xs text-c10-faint" title={d.archivo.name}>{d.archivo.name}</span>}
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5 text-c10-secondary">
                        <Origen o={r.origen} />
                        {tambien.length > 0 && <ChipMas titulo="También lo requiere:" lista={tambien} />}
                      </span>
                      <span className={cn("whitespace-nowrap tabular-nums", vig.vacio ? "text-[13px] text-c10-faint" : "text-c10-title")}>{vig.texto}</span>
                      <span className="text-c10-secondary">{r.recurrencia ?? "Única vez"}</span>
                      <span><ChipEstado texto={r.estatus} tono={TONO_DOC[r.estatus]} /></span>
                      <span className={cn("truncate", d?.comentario ? "text-c10-secondary" : "text-c10-faint")} title={d?.comentario ?? undefined}>
                        {d?.comentario || "Sin comentarios"}
                      </span>
                    </div>
                    {abierto &&
                      vers.map((x) => (
                        <div key={x.numero} className={cn("grid min-h-[48px] items-center gap-3 border-t border-c10-sunken bg-c10-panel px-3 py-2 text-[13px]", COLUMNAS)}>
                          <span className="flex items-center gap-1">
                            <BotonIcono titulo="Abrir documento" icono={<ExternalLink />} enTabla onClick={() => abrirArchivo(x.archivo)} />
                            <BotonIcono titulo="Descargar" icono={<Download />} enTabla onClick={() => descargarArchivo(x.archivo)} />
                          </span>
                          <span className="flex min-w-0 items-center gap-1.5">
                            <CornerDownRight className="size-3.5 shrink-0 text-c10-faint" />
                            <span className="flex min-w-0 flex-col">
                              <span className="font-medium text-c10-label">Versión {x.numero}</span>
                              <span className="truncate text-xs text-c10-faint" title={x.archivo.name}>{x.archivo.name}</span>
                            </span>
                          </span>
                          <span className="truncate text-c10-meta">Subido {fmtFecha(x.fecha)} · {x.subido_por}</span>
                          <span className="text-c10-faint">---</span>
                          <span className="text-c10-faint">---</span>
                          <span><ChipEstado texto={x.estatus} tono={TONO_DOC[x.estatus as keyof typeof TONO_DOC] ?? "neutral"} /></span>
                          <span className={cn("truncate", x.motivo_rechazo ? "text-c10-secondary" : "text-c10-faint")} title={x.motivo_rechazo}>
                            {x.motivo_rechazo || "Sin comentarios"}
                          </span>
                        </div>
                      ))}
                  </Fragment>
                );
              })}
            </div>
          </div>
          <Paginacion tabla={tabla} />
        </div>
      )}

      <input ref={input} type="file" accept={ACEPTA} hidden onChange={(ev) => { const file = ev.target.files?.[0]; if (file) uploader.current?.abrir(file); }} />
      {editable && (
        <UploaderIA
          ref={uploader}
          existentes={existentes}
          opcionesMapeo={opcionesMapeo}
          opcionesPropietario={[{ id: e.id, nombre: e.nombre, sub: "Empleado" }]}
          requerimientoId={destino?.requerimiento?.id}
          propietarioId={e.id}
          onSubmit={guardar}
        />
      )}

      <PanelDocumento
        abierto={!!doc}
        onCerrar={() => setDoc(null)}
        documento={doc?.d ?? null}
        soloLectura={!editable}
        onCambio={(d) => {
          setDoc((a) => (a?.id === d.id ? { id: d.id, d } : a));
          refrescar();
        }}
      />

      <ModalConfirmar
        abierto={!!eliminar}
        onCancelar={() => !eliminando && setEliminar(null)}
        onConfirmar={confirmarEliminar}
        titulo="¿Eliminar documento?"
        descripcion="Se quitará el archivo cargado y el requerimiento volverá a Por subir."
        etiqueta="Eliminar"
        peligro
        icono={<Trash2 />}
        cargando={eliminando}
        elemento={eliminar && `${nombreDoc(eliminar)} · ${e.nombre}`}
      />
    </>
  );
}

// useTabla solo pagina: los renglones se pintan a mano (llevan versiones debajo).
const COLS = [{ id: "doc" }];
