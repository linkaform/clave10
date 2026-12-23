"use client";
// ME-08 · Alta y edición de activo: foto con IA (JPG o PNG ≤ 10 MB) que completa nombre,
// tipo, marca y modelo; obligatorios nombre, tipo, costo y área; inventario Único/Stock
// solo en Herramienta; vehículos con tipo → marca → modelo en cascada, series y lecturas.
// Al editar, "Asignado a" es obligatorio. Diseño: plataforma.dc.html, avfOpen (~3725–3778).
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, Sparkles } from "lucide-react";
import { AnalizandoIA, Campo, Entrada, Modal, Selector, SelectorFecha, avisar } from "@/components/contratistas/ui";
import { AnilloProgreso } from "@/components/contratistas/uploader/Progreso";
import { subirArchivo } from "@/services/contratistas/analisis";
import { analizarFotoActivo, createActivo, getOpcionesActivo, listEmpleados, updateActivo } from "@/services/contratistas";
import type { Activo, ActivoInput, AnalisisFotoActivo, Archivo, ClaseActivo, InventarioActivo } from "@/types/contratistas";
import { CLASES, INVENTARIOS } from "./activos";

const MAX_MB = 10;

interface Form {
  foto: Archivo | null;
  nombre: string;
  clase: ClaseActivo | null;
  costo: string;
  ubicacion: string | null;
  area: string | null;
  inventario: InventarioActivo;
  cantidad: string;
  marca: string;
  modelo: string;
  adquisicion: string;
  ultimo_mantenimiento: string;
  asignado_id: string | null;
  tipo_vehiculo: string | null;
  serie_chasis: string;
  serie_motor1: string;
  serie_motor2: string;
  km: string; km_fecha: string;
  horas: string; horas_fecha: string;
}

const vacio = (): Form => ({
  foto: null, nombre: "", clase: null, costo: "", ubicacion: null, area: null, inventario: "Único", cantidad: "", marca: "", modelo: "",
  adquisicion: "", ultimo_mantenimiento: "", asignado_id: null, tipo_vehiculo: null, serie_chasis: "", serie_motor1: "", serie_motor2: "",
  km: "", km_fecha: "", horas: "", horas_fecha: "",
});

const desdeActivo = (a: Activo): Form => ({
  foto: a.foto, nombre: a.nombre, clase: a.clase, costo: a.costo != null ? String(a.costo) : "", ubicacion: a.ubicacion, area: a.area,
  inventario: a.inventario, cantidad: a.cantidad != null ? String(a.cantidad) : "", marca: a.marca ?? "", modelo: a.modelo ?? "",
  adquisicion: a.adquisicion ?? "", ultimo_mantenimiento: a.ultimo_mantenimiento ?? "", asignado_id: a.asignado?.id ?? null,
  tipo_vehiculo: a.vehiculo?.tipo ?? null, serie_chasis: a.vehiculo?.serie_chasis ?? "", serie_motor1: a.vehiculo?.serie_motor1 ?? "",
  serie_motor2: a.vehiculo?.serie_motor2 ?? "",
  km: a.vehiculo?.kilometraje.valor != null ? String(a.vehiculo.kilometraje.valor) : "", km_fecha: a.vehiculo?.kilometraje.fecha ?? "",
  horas: a.vehiculo?.horometro.valor != null ? String(a.vehiculo.horometro.valor) : "", horas_fecha: a.vehiculo?.horometro.fecha ?? "",
});

const num = (s: string) => (s.trim() === "" ? null : Number(s));

export function ModalActivo({
  abierto, activo, onCerrar, onGuardado,
}: { abierto: boolean; activo?: Activo; onCerrar: () => void; onGuardado: () => void }) {
  const editando = !!activo;
  const [f, setF] = useState<Form>(vacio);
  const [ia, setIa] = useState<AnalisisFotoActivo | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  /** null: no está subiendo; número: % de la subida; "ia": la IA está leyendo la foto. */
  const [progreso, setProgreso] = useState<number | "ia" | null>(null);
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const opcQ = useQuery({ queryKey: ["contratistas", "activos", "opciones"], queryFn: getOpcionesActivo, enabled: abierto });
  const empQ = useQuery({ queryKey: ["contratistas", "empleados", "activos"], queryFn: () => listEmpleados({ estatus: "Activo", limit: 1000 }), enabled: abierto });

  useEffect(() => {
    if (!abierto) return;
    setF(activo ? desdeActivo(activo) : vacio());
    setIa(null); setIntento(false);
  }, [abierto, activo]);

  const p = (cambios: Partial<Form>) => setF((x) => ({ ...x, ...cambios }));
  const opc = opcQ.data;
  const areas = opc?.ubicaciones.find((u) => u.ubicacion === f.ubicacion)?.areas ?? [];
  const tipoVeh = opc?.vehiculos.find((t) => t.tipo === f.tipo_vehiculo);
  const modelos = tipoVeh?.marcas.find((m) => m.marca === f.marca)?.modelos ?? [];
  const esVehiculo = f.clase === "Vehículo";
  const conInventario = f.clase === "Herramienta";
  const empleados = useMemo(() => (empQ.data?.items ?? []).map((e) => ({ valor: e.id, etiqueta: e.nombre })), [empQ.data]);

  const marcaIA = (k: keyof AnalisisFotoActivo["campos"]) => (ia?.campos[k] ? <MarcaIA conf={ia.campos[k]!.confianza} /> : null);

  const subirFoto = async (file: File) => {
    if (!/\.(jpe?g|png)$/i.test(file.name)) return avisar("No se pudo subir: la foto debe ser JPG o PNG");
    if (file.size > MAX_MB * 1024 * 1024) return avisar(`No se pudo subir: la foto pesa más de ${MAX_MB} MB`);
    setSubiendo(true);
    setProgreso(0);
    try {
      const a = await subirArchivo(file, setProgreso, new AbortController().signal);
      const foto = { name: a.name, file_url: a.file_url };
      p({ foto });
      setProgreso("ia");
      try {
        const r = await analizarFotoActivo(foto);
        setIa(r);
        const c = r.campos;
        setF((x) => ({
          ...x,
          nombre: c.nombre?.valor ?? x.nombre,
          clase: (c.clase?.valor as ClaseActivo) ?? x.clase,
          marca: c.marca?.valor ?? x.marca,
          modelo: c.modelo?.valor ?? x.modelo,
          tipo_vehiculo: c.tipo_vehiculo?.valor ?? x.tipo_vehiculo,
        }));
      } catch {
        setIa(null); // se captura a mano
      }
    } catch (e) {
      avisar(`No se pudo subir la foto: ${(e as Error).message}`);
    } finally {
      setSubiendo(false);
      setProgreso(null);
    }
  };

  const err = {
    foto: intento && !f.foto && !editando ? "Sube la foto del activo" : null,
    nombre: intento && !f.nombre.trim() ? "Escribe el nombre" : null,
    clase: intento && !f.clase ? "Selecciona el tipo" : null,
    costo: intento && !(Number(f.costo) >= 0 && f.costo.trim() !== "") ? "Escribe el costo" : null,
    ubicacion: intento && !f.ubicacion ? "Selecciona una ubicación" : null,
    area: intento && !f.area ? "Selecciona un área" : null,
    cantidad: intento && conInventario && f.inventario === "Stock" && !(Number(f.cantidad) > 0) ? "La cantidad debe ser mayor a 0" : null,
    asignado: intento && editando && !f.asignado_id ? "Selecciona a quién se asigna" : null,
  };

  const guardar = async () => {
    setIntento(true);
    if (Object.entries(err).some(([, v]) => v) || !f.nombre.trim() || !f.clase || !f.ubicacion || !f.area || f.costo.trim() === ""
      || (!editando && !f.foto) || (editando && !f.asignado_id)
      || (conInventario && f.inventario === "Stock" && !(Number(f.cantidad) > 0))) return;
    const inventario = conInventario ? f.inventario : "Único";
    const datos: ActivoInput = {
      nombre: f.nombre.trim(), clase: f.clase, costo: Number(f.costo), ubicacion: f.ubicacion, area: f.area, foto: f.foto!,
      inventario, cantidad: inventario === "Stock" ? Number(f.cantidad) : undefined,
      marca: f.marca.trim() || null, modelo: f.modelo.trim() || null,
      adquisicion: f.adquisicion || null, ultimo_mantenimiento: f.ultimo_mantenimiento || null,
      ...(editando ? { asignado_id: f.asignado_id } : {}),
      ...(esVehiculo ? {
        vehiculo: {
          tipo: f.tipo_vehiculo, marca: f.marca || undefined, modelo: f.modelo || undefined,
          serie_chasis: f.serie_chasis || null, serie_motor1: f.serie_motor1 || null, serie_motor2: f.serie_motor1 ? f.serie_motor2 || null : null,
          kilometraje: { valor: num(f.km), fecha: f.km_fecha || null },
          horometro: { valor: num(f.horas), fecha: f.horas_fecha || null },
        },
      } : {}),
      ...(ia ? { lectura_ia: ia as unknown as Record<string, unknown> } : {}),
    };
    setGuardando(true);
    try {
      if (editando) await updateActivo(activo!.id, datos);
      else await createActivo(datos);
      avisar(editando ? "Se guardaron los cambios del activo" : "Se dio de alta el activo");
      onGuardado();
      onCerrar();
    } catch (e) {
      avisar(`No se pudo guardar el activo: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={editando ? "Editar activo" : "Nuevo activo"} ancho={560}
      onGuardar={guardar} etiquetaGuardar={editando ? "Guardar Cambios" : "Dar de Alta"} guardando={guardando}>
      <Campo etiqueta="Foto del activo" obligatorio={!editando} error={err.foto}>
        <button type="button" onClick={() => input.current?.click()} disabled={subiendo}
          className={`flex h-40 w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-c10-sunken transition-colors hover:border-c10-acc ${err.foto ? "border-red-400" : "border-c10-line"}`}>
          {subiendo ? (
            progreso === "ia" ? (
              <AnalizandoIA pasos={["Identificando el activo", "Leyendo marca y modelo"]} className="w-[260px] text-left" />
            ) : (
              <span className="flex flex-col items-center gap-2 text-sm text-c10-meta"><AnilloProgreso pct={progreso ?? 0} tamano={56} grosor={5} />Subiendo foto</span>
            )
          ) : f.foto ? (
            <img src={f.foto.file_url} alt="" className="size-full object-contain" /> // eslint-disable-line @next/next/no-img-element
          ) : (
            <span className="flex flex-col items-center gap-1.5 text-sm text-c10-meta"><Camera className="size-6 text-c10-acc" aria-hidden />Sube una foto (JPG o PNG, máx. {MAX_MB} MB)</span>
          )}
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png" className="hidden"
          onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) subirFoto(x); }} />
      </Campo>
      {ia && (
        <p className="m-0 flex items-center gap-1.5 rounded-lg bg-c10-acc-l px-3 py-2 text-xs text-c10-acc-h">
          <Sparkles className="size-3.5 shrink-0" aria-hidden />
          {ia.identificado ? `Identificado como ${ia.identificado}.` : "No se identificó el activo."}
          {!ia.modelo_detectado && " No se distingue el modelo: captúralo manualmente."}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta={<>Nombre {marcaIA("nombre")}</>} obligatorio error={err.nombre}>
          <Entrada value={f.nombre} invalido={!!err.nombre} onChange={(e) => p({ nombre: e.target.value })} />
        </Campo>
        <Campo etiqueta={<>Tipo {marcaIA("clase")}</>} obligatorio error={err.clase}>
          <Selector valor={f.clase} invalido={!!err.clase} onCambio={(c) => p({ clase: c, inventario: c === "Herramienta" ? f.inventario : "Único" })}
            opciones={CLASES.map((c) => ({ valor: c, etiqueta: c }))} />
        </Campo>
        <Campo etiqueta="Costo" obligatorio error={err.costo}>
          <Entrada type="number" min={0} step="0.01" value={f.costo} invalido={!!err.costo} onChange={(e) => p({ costo: e.target.value })} />
        </Campo>
        {conInventario && (
          <Campo etiqueta="Inventario">
            <Selector valor={f.inventario} onCambio={(i) => p({ inventario: i })} opciones={INVENTARIOS.map((i) => ({ valor: i, etiqueta: i }))} />
          </Campo>
        )}
        {conInventario && f.inventario === "Stock" && (
          <Campo etiqueta="Cantidad en existencia" obligatorio error={err.cantidad} ayuda="Piezas">
            <Entrada type="number" min={1} value={f.cantidad} invalido={!!err.cantidad} onChange={(e) => p({ cantidad: e.target.value })} />
          </Campo>
        )}
        <Campo etiqueta="Ubicación" obligatorio error={err.ubicacion}>
          <Selector valor={f.ubicacion} invalido={!!err.ubicacion} onCambio={(u) => p({ ubicacion: u, area: null })}
            opciones={(opc?.ubicaciones ?? []).map((u) => ({ valor: u.ubicacion, etiqueta: u.ubicacion }))} />
        </Campo>
        <Campo etiqueta="Área" obligatorio error={err.area}>
          <Selector valor={f.area} invalido={!!err.area} deshabilitado={!f.ubicacion} placeholder="Selecciona un área" onCambio={(a) => p({ area: a })}
            opciones={areas.map((a) => ({ valor: a, etiqueta: a }))} />
        </Campo>
        {esVehiculo ? (
          <>
            <Campo etiqueta={<>Tipo de vehículo {marcaIA("tipo_vehiculo")}</>}>
              <Selector valor={f.tipo_vehiculo} onCambio={(t) => p({ tipo_vehiculo: t, marca: "", modelo: "" })}
                opciones={(opc?.vehiculos ?? []).map((t) => ({ valor: t.tipo, etiqueta: t.tipo }))} />
            </Campo>
            <Campo etiqueta={<>Marca {marcaIA("marca")}</>}>
              <Selector valor={f.marca || null} deshabilitado={!tipoVeh} onCambio={(m) => p({ marca: m, modelo: "" })}
                opciones={(tipoVeh?.marcas ?? []).map((m) => ({ valor: m.marca, etiqueta: m.marca }))} />
            </Campo>
            <Campo etiqueta={<>Modelo {marcaIA("modelo")}</>}>
              <Selector valor={f.modelo || null} deshabilitado={!modelos.length} onCambio={(m) => p({ modelo: m })}
                opciones={modelos.map((m) => ({ valor: m, etiqueta: m }))} />
            </Campo>
            <Campo etiqueta="Serie de chasis"><Entrada value={f.serie_chasis} onChange={(e) => p({ serie_chasis: e.target.value })} /></Campo>
            <Campo etiqueta="Serie de motor 1"><Entrada value={f.serie_motor1} onChange={(e) => p({ serie_motor1: e.target.value })} /></Campo>
            {f.serie_motor1.trim() && <Campo etiqueta="Serie de motor 2"><Entrada value={f.serie_motor2} onChange={(e) => p({ serie_motor2: e.target.value })} /></Campo>}
            <Campo etiqueta="Kilometraje"><Entrada type="number" min={0} value={f.km} onChange={(e) => p({ km: e.target.value })} /></Campo>
            <Campo etiqueta="Fecha del kilometraje"><SelectorFecha valor={f.km_fecha} onCambio={(v) => p({ km_fecha: v })} /></Campo>
            <Campo etiqueta="Horómetro"><Entrada type="number" min={0} value={f.horas} onChange={(e) => p({ horas: e.target.value })} /></Campo>
            <Campo etiqueta="Fecha del horómetro"><SelectorFecha valor={f.horas_fecha} onCambio={(v) => p({ horas_fecha: v })} /></Campo>
          </>
        ) : (
          <>
            <Campo etiqueta={<>Marca {marcaIA("marca")}</>}><Entrada value={f.marca} onChange={(e) => p({ marca: e.target.value })} /></Campo>
            <Campo etiqueta={<>Modelo {marcaIA("modelo")}</>}><Entrada value={f.modelo} onChange={(e) => p({ modelo: e.target.value })} /></Campo>
          </>
        )}
        <Campo etiqueta="Fecha de adquisición"><SelectorFecha valor={f.adquisicion} onCambio={(v) => p({ adquisicion: v })} /></Campo>
        <Campo etiqueta="Último mantenimiento"><SelectorFecha valor={f.ultimo_mantenimiento} onCambio={(v) => p({ ultimo_mantenimiento: v })} /></Campo>
        {editando && (
          <Campo etiqueta="Asignado a" obligatorio error={err.asignado}>
            <Selector valor={f.asignado_id} invalido={!!err.asignado} placeholder="Selecciona a quién se asigna" onCambio={(id) => p({ asignado_id: id })} opciones={empleados} />
          </Campo>
        )}
      </div>
    </Modal>
  );
}

function MarcaIA({ conf }: { conf: number }) {
  return (
    <span title={`Leído con IA (${conf}% de confianza)`}
      className="ml-1 inline-flex h-[18px] items-center gap-1 rounded-full bg-c10-acc-l px-2 align-middle text-[11px] font-semibold normal-case text-c10-acc-h">
      <Sparkles className="size-3" aria-hidden />IA
    </span>
  );
}
