"use client";
// ME-08 · Panel de detalle del activo: estado Activo/Inactivo con confirmación,
// Generales, Mantenimientos (historial, agregar, cambiar estatus, editar, eliminar) y
// Concesiones (préstamos del módulo Concesiones). Diseño: plataforma.dc.html,
// avPOpen (~3658–3724) y avEvVals (~8015).
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ExternalLink, Paperclip, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import {
  AreaTexto, Boton, BotonIcono, Campo, ChipEstado, ChipFolio, ChipPrioridad, Interruptor, Modal, ModalConfirmar, Selector, SelectorFecha, avisar,
} from "@/components/contratistas/ui";
import { Dato, Datos, PanelDetalle, TarjetaPanel } from "@/components/contratistas/panel";
import { fmtFecha, fmtFechaHora } from "@/components/contratistas/documento/formato";
import {
  changeEstadoActivo, changeStatusMantenimiento, deleteMantenimiento, getActivo, listConcesionesActivo, listEmpleados, listMantenimientos,
  saveMantenimiento,
} from "@/services/contratistas";
import type { Activo, Archivo, EstatusMantenimiento, Mantenimiento, PrioridadMantenimiento } from "@/types/contratistas";
import { subirArchivo } from "@/services/contratistas/analisis";
import { EvidenciasSancion } from "@/components/contratistas/empleados/EvidenciasSancion";
import { fmtMb, limiteDe } from "@/components/contratistas/empleados/sancionesEmpleado";
import { CLAVE_ACTIVOS, ESTATUS_MANT, PRIORIDADES, TONO_MANT, disponibilidad, fmtCosto, fmtLectura, inventarioTexto } from "./activos";

const TABS = [{ k: "generales", etiqueta: "Generales" }, { k: "mantenimientos", etiqueta: "Mantenimientos" }, { k: "concesiones", etiqueta: "Concesiones" }];

export function PanelActivo({
  id, enTabla, editable, onCerrar, onEditar, onEliminar, onCambio,
}: {
  id: string | null;
  enTabla?: boolean;
  editable: boolean;
  onCerrar: () => void;
  onEditar: (a: Activo) => void;
  onEliminar: (a: Activo) => void;
  onCambio: () => void;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState("generales");
  const [confirmarEstado, setConfirmarEstado] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const aQ = useQuery({ queryKey: [...CLAVE_ACTIVOS, "activo", id], queryFn: () => getActivo(id!), enabled: !!id });
  const mQ = useQuery({ queryKey: [...CLAVE_ACTIVOS, "mantenimientos", id], queryFn: () => listMantenimientos(id!), enabled: !!id });
  const cQ = useQuery({ queryKey: [...CLAVE_ACTIVOS, "concesiones", id], queryFn: () => listConcesionesActivo(id!), enabled: !!id && tab === "concesiones" });
  const a = aQ.data;
  const activo = a?.estado === "Activo";

  const refrescar = () => { qc.invalidateQueries({ queryKey: CLAVE_ACTIVOS }); onCambio(); };
  const cambiarEstado = async () => {
    if (!a) return;
    setCambiando(true);
    try {
      await changeEstadoActivo(a.id, activo ? "Inactivo" : "Activo");
      avisar(activo ? "El activo quedó inactivo" : "El activo volvió a operación");
      setConfirmarEstado(false);
      refrescar();
    } catch (e) {
      avisar(`No se pudo cambiar el estado: ${(e as Error).message}`);
    } finally {
      setCambiando(false);
    }
  };

  const tabs = TABS.map((t) => (t.k === "mantenimientos" ? { ...t, cuenta: mQ.data?.length } : t));

  return (
    <>
      <PanelDetalle
        abierto={!!id} onCerrar={() => { setTab("generales"); onCerrar(); }} etiqueta="Detalle del activo" enTabla={enTabla}
        titulo={a?.nombre ?? "Activo"} cargando={aQ.isLoading} soloLectura={!editable}
        chips={a && <><ChipFolio folio={a.folio} /><ChipEstado texto={a.estado === "Inactivo" ? "Inactivo" : disponibilidad(a)} tono={a.estado === "Inactivo" ? "neutral" : a.disponible ? "success" : "warning"} /></>}
        acciones={a && (
          <>
            <BotonIcono titulo="Editar" icono={<Pencil />} onClick={() => onEditar(a)} />
            <BotonIcono titulo="Eliminar" icono={<Trash2 />} peligro onClick={() => onEliminar(a)} />
          </>
        )}
        tabs={tabs} tab={tab} onTab={setTab}
      >
        {a && tab === "generales" && (
          <>
            {editable && (
              <TarjetaPanel>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex flex-col">
                    <span className="text-sm font-semibold text-c10-title">Estado: {a.estado}</span>
                    <span className="text-xs text-c10-meta">{activo ? "En operación." : "Fuera de operación: no disponible y no se puede asignar."}</span>
                  </span>
                  <Interruptor valor={activo} onCambio={() => setConfirmarEstado(true)} etiqueta="Activo" />
                </div>
              </TarjetaPanel>
            )}
            {a.foto && (
              <div className="h-48 overflow-hidden rounded-xl bg-c10-sunken shadow-[0_0_0_1px_var(--c10-line-card)]">
                <img src={a.foto.file_url} alt="" className="size-full object-contain" /> {/* eslint-disable-line @next/next/no-img-element */}
              </div>
            )}
            <TarjetaPanel titulo="Generales">
              <Datos>
                <Dato nombre="Tipo">{a.clase}</Dato>
                <Dato nombre="Marca">{a.marca}</Dato>
                <Dato nombre="Modelo">{a.modelo}</Dato>
                <Dato nombre="Inventario">{inventarioTexto(a)}</Dato>
                <Dato nombre="Adquisición">{fmtFecha(a.adquisicion) || undefined}</Dato>
                <Dato nombre="Costo">{fmtCosto(a.costo)}</Dato>
              </Datos>
            </TarjetaPanel>
            <TarjetaPanel titulo="Ubicación">
              <Datos>
                <Dato nombre="Ubicación">{a.ubicacion}</Dato>
                <Dato nombre="Área">{a.area}</Dato>
                <Dato nombre="Asignado a">{a.asignado?.nombre ?? "Sin asignar"}</Dato>
                <Dato nombre="Último mantenimiento">{fmtFecha(a.ultimo_mantenimiento) || undefined}</Dato>
              </Datos>
            </TarjetaPanel>
            {a.vehiculo && (
              <TarjetaPanel titulo="Vehículo">
                <Datos>
                  <Dato nombre="Tipo de vehículo">{a.vehiculo.tipo}</Dato>
                  <Dato nombre="Serie de chasis">{a.vehiculo.serie_chasis}</Dato>
                  <Dato nombre="Serie de motor 1">{a.vehiculo.serie_motor1}</Dato>
                  {a.vehiculo.serie_motor2 && <Dato nombre="Serie de motor 2">{a.vehiculo.serie_motor2}</Dato>}
                  <Dato nombre="Kilometraje">{lecturaCon(fmtLectura(a.vehiculo.kilometraje.valor, "km"), a.vehiculo.kilometraje.fecha)}</Dato>
                  <Dato nombre="Horómetro">{lecturaCon(fmtLectura(a.vehiculo.horometro.valor, "h"), a.vehiculo.horometro.fecha)}</Dato>
                </Datos>
              </TarjetaPanel>
            )}
          </>
        )}
        {a && tab === "mantenimientos" && (
          <Mantenimientos activo={a} lista={mQ.data ?? []} cargando={mQ.isLoading} editable={editable} onCambio={refrescar} />
        )}
        {a && tab === "concesiones" && (
          <TarjetaPanel titulo="Concesiones">
            {cQ.isLoading ? <span className="text-sm text-c10-meta">Cargando…</span> : !cQ.data?.length ? (
              <span className="text-sm text-c10-faint">Este activo no tiene préstamos.</span>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {cQ.data.map((c) => (
                  <li key={c.id} className="flex flex-col gap-1 rounded-lg bg-c10-panel px-3 py-2.5">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-c10-title">{c.persona}</span>
                      <ChipEstado texto={c.estatus} tono={c.estatus === "Completo" ? "success" : c.estatus === "En préstamo" ? "info" : "danger"} />
                    </span>
                    <span className="text-xs tabular-nums text-c10-meta">
                      {c.folio} · {c.piezas} {c.piezas === 1 ? "pieza" : "piezas"} · {fmtFecha(c.fecha)}{c.devolucion ? ` → ${fmtFecha(c.devolucion)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <a href="/articulos?tab=articulos_concesionados" className="inline-flex items-center gap-1 text-sm font-medium text-c10-acc hover:underline">
              Ver en Concesiones<ExternalLink className="size-3.5" aria-hidden />
            </a>
          </TarjetaPanel>
        )}
      </PanelDetalle>

      <ModalConfirmar
        abierto={confirmarEstado} onCancelar={() => !cambiando && setConfirmarEstado(false)} onConfirmar={cambiarEstado} cargando={cambiando}
        titulo={activo ? "¿Poner el activo como inactivo?" : "¿Regresar el activo a operación?"}
        descripcion={activo ? "Quedará fuera de operación, como no disponible, y no se podrá asignar." : "Volverá a estar disponible para asignarse."}
        etiqueta={activo ? "Desactivar" : "Activar"} peligro={activo} elemento={a ? `${a.folio} · ${a.nombre}` : undefined}
      />
    </>
  );
}

const lecturaCon = (valor: string | null, fecha: string | null) => (valor ? `${valor}${fecha ? ` · ${fmtFecha(fecha)}` : ""}` : undefined);

/* ---------- Mantenimientos ---------- */

function Mantenimientos({
  activo, lista, cargando, editable, onCambio,
}: { activo: Activo; lista: Mantenimiento[]; cargando: boolean; editable: boolean; onCambio: () => void }) {
  const [editor, setEditor] = useState<{ m?: Mantenimiento } | null>(null);
  const [estatus, setEstatus] = useState<Mantenimiento | null>(null);
  const [eliminar, setEliminar] = useState<Mantenimiento | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);

  const borrar = async () => {
    if (!eliminar) return;
    setEliminando(true);
    try {
      await deleteMantenimiento(eliminar.id);
      avisar("Se eliminó el mantenimiento");
      setEliminar(null);
      onCambio();
    } catch (e) {
      avisar(`No se pudo eliminar el mantenimiento: ${(e as Error).message}`);
    } finally {
      setEliminando(false);
    }
  };

  return (
    <TarjetaPanel titulo={
      <span className="flex items-center justify-between gap-2">
        Mantenimientos
        {editable && <Boton tam="sm" variante="contorno" icono={<Plus />} disabled={activo.estado === "Inactivo"}
          title={activo.estado === "Inactivo" ? "Un activo inactivo no se puede asignar" : undefined} onClick={() => setEditor({})}>Agregar</Boton>}
      </span>
    }>
      {cargando ? <span className="text-sm text-c10-meta">Cargando…</span> : !lista.length ? (
        <span className="text-sm text-c10-faint">Sin mantenimientos.</span>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {lista.map((m) => {
            const desplegado = abierto === m.id;
            return (
              <li key={m.id} className="flex flex-col gap-2 rounded-lg bg-c10-panel px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setAbierto(desplegado ? null : m.id)} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-c10-title">{m.folio}</span>
                      <ChipEstado texto={m.estatus} tono={TONO_MANT[m.estatus]} />
                      <ChipPrioridad prioridad={m.prioridad} />
                      <ChevronDown className={`size-4 text-c10-meta transition-transform ${desplegado ? "rotate-180" : ""}`} aria-hidden />
                    </span>
                    <span className="text-xs text-c10-meta">
                      {m.asignado.nombre}{m.fecha_limite ? ` · límite ${fmtFecha(m.fecha_limite)}` : ""}
                    </span>
                    {m.descripcion && <span className="text-xs text-c10-secondary">{m.descripcion}</span>}
                  </button>
                  {editable && m.estatus !== "Cerrada" && (
                    <span className="flex shrink-0 gap-1">
                      <BotonIcono titulo="Cambiar estatus" icono={<RefreshCw />} onClick={() => setEstatus(m)} />
                      <BotonIcono titulo="Editar" icono={<Pencil />} onClick={() => setEditor({ m })} />
                      <BotonIcono titulo="Eliminar" icono={<Trash2 />} peligro onClick={() => setEliminar(m)} />
                    </span>
                  )}
                </div>
                {desplegado && (
                  <ol className="m-0 flex list-none flex-col gap-2 border-l-2 border-c10-line p-0 pl-3">
                    {m.historial.map((h, i) => (
                      <li key={i} className="flex flex-col gap-0.5">
                        <span className="text-xs font-medium text-c10-title">{h.estatus || "Comentario"} · <span className="font-normal text-c10-meta">{h.autor} · {fmtFechaHora(h.fecha)}</span></span>
                        {h.comentario && <span className="text-xs text-c10-secondary">{h.comentario}</span>}
                        <EvidenciasSancion evidencias={h.evidencias} className="pt-1" />
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ModalMantenimiento abierto={!!editor} activo={activo} mantenimiento={editor?.m} onCerrar={() => setEditor(null)} onGuardado={onCambio} />
      <ModalEstatus mantenimiento={estatus} onCerrar={() => setEstatus(null)} onGuardado={onCambio} />
      <ModalConfirmar
        abierto={!!eliminar} onCancelar={() => !eliminando && setEliminar(null)} onConfirmar={borrar} cargando={eliminando}
        titulo="¿Eliminar mantenimiento?" etiqueta="Eliminar" peligro descripcion="Se borra con su historial."
        elemento={eliminar ? `${eliminar.folio} · ${eliminar.asignado.nombre}` : undefined}
      />
    </TarjetaPanel>
  );
}

function ModalMantenimiento({
  abierto, activo, mantenimiento: m, onCerrar, onGuardado,
}: { abierto: boolean; activo: Activo; mantenimiento?: Mantenimiento; onCerrar: () => void; onGuardado: () => void }) {
  const empQ = useQuery({ queryKey: ["contratistas", "empleados", "activos"], queryFn: () => listEmpleados({ estatus: "Activo", limit: 1000 }), enabled: abierto });
  const [asignado, setAsignado] = useState<string | null>(null);
  const [prioridad, setPrioridad] = useState<PrioridadMantenimiento>("Media");
  const [limite, setLimite] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [comentario, setComentario] = useState("");
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [inicial, setInicial] = useState<string | null>(null);
  const clave = abierto ? (m?.id ?? "nuevo") : null;
  if (clave !== inicial) {
    setInicial(clave);
    setAsignado(m?.asignado.id ?? null); setPrioridad(m?.prioridad ?? "Media"); setLimite(m?.fecha_limite ?? "");
    setDescripcion(m?.descripcion ?? ""); setComentario(""); setIntento(false);
  }
  const empleados = (empQ.data?.items ?? []).map((e) => ({ valor: e.id, etiqueta: e.nombre }));

  const guardar = async () => {
    setIntento(true);
    if (!asignado || !limite) return;
    setGuardando(true);
    try {
      const r = await saveMantenimiento(
        m ? { asignado_id: asignado, prioridad, fecha_limite: limite, descripcion }
          : { activo_id: activo.id, asignado_id: asignado, prioridad, fecha_limite: limite, descripcion, comentario },
        m?.id,
      );
      avisar(m ? "Se guardaron los cambios del mantenimiento" : `Se programó el mantenimiento y se asignó a ${r.asignado.nombre}`);
      onGuardado();
      onCerrar();
    } catch (e) {
      avisar(`No se pudo guardar el mantenimiento: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={m ? `Editar ${m.folio}` : "Agregar mantenimiento"} descripcion={activo.nombre} ancho={500}
      onGuardar={guardar} etiquetaGuardar={m ? "Guardar Cambios" : "Programar"} guardando={guardando}>
      <Campo etiqueta="Asignado a" obligatorio error={intento && !asignado ? "Selecciona a quién se asigna" : null}>
        <Selector valor={asignado} invalido={intento && !asignado} placeholder="Selecciona a quién se asigna" onCambio={setAsignado} opciones={empleados} />
      </Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Prioridad" obligatorio>
          <Selector valor={prioridad} onCambio={setPrioridad} opciones={PRIORIDADES.map((x) => ({ valor: x, etiqueta: x }))} />
        </Campo>
        <Campo etiqueta="Fecha límite" obligatorio error={intento && !limite ? "La fecha límite es obligatoria" : null}>
          <SelectorFecha valor={limite} invalido={intento && !limite} onCambio={setLimite} />
        </Campo>
      </div>
      <Campo etiqueta="Descripción">
        <AreaTexto value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Qué hay que revisar o reparar" />
      </Campo>
      {!m && (
        <Campo etiqueta="Comentario">
          <AreaTexto value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Primer comentario del historial" />
        </Campo>
      )}
    </Modal>
  );
}

function ModalEstatus({ mantenimiento: m, onCerrar, onGuardado }: { mantenimiento: Mantenimiento | null; onCerrar: () => void; onGuardado: () => void }) {
  const [estatus, setEstatus] = useState<EstatusMantenimiento | null>(null);
  const [comentario, setComentario] = useState("");
  const [evidencias, setEvidencias] = useState<Archivo[]>([]);
  const [subiendo, setSubiendo] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  // Cuenta las veces que se abre o se cierra: lo que se subía para otra apertura se descarta.
  const apertura = useRef(0);
  useEffect(() => { apertura.current += 1; setSubiendo(0); }, [m?.id]);
  const [guardando, setGuardando] = useState(false);
  const [inicial, setInicial] = useState<string | null>(null);
  if ((m?.id ?? null) !== inicial) {
    setInicial(m?.id ?? null);
    setEstatus(m ? (m.estatus === "Abierta" ? "En proceso" : "Cerrada") : null);
    setComentario("");
    setEvidencias([]);
  }
  const agregar = async (files: File[]) => {
    const ok = files.filter((f) => f.size <= limiteDe(f));
    if (ok.length < files.length) avisar("No se agregaron los archivos que superan el límite (videos 500 MB, otros 50 MB)");
    if (!ok.length) return;
    const de = apertura.current;
    setSubiendo((n) => n + ok.length);
    const res = await Promise.allSettled(ok.map((f) => subirArchivo(f, () => {}, new AbortController().signal)));
    if (de !== apertura.current) return;
    setSubiendo((n) => n - ok.length);
    setEvidencias((x) => [...x, ...res.flatMap((r) => (r.status === "fulfilled" ? [{ name: r.value.name, file_url: r.value.file_url, size: r.value.size }] : []))]);
    const fallas = res.filter((r) => r.status === "rejected").length;
    if (fallas) avisar(fallas === 1 ? "No se pudo subir un archivo" : `No se pudieron subir ${fallas} archivos`);
  };
  const guardar = async () => {
    if (!m || !estatus) return;
    if (subiendo) { avisar("Espera a que terminen de subir las evidencias", "info"); return; }
    setGuardando(true);
    try {
      await changeStatusMantenimiento(m.id, estatus, comentario.trim(), evidencias);
      avisar(`El mantenimiento quedó ${estatus === "Cerrada" ? "cerrado" : estatus.toLowerCase()}`);
      onGuardado();
      onCerrar();
    } catch (e) {
      avisar(`No se pudo cambiar el estatus: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  };
  return (
    <Modal abierto={!!m} onCerrar={onCerrar} titulo="Cambiar estatus" descripcion={m ? `${m.folio} · ${m.activo.nombre}` : undefined} ancho={460}
      onGuardar={guardar} etiquetaGuardar="Guardar" guardando={guardando}>
      <Campo etiqueta="Estatus" obligatorio>
        <Selector valor={estatus} onCambio={setEstatus} opciones={ESTATUS_MANT.filter((x) => x !== m?.estatus).map((x) => ({ valor: x, etiqueta: x }))} />
      </Campo>
      <Campo etiqueta="Comentario">
        <AreaTexto value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Qué se hizo" />
      </Campo>
      <Campo etiqueta="Evidencias">
        <div className="flex flex-col gap-2">
          {evidencias.map((a, i) => (
            <span key={`${a.file_url}-${i}`} className="flex items-center gap-2 rounded-lg bg-c10-sunken py-1 pl-3 pr-1 text-[13px] text-c10-title">
              <span className="min-w-0 flex-1 truncate">{a.name}</span>
              <span className="shrink-0 text-xs text-c10-meta">{fmtMb(a.size)}</span>
              <BotonIcono titulo="Quitar evidencia" sinFondo icono={<X />} onClick={() => setEvidencias((x) => x.filter((_, k) => k !== i))} />
            </span>
          ))}
          <Boton type="button" tam="sm" variante="contorno" icono={<Paperclip />} disabled={subiendo > 0} onClick={() => input.current?.click()} className="self-start">
            {subiendo > 0 ? "Subiendo…" : "Agregar Evidencia"}
          </Boton>
          <input
            ref={input} type="file" multiple accept="image/*,video/*,.pdf" className="hidden"
            onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ""; void agregar(fs); }}
          />
        </div>
      </Campo>
      {estatus === "Cerrada" && <p className="m-0 text-xs text-c10-meta">Al cerrar se actualiza el último mantenimiento del activo.</p>}
    </Modal>
  );
}
