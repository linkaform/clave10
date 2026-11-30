"use client";
// Generales de una empresa en lectura: datos fiscales, REPSE, actividad económica,
// acta constitutiva, trabajadores registrados y contactos. R-05 la usa para el
// detalle de un cliente/contratista (solo el representante legal); ME-01 le agregará
// la edición. Diseño: plataforma.dc.html, empIsGen (~2457) y empresaVals (~8476).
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
}

export function GeneralesEmpresa({ empresa: e, cargando, soloRepresentante = false, onVerEmpleados }: GeneralesEmpresaProps) {
  if (!e) return cargando ? <Esqueleto /> : null;
  const contactos = contactosVisibles(e.contactos ?? [], soloRepresentante);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="flex min-w-0 flex-col gap-4 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)]">
        <h2 className="m-0 text-base font-semibold text-c10-title">Información de la empresa</h2>
        <div className="grid items-start gap-4 min-[900px]:grid-cols-2">
          <DatosFiscales e={e} />
          <RegistroRepse repse={e.repse} />
        </div>
        <ActividadEconomica e={e} />
        <div className="grid items-start gap-4 min-[900px]:grid-cols-2">
          <ActaConstitutiva acta={e.acta} />
          <Trabajadores n={e.trabajadores_registrados} onVer={onVerEmpleados} />
        </div>
      </section>
      <Contactos contactos={contactos} />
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

function RegistroRepse({ repse }: { repse?: Repse }) {
  const est = ESTATUS_REPSE[repse?.estatus ?? "Sin REPSE"];
  const v = repse?.folio && repse.fin ? vigenciaRepse(repse) : null;
  return (
    <Bloque icono={<ShieldCheck />} titulo="Registro REPSE" extra={<ChipEstado texto={est.texto} tono={est.tono} className="ml-auto" />}>
      {!repse?.folio || !v ? (
        <p className="m-0 text-sm text-c10-meta">Sin registro REPSE.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 min-[500px]:grid-cols-2">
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

function ActividadEconomica({ e }: { e: Empresa }) {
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
          Solo se pueden celebrar contratos de servicio dentro de estas actividades. Cualquier otra es subcontratación
          prohibida por el artículo 12 de la LFT.
        </p>
      )}
    </Bloque>
  );
}

function ActaConstitutiva({ acta }: { acta: Empresa["acta"] }) {
  const filas = datosActa(acta);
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

function Trabajadores({ n, onVer }: { n?: number | null; onVer?: () => void }) {
  return (
    <Bloque icono={<UsersRound />} titulo="Trabajadores registrados">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-2xl font-semibold tabular-nums text-c10-title">
          {n === null || n === undefined ? <Vacio /> : n.toLocaleString("es-MX")}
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
        <div className="flex-1 animate-pulse rounded-xl bg-c10-sunken" />
      </div>
      <div className="h-[160px] animate-pulse rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]" />
    </div>
  );
}
