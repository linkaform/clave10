"use client";
// ME-04 · Detalle del empleado en Mi empresa: panel lateral (F0-07) con foto, nombre
// editable, usuario e ID de cuenta, y las pestañas Generales, Centros, Documentos y
// Configuraciones. Contratos y Sanciones son de ME-05; Sesiones no tiene tarea.
// Ficha: lkf-claude, contratistas_me04_empleado_detalle.md. Diseño: plataforma.dc.html,
// edEOpen (~3906–3927) y emplVals (~8187–8370).
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AtSign, Camera, Loader2, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BotonIcono, ChipEstado, ChipFolio, avisar } from "@/components/contratistas/ui";
import { PanelDetalle } from "@/components/contratistas/panel";
import { colorAvatar, iniciales } from "@/components/contratistas/documento/formato";
import {
  changeStatusEmpleado, getCentrosEmpleado, getEmpleado, levantarVetoEmpleado, listContratosEmpleado, listDocumentosEmpleado, listSanciones,
  restaurarPasswordEmpleado, updateEmpleado,
  updatePreferenciasEmpleado, vetarEmpleado,
} from "@/services/contratistas";
import { subirArchivo } from "@/services/contratistas/analisis";
import type { EmpleadoContratista, EmpleadoInput } from "@/types/contratistas";
import { CentrosEmpleado } from "./CentrosEmpleado";
import { ContratosEmpleado } from "./ContratosEmpleado";
import { ConfigEmpleado, type AccionesConfig } from "./ConfigEmpleado";
import type { EmpleadoAbierto } from "./DetalleEmpleado";
import { DocumentosEmpleado } from "./DocumentosEmpleado";
import { SancionesEmpleado } from "./SancionesEmpleado";
import { Copiar, GeneralesEmpleado } from "./GeneralesEmpleado";
import { tabsEmpleado, type TabEmpleado } from "./panelEmpleado";

const error = (err: unknown, otro: string) => avisar(err instanceof Error && err.message ? err.message : otro, "error");

export function PanelEmpleado({
  abierto, onCerrar, editable: editableLista, onEditar, onEliminar, tabInicial = "generales",
}: {
  abierto: EmpleadoAbierto | null;
  onCerrar: () => void;
  /** La empresa activa puede editar (sin esto todo es de solo lectura). */
  editable: boolean;
  onEditar?: (e: EmpleadoContratista) => void;
  onEliminar?: (e: EmpleadoContratista) => void;
  /** Pestaña con la que abre (MX-04 abre en Documentos). */
  tabInicial?: TabEmpleado;
}) {
  const qc = useQueryClient();
  const id = abierto?.e.id;
  const [tab, setTab] = useState<TabEmpleado>(tabInicial);
  // "N de M pendientes" en Contratos abre Documentos filtrado por origen Contrato.
  const [origenDocs, setOrigenDocs] = useState<{ v: string[]; n: number }>({ v: [], n: 0 });
  useEffect(() => {
    setTab(tabInicial);
    setOrigenDocs({ v: [], n: 0 });
  }, [id, tabInicial]);

  const detalleQ = useQuery({
    queryKey: ["contratistas", "empleados", "detalle", id],
    queryFn: () => getEmpleado(id!),
    enabled: !!id,
    placeholderData: abierto?.e,
  });
  const docsQ = useQuery({
    queryKey: ["contratistas", "empleados", "documentos", id],
    queryFn: () => listDocumentosEmpleado(id!, { limit: 1000 }),
    enabled: !!id,
  });
  const centrosQ = useQuery({
    queryKey: ["contratistas", "empleados", "centros", id],
    queryFn: () => getCentrosEmpleado(id!),
    enabled: !!id,
  });
  // Las listas de ME-05 usan estas mismas llaves: el conteo de la pestaña sale de caché.
  const contratosQ = useQuery({
    queryKey: ["contratistas", "empleados", "contratos", id],
    queryFn: () => listContratosEmpleado(id!, { limit: 200 }),
    enabled: !!id,
  });
  const sancionesQ = useQuery({
    queryKey: ["contratistas", "empleados", "sanciones", id],
    queryFn: () => listSanciones({ empleado_id: id!, sujeto_tipo: "Empleado", limit: 200 }),
    enabled: !!id,
  });
  const e = detalleQ.data ?? abierto?.e;
  const editable = editableLista && e?.editable !== false;

  /** Guarda, refresca el detalle y las listas, y avisa. false si falló. */
  const ejecutar = async (fn: () => Promise<EmpleadoContratista | unknown>, aviso: string | null, fallo: string) => {
    try {
      const r = await fn();
      if (r && typeof r === "object" && "id" in r && (r as EmpleadoContratista).id === id) {
        qc.setQueryData(["contratistas", "empleados", "detalle", id], r);
      }
      await qc.invalidateQueries({ queryKey: ["contratistas", "empleados"] });
      if (aviso) avisar(aviso);
      return true;
    } catch (err) {
      error(err, fallo);
      return false;
    }
  };

  const guardar = (cambios: Partial<EmpleadoInput>, aviso: string) =>
    ejecutar(() => updateEmpleado(id!, cambios), aviso, "No se pudieron guardar los cambios");

  const acciones: AccionesConfig = {
    preferencia: (k, v) =>
      ejecutar(() => updatePreferenciasEmpleado(id!, { [k]: v }), null, "No se pudo cambiar la preferencia"),
    desactivar: () => ejecutar(() => changeStatusEmpleado(id!, "Inactivo"), "Se desactivó el empleado", "No se pudo desactivar el empleado"),
    activar: () => ejecutar(() => changeStatusEmpleado(id!, "Activo"), "Se activó el empleado", "No se pudo activar el empleado"),
    vetar: (motivo) => ejecutar(() => vetarEmpleado(id!, motivo), "Se vetó al empleado", "No se pudo vetar al empleado"),
    levantarVeto: () => ejecutar(() => levantarVetoEmpleado(id!), "Se levantó el veto", "No se pudo levantar el veto"),
    restaurar: () => ejecutar(() => restaurarPasswordEmpleado(id!), "Se restauró la contraseña", "No se pudo restaurar la contraseña"),
  };

  const cargando = detalleQ.isPlaceholderData || (detalleQ.isLoading && !e);

  return (
    <PanelDetalle
      abierto={!!abierto}
      onCerrar={onCerrar}
      etiqueta="Detalle del empleado"
      enTabla={abierto?.enTabla}
      soloLectura={!editable}
      sinPie
      titulo={e?.nombre ?? ""}
      onRenombrar={(nombre) => guardar({ nombre }, "Se actualizó el nombre")}
      avatar={e && <Foto e={e} editable={editable} onGuardar={guardar} />}
      chips={e && <Cabecera e={e} />}
      acciones={
        e && (
          <>
            {onEditar && <BotonIcono titulo="Editar" icono={<Pencil />} onClick={() => onEditar(e)} />}
            {onEliminar && e.estatus === "Activo" && <BotonIcono titulo="Eliminar" icono={<Trash2 />} peligro onClick={() => onEliminar(e)} />}
          </>
        )
      }
      tabs={
        e
          ? tabsEmpleado(e, {
              pendientes: docsQ.data?.pendientes,
              centros: centrosQ.data?.centros.filter((c) => c.asignado).length,
              contratos: contratosQ.data?.total,
              sanciones: sancionesQ.data?.total,
            })
          : []
      }
      tab={tab}
      onTab={(k) => setTab(k as TabEmpleado)}
      cargando={cargando && !["documentos", "centros", "contratos", "sanciones"].includes(tab)}
    >
      {e && tab === "generales" && <GeneralesEmpleado e={e} editable={editable} onGuardar={guardar} />}
      {e && tab === "centros" && <CentrosEmpleado e={e} editable={editable} />}
      {e && tab === "documentos" && <DocumentosEmpleado key={origenDocs.n} e={e} editable={editable} origen={origenDocs.v} />}
      {e && tab === "contratos" && (
        <ContratosEmpleado
          e={e}
          editable={editable}
          onVerRequerimientos={() => {
            setOrigenDocs((o) => ({ v: ["Contrato"], n: o.n + 1 }));
            setTab("documentos");
          }}
        />
      )}
      {e && tab === "sanciones" && <SancionesEmpleado e={e} />}
      {e && tab === "configuraciones" && <ConfigEmpleado e={e} editable={editable} acciones={acciones} />}
    </PanelDetalle>
  );
}

/** Folio, @usuario con copiar e ID de cuenta; "Empleado" si no tiene cuenta; Vetado. */
function Cabecera({ e }: { e: EmpleadoContratista }) {
  return (
    <>
      {e.folio && <ChipFolio folio={e.folio} />}
      {e.usuario ? (
        <span className="inline-flex h-6 min-w-0 items-center gap-1 text-[13px] text-c10-secondary">
          <AtSign className="size-3.5 shrink-0 text-c10-faint" />
          <span className="truncate font-medium">{e.usuario.username}</span>
          <Copiar valor={e.usuario.username} texto="el username" etiqueta="username" />
          <span className="mx-1 h-3.5 w-px bg-c10-line" aria-hidden />
          <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-c10-faint">ID</span>
          <span className="font-medium tabular-nums">{e.usuario.id}</span>
          <Copiar valor={String(e.usuario.id)} texto="el ID de cuenta" etiqueta="ID de cuenta" />
        </span>
      ) : (
        <span title="Sin cuenta de Clave 10" className="inline-flex h-6 items-center rounded-full bg-c10-sunken px-2.5 text-xs font-medium text-c10-secondary">
          Empleado
        </span>
      )}
      {e.vetado && <ChipEstado texto="Vetado" tono="danger" />}
    </>
  );
}

/** Foto o iniciales con el punto de estatus; clic: subir, o menú Cambiar / Eliminar. */
function Foto({ e, editable, onGuardar }: { e: EmpleadoContratista; editable: boolean; onGuardar: (c: Partial<EmpleadoInput>, aviso: string) => Promise<boolean> }) {
  const input = useRef<HTMLInputElement>(null);
  const caja = useRef<HTMLSpanElement>(null);
  const [menu, setMenu] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const tiene = !!e.foto?.file_url;

  useEffect(() => {
    if (!menu) return;
    const fuera = (ev: MouseEvent) => !caja.current?.contains(ev.target as Node) && setMenu(false);
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [menu]);

  const elegir = () => {
    setMenu(false);
    if (input.current) {
      input.current.value = "";
      input.current.click();
    }
  };

  const subir = async (file: File) => {
    if (!file.type.startsWith("image/")) return avisar("Selecciona una imagen", "error");
    setSubiendo(true);
    try {
      const archivo = await subirArchivo(file, () => {}, new AbortController().signal);
      await onGuardar({ foto: archivo }, tiene ? "Se actualizó la foto" : "Se agregó la foto");
    } catch (err) {
      error(err, "No se pudo subir la foto");
    } finally {
      setSubiendo(false);
    }
  };

  const circulo = (
    <span className={cn("relative flex size-14 items-center justify-center overflow-hidden rounded-full text-base font-bold text-white", !tiene && colorAvatar(e.nombre))}>
      {tiene ? <img src={e.foto!.file_url} alt="Foto del empleado" className="size-full object-cover" /> /* eslint-disable-line @next/next/no-img-element */ : iniciales(e.nombre)}
      {editable && (
        <span className="absolute inset-0 flex items-center justify-center bg-slate-900/45 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
          {subiendo ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
        </span>
      )}
    </span>
  );

  return (
    <span ref={caja} className="relative shrink-0">
      {editable ? (
        <button
          type="button"
          title={tiene ? "Cambiar o eliminar foto" : "Subir foto"}
          aria-label={tiene ? "Cambiar o eliminar foto" : "Subir foto"}
          onClick={() => (tiene ? setMenu((m) => !m) : elegir())}
          disabled={subiendo}
          className="group block rounded-full outline-none focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--c10-acc)_35%,transparent)]"
        >
          {circulo}
        </button>
      ) : (
        circulo
      )}
      <span
        title={e.estatus}
        className={cn("absolute bottom-0.5 right-0.5 size-3.5 rounded-full ring-2 ring-white", e.estatus === "Activo" ? "bg-green-500" : "bg-slate-400")}
      />
      <input ref={input} type="file" accept="image/*" hidden onChange={(ev) => { const f = ev.target.files?.[0]; if (f) subir(f); }} />
      {menu && (
        <span role="menu" className="absolute left-0 top-[calc(100%+6px)] z-10 flex w-[180px] flex-col rounded-xl bg-c10-surface p-1 shadow-[0_8px_24px_rgba(15,23,42,.16),0_0_0_1px_var(--c10-line)]">
          <button type="button" role="menuitem" onClick={elegir} className="flex h-9 items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-c10-label hover:bg-c10-panel">
            <Camera className="size-4 text-c10-meta" />
            Cambiar foto
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(false);
              onGuardar({ foto: null }, "Se eliminó la foto");
            }}
            className="flex h-9 items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-red-600 hover:bg-red-50"
          >
            <Trash2 className="size-4" />
            Eliminar foto
          </button>
        </span>
      )}
    </span>
  );
}
