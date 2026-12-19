"use client";
// Generales de una empresa: datos fiscales, REPSE, actividad económica, acta
// constitutiva, trabajadores registrados y contactos. R-05 la usa en lectura para el
// detalle de un cliente/contratista (solo el representante legal); Mi empresa (ME-01)
// le pasa `propia`, sus botones Editar/Guardar, el formulario y sus contactos editables.
// Diseño: plataforma.dc.html, empIsGen (~2457) y empresaVals (~8476).
import type { ReactNode } from "react";
import { BadgeCheck, ChevronRight, FileText, Info, Landmark, Mail, Phone, ShieldCheck, TriangleAlert, UsersRound } from "lucide-react";
import { Boton, BotonCopiar, CLASE_CHIP, ChipEstado } from "@/components/contratistas/ui";
import { Avatar } from "@/components/contratistas/ligar";
import { ESTATUS_REPSE, fmtDomicilio } from "@/components/contratistas/contratos/contratoGenerales";
import { cn } from "@/lib/utils";
import type { Contacto, Empresa, Repse } from "@/types/contratistas";
import { Bloque, CampoDato, Cargando, ConCopiar, Vacio } from "./piezas";
import { TIPO_PERSONA, contactosVisibles, datosActa, vigenciaRepse } from "./generalesEmpresa";

export interface GeneralesEmpresaProps {
  empresa: Empresa | undefined;
  cargando?: boolean;
  /** Solo el representante legal (detalle de cliente/contratista). */
  soloRepresentante?: boolean;
  /** "Ver Empleados" en Trabajadores registrados. */
  onVerEmpleados?: () => void;
  /** Mi empresa (ME-01): textos en segunda persona y avisos del diseño. */
  propia?: boolean;
  /** Botones a la derecha de "Información de la empresa" (Editar / Cancelar · Guardar). */
  accionInfo?: ReactNode;
  /** Formulario de edición: reemplaza los datos mientras se edita. */
  edicion?: ReactNode;
  /** Contactos editables (ME-01); sin esto, la lista de lectura. */
  contactos?: ReactNode;
}

export function GeneralesEmpresa({
  empresa: e, cargando, soloRepresentante = false, onVerEmpleados, propia = false, accionInfo, edicion, contactos: contactosEditables,
}: GeneralesEmpresaProps) {
  if (!e) return cargando ? <Esqueleto /> : null;
  const contactos = contactosVisibles(e.contactos ?? [], soloRepresentante);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="flex min-w-0 flex-col gap-4 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)]">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <h2 className="m-0 text-base font-semibold text-c10-title">Información de la empresa</h2>
          {accionInfo}
        </div>
        {edicion ?? (
          <>
            <div className="grid items-start gap-4 min-[900px]:grid-cols-2">
              <DatosFiscales e={e} />
              <RegistroRepse repse={e.repse} propia={propia} />
            </div>
            <ActividadEconomica e={e} propia={propia} />
            <div className="grid items-start gap-4 min-[900px]:grid-cols-2">
              <ActaConstitutiva acta={e.acta} propia={propia} />
              <Trabajadores n={e.trabajadores_registrados} onVer={onVerEmpleados} propia={propia} />
            </div>
          </>
        )}
      </section>
      {contactosEditables ?? <Contactos contactos={contactos} />}
    </div>
  );
}

function DatosFiscales({ e }: { e: Empresa }) {
  return (
    <Bloque icono={<Landmark />} titulo="Datos fiscales">
      <div className="grid gap-4 min-[500px]:grid-cols-2">
        <CampoDato nombre="Razón social" completo><ConCopiar valor={e.razon_social} etiqueta="nombre de la empresa" /></CampoDato>
        <CampoDato nombre="RFC"><ConCopiar valor={e.rfc} etiqueta="RFC" /></CampoDato>
        <CampoDato nombre="Tipo de persona">{TIPO_PERSONA[e.tipo_persona] ?? <Vacio />}</CampoDato>
        <CampoDato nombre="Régimen fiscal" completo>{e.regimen_fiscal || <Vacio />}</CampoDato>
        <CampoDato nombre="Domicilio fiscal" completo>
          <ConCopiar valor={fmtDomicilio(e.domicilio_fiscal)} etiqueta="domicilio fiscal" />
        </CampoDato>
      </div>
    </Bloque>
  );
}

function RegistroRepse({ repse, propia }: { repse?: Repse; propia?: boolean }) {
  const est = ESTATUS_REPSE[repse?.estatus ?? "Sin REPSE"];
  const v = repse?.folio && repse.fin ? vigenciaRepse(repse, propia) : null;
  return (
    <Bloque icono={<ShieldCheck />} titulo="Registro REPSE" extra={<ChipEstado texto={est.texto} tono={est.tono} className="ml-auto" />}>
      {!repse?.folio || !v ? (
        <p className="m-0 text-sm text-c10-meta">Sin registro REPSE.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 min-[500px]:grid-cols-2">
            <CampoDato nombre="Folio de ingreso"><ConCopiar valor={repse.folio_ingreso} etiqueta="folio de ingreso" /></CampoDato>
            <CampoDato nombre="Aviso de registro"><ConCopiar valor={repse.folio} etiqueta="aviso de registro" /></CampoDato>
            <CampoDato nombre="Vigencia del registro"><span className="tabular-nums">{v.rango}</span></CampoDato>
          </div>
          {v.pct !== null && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                <span className="text-c10-meta">Transcurrido {v.pct}%</span>
                {v.resta && (
                  <span className={cn(est.tono === "danger" ? "text-red-600" : est.tono === "warning" ? "text-amber-700" : "text-c10-meta")}>
                    {v.resta}
                  </span>
                )}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-c10-sunken">
                <div
                  className={cn("h-full rounded-full", est.tono === "danger" ? "bg-red-500" : est.tono === "warning" ? "bg-amber-500" : "bg-c10-acc")}
                  style={{ width: `${v.pct}%` }}
                />
              </div>
            </div>
          )}
          {v.aviso && (
            <div
              role="alert"
              className={cn(
                "flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-normal [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0",
                est.tono === "danger" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800",
              )}
            >
              <TriangleAlert aria-hidden />
              {v.aviso}
            </div>
          )}
        </div>
      )}
    </Bloque>
  );
}

function ActividadEconomica({ e, propia }: { e: Empresa; propia?: boolean }) {
  const acts = e.actividades_stps ?? [];
  return (
    <Bloque icono={<BadgeCheck />} titulo="Actividad económica">
      <div className="grid gap-4 min-[700px]:grid-cols-2">
        <CampoDato nombre="Objeto social">
          {e.objeto_social ? <span className="leading-relaxed text-c10-label">{e.objeto_social}</span> : <Vacio />}
        </CampoDato>
        <CampoDato nombre="Actividad preponderante">{e.actividad_preponderante || <Vacio />}</CampoDato>
        <CampoDato nombre="Actividades autorizadas ante la STPS" completo>
          {acts.length ? (
            <span className="flex flex-col gap-1.5">
              {acts.map((a) => (
                <span key={a.clave + a.descripcion} className="flex items-start justify-between gap-3 rounded-lg bg-c10-panel px-3 py-2">
                  <span className="min-w-0 text-c10-label">{a.descripcion}</span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-c10-meta">{a.clave}</span>
                </span>
              ))}
            </span>
          ) : (
            <Vacio />
          )}
        </CampoDato>
      </div>
      {acts.length > 0 && (
        <p className="m-0 flex items-start gap-2 text-xs leading-normal text-c10-meta [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0">
          <Info aria-hidden />
          {propia ? "Solo puedes celebrar" : "Solo se pueden celebrar"} contratos de servicio dentro de estas actividades. Cualquier
          otra es subcontratación prohibida por el artículo 12 de la LFT.
        </p>
      )}
    </Bloque>
  );
}

function ActaConstitutiva({ acta, propia }: { acta: Empresa["acta"]; propia?: boolean }) {
  // Mi empresa sin acta: los campos con "---" y el aviso del diseño (actaMissing).
  const filas = propia && !acta ? datosActa({ num_escritura: "", fecha_protocolizacion: "", notario: "", num_notaria: "", entidad: "" }) : datosActa(acta);
  return (
    <Bloque
      icono={<FileText />} titulo="Acta constitutiva"
      extra={
        acta?.archivo && (
          <a
            href={acta.archivo.file_url} target="_blank" rel="noopener noreferrer"
            className="ml-auto text-xs font-medium text-c10-acc hover:underline"
          >
            Ver acta
          </a>
        )
      }
    >
      {propia && !acta && (
        <p className="m-0 flex items-start gap-2 rounded-lg bg-c10-panel px-3 py-2 text-xs leading-normal text-c10-meta [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0">
          <Info aria-hidden />
          Sube el acta constitutiva para completar estos datos automáticamente.
        </p>
      )}
      {filas.length ? (
        <div className="grid gap-4 min-[500px]:grid-cols-2">
          {filas.map((f) => (
            <CampoDato key={f.k} nombre={f.k}>{f.v || <Vacio />}</CampoDato>
          ))}
        </div>
      ) : (
        <p className="m-0 text-sm text-c10-meta">Sin acta constitutiva.</p>
      )}
    </Bloque>
  );
}

function Trabajadores({ n, onVer, propia }: { n?: number | null; onVer?: () => void; propia?: boolean }) {
  const sinDato = n === null || n === undefined;
  return (
    <Bloque icono={<UsersRound />} titulo="Trabajadores registrados">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-2xl font-semibold tabular-nums text-c10-title">
          {sinDato ? <Vacio /> : propia ? `${n.toLocaleString("es-MX")} ${n === 1 ? "trabajador" : "trabajadores"}` : n.toLocaleString("es-MX")}
        </span>
        {onVer && (
          <Boton variante="contorno" tam="sm" onClick={onVer}>
            Ver Empleados
            <ChevronRight aria-hidden />
          </Boton>
        )}
      </div>
    </Bloque>
  );
}

function Contactos({ contactos }: { contactos: Contacto[] }) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)]">
      <div className="flex items-center gap-2.5">
        <h2 className="m-0 text-base font-semibold text-c10-title">Contactos</h2>
        <span className={cn(CLASE_CHIP, "bg-c10-acc-l tabular-nums text-c10-acc-h")}>{contactos.length}</span>
      </div>
      {contactos.length ? (
        <div className="grid gap-3 min-[700px]:grid-cols-2 min-[1280px]:grid-cols-3">
          {contactos.map((c, i) => (
            <TarjetaContacto key={`${c.nombre}-${i}`} c={c} />
          ))}
        </div>
      ) : (
        <p className="m-0 text-sm text-c10-meta">Sin contactos registrados.</p>
      )}
    </section>
  );
}

function TarjetaContacto({ c }: { c: Contacto }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl p-4 shadow-[0_0_0_1px_var(--c10-line)]">
      <div className="flex min-w-0 items-center gap-2.5">
        <Avatar nombre={c.nombre} tam={36} />
        <span className="flex min-w-0 flex-col gap-px">
          <span className="truncate text-sm font-semibold text-c10-title" title={c.nombre}>{c.nombre}</span>
          <span className="truncate text-xs text-c10-meta">{c.rol}</span>
        </span>
      </div>
      <div className="flex flex-col gap-1.5 text-sm text-c10-label">
        <LineaContacto icono={<Phone />}>{c.telefono ? <span className="tabular-nums">{c.telefono}</span> : <Vacio />}</LineaContacto>
        <LineaContacto icono={<Mail />}>
          {c.email ? (
            <span className="flex min-w-0 items-center gap-1">
              <span className="truncate" title={c.email}>{c.email}</span>
              <BotonCopiar valor={c.email} etiqueta="correo" />
            </span>
          ) : (
            <Vacio />
          )}
        </LineaContacto>
      </div>
    </div>
  );
}

function LineaContacto({ icono, children }: { icono: ReactNode; children: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-c10-faint">
      {icono}
      {children}
    </span>
  );
}

function Esqueleto() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-[560px] flex-col gap-4 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)]">
        <Cargando />
        <div className="flex-1 rounded-xl c10-sk" />
      </div>
      <div className="h-[160px] rounded-xl c10-sk shadow-[0_0_0_1px_var(--c10-line-card)]" />
    </div>
  );
}
