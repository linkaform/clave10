"use client";
// ME-01 · Mi empresa → Generales: información de la empresa con Editar / Guardar (solo
// razón social, RFC, objeto social y domicilio fiscal), contactos con alta, edición en
// línea y borrado, y el panel lateral "Cumplimiento documental" con los pendientes
// (cada uno se sube con el flujo de acuses de ME-07, que lee el documento con IA).
// Ficha: lkf-claude, contratistas_me01_generales.md. Diseño: plataforma.dc.html,
// empIsGen (~2457–2619) y empresaVals (~8474–8547).
import { useMemo, useState, type DragEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, FolderCheck, Loader2, Mail, Pencil, Phone, Plus, Save, Trash2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AreaTexto, Boton, BotonCopiar, BotonIcono, CLASE_CHIP, Campo, Entrada, ModalConfirmar, Selector, avisar,
} from "@/components/contratistas/ui";
import { Avatar } from "@/components/contratistas/ligar";
import { Dona, RailCerrado } from "@/components/contratistas/relaciones/RelacionDetalle";
import { fmtFechaCorta } from "@/components/contratistas/documento/formato";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { hrefPestana } from "@/lib/contratistas/contexto";
import {
  deleteContacto, getCumplimientoDocumental, getMiEmpresa, getResumenCumplimiento, listRequerimientos, saveContacto, updateMiEmpresa,
} from "@/services/contratistas";
import type { Contacto, ContactoInput, Domicilio, Empresa, EmpresaInput, ResumenCumplimiento, RolContacto } from "@/types/contratistas";
import { CLAVE_CUMPLIMIENTO } from "./cumplimiento";
import { GeneralesEmpresa } from "./GeneralesEmpresa";
import { ModalAcuse, type InicialAcuse } from "./ModalAcuse";
import { Cargando } from "./piezas";
import { semaforo } from "@/mappers/contratistas.mapper";

// Escala única de cumplimiento (≥ 90 verde, 51–89 ámbar, ≤ 50 rojo).
const COLOR_SEMAFORO = { verde: "text-green-700", ambar: "text-amber-700", rojo: "text-red-600" } as const;

const CLAVE_EMPRESA = ["contratistas", "mi-empresa"];
const CLAVE_RESUMEN = ["contratistas", "cumplimiento", "resumen"];
const ROLES: RolContacto[] = ["Contacto", "Representante legal", "Apoderado legal"];
const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const error = (e: unknown, otro: string) => avisar(e instanceof Error && e.message ? e.message : otro, "error");

export function GeneralesMiEmpresa() {
  const { editable } = useContratistasContexto();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const empresaQ = useQuery({ queryKey: CLAVE_EMPRESA, queryFn: getMiEmpresa, staleTime: 5 * 60 * 1000 });
  const e = empresaQ.data;
  const [railCerrado, setRailCerrado] = useState(false);
  const resumenQ = useQuery({ queryKey: CLAVE_RESUMEN, queryFn: () => getResumenCumplimiento(50) });

  const guardarEmpresa = (nueva: Empresa) => qc.setQueryData(CLAVE_EMPRESA, nueva);

  if (empresaQ.error) {
    return (
      <div className="rounded-xl bg-red-50 p-6 text-sm text-red-700 ring-1 ring-red-200">
        No se pudo cargar la información de la empresa: {(empresaQ.error as Error).message}
      </div>
    );
  }

  const pct = pctGlobal(resumenQ.data);
  return (
    <div
      className={cn(
        "grid items-start gap-4",
        railCerrado ? "min-[1100px]:grid-cols-[minmax(0,1fr)_56px]" : "min-[1100px]:grid-cols-[minmax(0,1fr)_360px]",
      )}
    >
      <div className="order-2 min-w-0 min-[1100px]:order-1">
        <Informacion
          e={e}
          cargando={empresaQ.isLoading}
          editable={editable}
          onGuardado={guardarEmpresa}
          onVerEmpleados={() => router.push(hrefPestana(pathname, "empleados"), { scroll: false })}
        />
      </div>
      {railCerrado ? (
        <RailCerrado pct={pct} onAbrir={() => setRailCerrado(false)} />
      ) : (
        <PanelPendientes resumen={resumenQ.data} cargando={resumenQ.isLoading} fallo={!!resumenQ.error} editable={editable} onCerrar={() => setRailCerrado(true)} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Información */

interface Borrador {
  razon_social: string;
  rfc: string;
  objeto_social: string;
  domicilio: Domicilio;
}

const DOMICILIO_VACIO: Domicilio = { cp: "", vialidad: "", municipio: "", estado: "" };
const borradorDe = (e: Empresa): Borrador => ({
  razon_social: e.razon_social ?? "",
  rfc: e.rfc ?? "",
  objeto_social: e.objeto_social ?? "",
  domicilio: { ...DOMICILIO_VACIO, ...e.domicilio_fiscal },
});

function erroresBorrador(b: Borrador, e: Empresa) {
  const err: Partial<Record<"razon_social" | "rfc" | "cp" | "vialidad" | "municipio" | "estado", string>> = {};
  if (!b.razon_social.trim()) err.razon_social = "La razón social es obligatoria";
  const largo = e.tipo_persona === "fisica" ? 13 : 12;
  const rfc = b.rfc.replace(/\s/g, "").toUpperCase();
  if (rfc !== (e.rfc ?? "").toUpperCase() && rfc.length !== largo) err.rfc = `El RFC debe tener ${largo} caracteres`;
  if (!/^\d{5}$/.test(b.domicilio.cp.trim())) err.cp = "Código postal de 5 dígitos";
  if (!b.domicilio.vialidad.trim()) err.vialidad = "Escribe la calle";
  if (!b.domicilio.municipio.trim()) err.municipio = "Escribe el municipio";
  if (!b.domicilio.estado.trim()) err.estado = "Escribe el estado";
  return err;
}

/** Solo lo que cambió (update_mi_empresa ignora lo demás). */
function cambiosDe(b: Borrador, e: Empresa): EmpresaInput {
  const out: EmpresaInput = {};
  if (b.razon_social.trim() !== (e.razon_social ?? "")) out.razon_social = b.razon_social.trim();
  const rfc = b.rfc.replace(/\s/g, "").toUpperCase();
  if (rfc !== (e.rfc ?? "").toUpperCase()) out.rfc = rfc;
  if (b.objeto_social.trim() !== (e.objeto_social ?? "")) out.objeto_social = b.objeto_social.trim();
  const limpio = Object.fromEntries(Object.entries(b.domicilio).map(([k, v]) => [k, String(v ?? "").trim()])) as unknown as Domicilio;
  const antes = { ...DOMICILIO_VACIO, ...e.domicilio_fiscal };
  if (Object.keys(limpio).some((k) => limpio[k as keyof Domicilio] !== String(antes[k as keyof Domicilio] ?? ""))) out.domicilio_fiscal = limpio;
  return out;
}

function Informacion({
  e, cargando, editable, onGuardado, onVerEmpleados,
}: { e?: Empresa; cargando: boolean; editable: boolean; onGuardado: (e: Empresa) => void; onVerEmpleados: () => void }) {
  const [b, setB] = useState<Borrador | null>(null);
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const errores = b && e ? erroresBorrador(b, e) : {};
  const ver = (k: keyof typeof errores) => (intento ? errores[k] : undefined);
  const dom = (k: keyof Domicilio, v: string) => b && setB({ ...b, domicilio: { ...b.domicilio, [k]: v } });

  const guardar = async () => {
    if (!b || !e) return;
    setIntento(true);
    if (Object.keys(errores).length) return;
    const cambios = cambiosDe(b, e);
    if (!Object.keys(cambios).length) return setB(null);
    setGuardando(true);
    try {
      onGuardado(await updateMiEmpresa(cambios));
      avisar("Se guardó la información de la empresa");
      setB(null);
    } catch (err) {
      error(err, "No se pudo guardar la información de la empresa");
    } finally {
      setGuardando(false);
    }
  };

  const accion =
    !e || !editable ? undefined : b ? (
      // UI spec §3.1: Editar, Cancelar y Guardar dentro de una sección van como texto inline.
      <div className="flex items-center gap-4">
        <Boton variante="texto" className="text-c10-meta" onClick={() => setB(null)} disabled={guardando}>Cancelar</Boton>
        <Boton variante="texto" icono={guardando ? <Loader2 className="animate-spin" /> : <Save />} onClick={guardar} disabled={guardando}>Guardar Cambios</Boton>
      </div>
    ) : (
      <Boton variante="texto" icono={<Pencil />} onClick={() => { setIntento(false); setB(borradorDe(e)); }}>Editar Información</Boton>
    );

  const edicion = b && (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 min-[700px]:grid-cols-2">
        <Campo etiqueta="Razón social" obligatorio error={ver("razon_social")}>
          <Entrada value={b.razon_social} onChange={(ev) => setB({ ...b, razon_social: ev.target.value })} placeholder="Razón social" />
        </Campo>
        <Campo etiqueta="RFC" obligatorio error={ver("rfc")}>
          <Entrada value={b.rfc} onChange={(ev) => setB({ ...b, rfc: ev.target.value.toUpperCase().replace(/\s/g, "") })} placeholder="RFC" maxLength={13} />
        </Campo>
      </div>
      <Campo etiqueta="Objeto social">
        <AreaTexto value={b.objeto_social} onChange={(ev) => setB({ ...b, objeto_social: ev.target.value })} rows={3} />
      </Campo>
      {/* El back guarda el domicilio por partes y pide CP, calle, municipio y estado. */}
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 rounded-xl border-0 p-0">
        <legend className="mb-1 text-[13px] font-medium text-c10-label">Domicilio fiscal</legend>
        <div className="grid gap-3 min-[700px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Campo etiqueta="Calle" obligatorio error={ver("vialidad")}>
            <Entrada value={b.domicilio.vialidad} onChange={(ev) => dom("vialidad", ev.target.value)} placeholder="Calle o avenida" />
          </Campo>
          <Campo etiqueta="Núm. exterior">
            <Entrada value={b.domicilio.num_exterior ?? ""} onChange={(ev) => dom("num_exterior", ev.target.value)} />
          </Campo>
          <Campo etiqueta="Núm. interior">
            <Entrada value={b.domicilio.num_interior ?? ""} onChange={(ev) => dom("num_interior", ev.target.value)} />
          </Campo>
        </div>
        <div className="grid gap-3 min-[700px]:grid-cols-4">
          <Campo etiqueta="Colonia">
            <Entrada value={b.domicilio.colonia ?? ""} onChange={(ev) => dom("colonia", ev.target.value)} />
          </Campo>
          <Campo etiqueta="Código postal" obligatorio error={ver("cp")}>
            <Entrada value={b.domicilio.cp} onChange={(ev) => dom("cp", ev.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" />
          </Campo>
          <Campo etiqueta="Municipio" obligatorio error={ver("municipio")}>
            <Entrada value={b.domicilio.municipio} onChange={(ev) => dom("municipio", ev.target.value)} />
          </Campo>
          <Campo etiqueta="Estado" obligatorio error={ver("estado")}>
            <Entrada value={b.domicilio.estado} onChange={(ev) => dom("estado", ev.target.value)} />
          </Campo>
        </div>
      </fieldset>
    </div>
  );

  return (
    <GeneralesEmpresa
      empresa={e}
      cargando={cargando}
      propia
      onVerEmpleados={onVerEmpleados}
      accionInfo={accion}
      edicion={edicion || undefined}
      contactos={e && <Contactos contactos={e.contactos ?? []} editable={editable} onGuardado={onGuardado} />}
    />
  );
}

/* ---------------------------------------------------------------- Contactos */

type FormContacto = { nombre: string; rol: RolContacto; telefono: string; email: string };
const FORM_VACIO: FormContacto = { nombre: "", rol: "Contacto", telefono: "", email: "" };
const valido = (f: FormContacto) => f.nombre.trim().length >= 3 && f.telefono.replace(/\D/g, "").length >= 10 && CORREO.test(f.email.trim());

function Contactos({ contactos, editable, onGuardado }: { contactos: Contacto[]; editable: boolean; onGuardado: (e: Empresa) => void }) {
  // null = nadie; "nuevo" = alta; número = edición de ese índice.
  const [editando, setEditando] = useState<number | "nuevo" | null>(null);
  const [f, setF] = useState<FormContacto>(FORM_VACIO);
  const [guardando, setGuardando] = useState(false);
  const [eliminar, setEliminar] = useState<{ c: Contacto; i: number } | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const indice = (c: Contacto, i: number) => c.indice ?? i;

  const abrir = (que: number | "nuevo", c?: Contacto) => {
    setF(c ? { nombre: c.nombre, rol: c.rol, telefono: c.telefono ?? "", email: c.email ?? "" } : FORM_VACIO);
    setEditando(que);
  };

  const guardar = async () => {
    if (!valido(f) || editando === null) return;
    setGuardando(true);
    const datos: ContactoInput = { nombre: f.nombre.trim(), rol: f.rol, telefono: f.telefono.trim(), email: f.email.trim() };
    try {
      onGuardado(await saveContacto(datos, editando === "nuevo" ? undefined : editando));
      avisar(editando === "nuevo" ? "Se agregó el contacto" : "Se actualizó el contacto");
      setEditando(null);
    } catch (err) {
      error(err, "No se pudo guardar el contacto");
    } finally {
      setGuardando(false);
    }
  };

  const confirmarEliminar = async () => {
    if (!eliminar) return;
    setEliminando(true);
    try {
      onGuardado(await deleteContacto(eliminar.i));
      avisar("Se eliminó el contacto");
      setEliminar(null);
      setEditando(null);
    } catch (err) {
      error(err, "No se pudo eliminar el contacto");
    } finally {
      setEliminando(false);
    }
  };

  const formulario = (titulo: string, arriba?: boolean) => (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl bg-c10-panel p-4 shadow-[0_0_0_1px_var(--c10-acc-b)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-c10-title">{titulo}</span>
        {arriba && <BotonesForm guardando={guardando} ok={valido(f)} onCancelar={() => setEditando(null)} onGuardar={guardar} />}
      </div>
      <div className="grid gap-3 min-[700px]:grid-cols-2">
        <Campo etiqueta="Nombre completo" obligatorio>
          <Entrada value={f.nombre} onChange={(ev) => setF({ ...f, nombre: ev.target.value })} placeholder="Nombre y apellidos" autoFocus />
        </Campo>
        <Campo etiqueta="Cargo o rol">
          <Selector opciones={ROLES.map((r) => ({ valor: r, etiqueta: r }))} valor={f.rol} onCambio={(rol) => setF({ ...f, rol })} />
        </Campo>
        <Campo etiqueta="Teléfono" obligatorio>
          <Entrada value={f.telefono} onChange={(ev) => setF({ ...f, telefono: ev.target.value })} placeholder="+52 81 0000 0000" inputMode="tel" />
        </Campo>
        <Campo etiqueta="Correo electrónico" obligatorio>
          <Entrada value={f.email} onChange={(ev) => setF({ ...f, email: ev.target.value })} placeholder="nombre@empresa.mx" inputMode="email" />
        </Campo>
      </div>
      {!arriba && (
        <div className="flex justify-end">
          <BotonesForm guardando={guardando} ok={valido(f)} onCancelar={() => setEditando(null)} onGuardar={guardar} />
        </div>
      )}
    </div>
  );

  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)]">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <h2 className="m-0 text-base font-semibold text-c10-title">Contactos</h2>
          <span className={cn(CLASE_CHIP, "bg-c10-acc-l tabular-nums text-c10-acc-h")}>{contactos.length}</span>
        </div>
        {editable && (
          <Boton variante="texto" icono={<Plus />} onClick={() => abrir("nuevo")} disabled={editando === "nuevo"}>Agregar Contacto</Boton>
        )}
      </div>
      {contactos.length || editando === "nuevo" ? (
        <div className="grid items-start gap-3 min-[700px]:grid-cols-2 min-[1280px]:grid-cols-3">
          {contactos.map((c, i) =>
            editando === indice(c, i) ? (
              <div key={`${c.nombre}-${i}`} className="min-[700px]:col-span-2 min-[1280px]:col-span-3">{formulario("Editar contacto")}</div>
            ) : (
              <TarjetaContacto
                key={`${c.nombre}-${i}`}
                c={c}
                onEditar={editable ? () => abrir(indice(c, i), c) : undefined}
                onEliminar={editable ? () => setEliminar({ c, i: indice(c, i) }) : undefined}
              />
            ),
          )}
          {editando === "nuevo" && <div className="min-[700px]:col-span-2 min-[1280px]:col-span-3">{formulario("Nuevo contacto", true)}</div>}
        </div>
      ) : (
        <p className="m-0 text-sm text-c10-meta">Sin contactos registrados.</p>
      )}

      <ModalConfirmar
        abierto={!!eliminar}
        onCancelar={() => !eliminando && setEliminar(null)}
        onConfirmar={confirmarEliminar}
        titulo="¿Eliminar contacto?"
        descripcion="Esta acción no se puede deshacer."
        etiqueta="Eliminar Contacto"
        peligro
        icono={<Trash2 />}
        cargando={eliminando}
        elemento={eliminar && `${eliminar.c.nombre} · ${eliminar.c.rol}`}
      />
    </section>
  );
}

function BotonesForm({ guardando, ok, onCancelar, onGuardar }: { guardando: boolean; ok: boolean; onCancelar: () => void; onGuardar: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <Boton variante="cancelar" tam="sm" onClick={onCancelar} disabled={guardando}>Cancelar</Boton>
      {/* Se atenúa hasta que el contacto sea válido (diseño: op 0.5). */}
      <Boton tam="sm" icono={guardando ? <Loader2 className="animate-spin" /> : <Save />} onClick={onGuardar} disabled={guardando || !ok}>Guardar Contacto</Boton>
    </div>
  );
}

function TarjetaContacto({ c, onEditar, onEliminar }: { c: Contacto; onEditar?: () => void; onEliminar?: () => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl p-4 shadow-[0_0_0_1px_var(--c10-line)]">
      <div className="flex min-w-0 items-center gap-2.5">
        <Avatar nombre={c.nombre} tam={36} />
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="truncate text-sm font-semibold text-c10-title" title={c.nombre}>{c.nombre}</span>
          <span className="truncate text-xs text-c10-meta">{c.rol}</span>
        </span>
        {onEditar && <BotonIcono titulo="Editar contacto" icono={<Pencil />} sinFondo onClick={onEditar} />}
        {onEliminar && <BotonIcono titulo="Eliminar contacto" icono={<Trash2 />} sinFondo peligro onClick={onEliminar} />}
      </div>
      <div className="flex flex-col gap-1.5 text-sm text-c10-label">
        <span className="flex min-w-0 items-center gap-2 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-c10-faint">
          <Phone />
          {c.telefono ? <span className="tabular-nums">{c.telefono}</span> : <span className="text-c10-faint">---</span>}
        </span>
        <span className="flex min-w-0 items-center gap-2 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-c10-faint">
          <Mail />
          {c.email ? (
            <span className="flex min-w-0 items-center gap-1">
              <span className="truncate" title={c.email}>{c.email}</span>
              <BotonCopiar valor={c.email} etiqueta="correo" />
            </span>
          ) : (
            <span className="text-c10-faint">---</span>
          )}
        </span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Panel de pendientes */

const TRAMOS = [
  { k: "Empresa", campo: "empresa_pct", color: "var(--c10-acc)", titulo: "documentos de la empresa al corriente" },
  { k: "Empleados", campo: "empleados_pct", color: "var(--c10-acc-m)", titulo: "requerimientos de empleados al corriente" },
  { k: "Acuses del año", campo: "acuses_pct", color: "var(--c10-warn)", titulo: "acuses del año entregados" },
] as const;

/** Promedio de los tramos con dato (un tramo sin obligaciones no cuenta); null = ningún tramo aplica. */
function pctGlobal(r?: ResumenCumplimiento) {
  if (!r) return 0;
  const xs = TRAMOS.map((t) => r[t.campo]).filter((x): x is number => x != null);
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
}

const PLATAFORMA_A_GRUPO: Record<string, string> = { SAT: "Fiscal", IMSS: "Seguridad social", INFONAVIT: "Seguridad social", STPS: "STPS" };

function PanelPendientes({
  resumen, cargando, fallo, editable, onCerrar,
}: { resumen?: ResumenCumplimiento; cargando: boolean; fallo: boolean; editable: boolean; onCerrar: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const [subir, setSubir] = useState<{ inicial: InicialAcuse; archivo: File | null } | null>(null);
  const [arrastre, setArrastre] = useState<string | null>(null);
  const anio = resumen?.anio ?? new Date().getFullYear();
  // Datos del flujo de acuses (obligaciones y periodos) y la plataforma de cada requerimiento.
  const cumplimientoQ = useQuery({ queryKey: [...CLAVE_CUMPLIMIENTO, anio], queryFn: () => getCumplimientoDocumental(anio), enabled: !!subir });
  const reqsQ = useQuery({ queryKey: ["contratistas", "requerimientos", "empresa"], queryFn: () => listRequerimientos({ ambito: "Empresa", limit: 200 }) });
  const plataforma = useMemo(() => new Map((reqsQ.data?.items ?? []).map((r) => [r.id, r.plataforma])), [reqsQ.data]);

  const tramos = resumen
    ? TRAMOS.filter((t) => resumen[t.campo] != null).map((t) => ({
        k: t.k, pct: Math.round(resumen[t.campo] ?? 0), ok: Math.round(resumen[t.campo] ?? 0), total: 100, color: t.color,
        titulo: `${t.k}: ${Math.round(resumen[t.campo] ?? 0)}% de ${t.titulo}`,
      }))
    : [];
  const pct = pctGlobal(resumen);
  const pendientes = resumen?.pendientes ?? [];
  const irACumplimiento = () => router.push(hrefPestana(pathname, "cumplimiento"), { scroll: false });
  const refrescar = () => {
    qc.invalidateQueries({ queryKey: CLAVE_RESUMEN });
    qc.invalidateQueries({ queryKey: CLAVE_CUMPLIMIENTO });
    qc.invalidateQueries({ queryKey: ["contratistas", "documentos"] });
  };
  const soltar = (ev: DragEvent, inicial: InicialAcuse) => {
    ev.preventDefault();
    setArrastre(null);
    const archivo = ev.dataTransfer.files[0];
    if (archivo) setSubir({ inicial, archivo });
  };

  return (
    <aside
      className={cn(
        "order-1 flex min-w-0 flex-col overflow-hidden rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)] min-[1100px]:order-2",
        "min-[1100px]:sticky min-[1100px]:top-[calc(var(--c10-header-h,65px)+112px)] min-[1100px]:max-h-[calc(100vh-var(--c10-header-h,65px)-136px)]",
      )}
    >
      <div
        role="button" tabIndex={0} title="Ver cumplimiento" onClick={irACumplimiento}
        onKeyDown={(ev) => {
          if (ev.target !== ev.currentTarget || (ev.key !== "Enter" && ev.key !== " ")) return;
          ev.preventDefault();
          irACumplimiento();
        }}
        className="flex cursor-pointer flex-col gap-4 border-b border-c10-sunken p-5 transition-colors hover:bg-c10-panel"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="m-0 text-sm font-semibold text-c10-title">Cumplimiento documental</h3>
          <span onClick={(ev) => ev.stopPropagation()}>
            <BotonIcono titulo="Colapsar" icono={<ChevronRight className="max-[1099px]:rotate-[-90deg]" />} onClick={onCerrar} />
          </span>
        </div>
        <div className="flex items-center gap-5">
          <div className="relative flex shrink-0 items-center justify-center">
            <Dona tramos={tramos} />
            <span className="absolute flex flex-col items-center">
              <span className="text-[10px] font-semibold uppercase tracking-[.04em] text-c10-meta">Cumplimiento</span>
              <span className={cn("text-xl font-semibold tabular-nums", pct == null ? "text-c10-title" : COLOR_SEMAFORO[semaforo(pct)])}>{pct == null ? "—" : `${pct}%`}</span>
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {cargando ? (
              <Cargando />
            ) : tramos.length ? (
              tramos.map((t) => (
                <div key={t.k} className="flex items-center gap-2 text-sm" title={t.titulo}>
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: t.color }} />
                  <span className="flex-1 text-c10-label">{t.k}</span>
                  <span className="font-semibold tabular-nums text-c10-title">{t.pct}%</span>
                </div>
              ))
            ) : (
              <span className="text-sm text-c10-meta">Sin requerimientos asignados.</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5 max-[1099px]:max-h-[520px]">
        {cargando ? (
          <Cargando />
        ) : fallo ? (
          <span className="text-sm text-red-600">No se pudieron cargar los pendientes.</span>
        ) : pendientes.length ? (
          <>
            <div className="flex items-center gap-2">
              <h3 className="m-0 text-sm font-semibold text-c10-title">Documentos pendientes</h3>
              <span className={cn(CLASE_CHIP, "bg-red-100 tabular-nums text-red-700")}>{resumen?.total_pendientes ?? pendientes.length}</span>
            </div>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {pendientes.map((p) => {
                const k = `${p.requerimiento.id}|${p.periodo ?? ""}`;
                const inicial = { requerimiento_id: p.requerimiento.id, periodo_clave: p.periodo ?? undefined };
                const plat = plataforma.get(p.requerimiento.id);
                const grupo = plat ? PLATAFORMA_A_GRUPO[plat] ?? (plat !== "Sin plataforma" ? plat : undefined) : undefined;
                const detalle = [grupo, p.periodo, p.vence ? `vence ${fmtFechaCorta(p.vence)}` : undefined, p.estado].filter(Boolean).join(" · ");
                return (
                  <li key={k} className="flex flex-col gap-2 rounded-xl bg-c10-panel p-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-c10-title">{p.requerimiento.nombre}</span>
                      <span className={cn("text-xs", p.estado === "Por subir" ? "text-c10-meta" : "text-red-600")}>{detalle}</span>
                    </div>
                    {editable && (
                      <button
                        type="button"
                        onClick={() => setSubir({ inicial, archivo: null })}
                        onDragOver={(ev) => { ev.preventDefault(); setArrastre(k); }}
                        onDragLeave={() => setArrastre(null)}
                        onDrop={(ev) => soltar(ev, inicial)}
                        className={cn(
                          "flex items-center gap-3 rounded-lg border border-dashed px-3 py-2.5 text-left outline-none transition-colors focus-visible:shadow-[0_0_0_2px_var(--c10-acc)]",
                          arrastre === k ? "border-c10-acc bg-c10-acc-s" : "border-c10-acc-b bg-c10-surface hover:bg-c10-acc-s",
                        )}
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-c10-acc-l text-c10-acc [&_svg]:size-4"><Upload /></span>
                        <span className="flex min-w-0 flex-col">
                          <span className="text-[13px] font-medium text-c10-label">Arrastra o selecciona el archivo</span>
                          <span className="text-xs text-c10-meta">PDF · Máximo 50 MB</span>
                        </span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-green-100 text-green-700 [&_svg]:size-5" aria-hidden>
              <FolderCheck />
            </span>
            <span className="text-sm font-semibold text-c10-title">Expediente completo</span>
            <span className="text-xs leading-normal text-c10-meta [text-wrap:pretty]">
              Si vence un documento o se asigna un empleado nuevo, los pendientes aparecerán aquí otra vez.
            </span>
          </div>
        )}
      </div>

      <ModalAcuse
        abierto={!!subir && !!cumplimientoQ.data}
        onCerrar={() => setSubir(null)}
        datos={cumplimientoQ.data}
        inicial={subir?.inicial}
        archivo={subir?.archivo}
        onGuardado={() => {
          setSubir(null);
          refrescar();
        }}
      />
    </aside>
  );
}
