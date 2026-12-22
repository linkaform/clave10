"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import type { CountryCode } from "libphonenumber-js";
import {
  Building2,
  CalendarDays,
  CalendarX,
  Car,
  Clock,
  Hash,
  Laptop,
  Mail,
  MapPin,
  Phone,
  User,
  Users,
} from "lucide-react";
import MiembrosPase, { Miembro } from "@/components/miembros-del-pase";
import type { PassSelected } from "@/hooks/useGetCatologoPaseNoJwt";
import { formatEquipos, formatVehiculos } from "@/lib/utils";

/** Estatus del pase que se muestran con esta vista: hay pase, pero todavía no
 * (o ya no) hay QR que enseñar en el acceso. */
export const ESTATUS_PASE_SOLO_LECTURA = ["por_autorizar", "rechazado", "cancelado"];

const ESTATUS_INFO: Record<string, { label: string; aviso: string; badge: string }> = {
  por_autorizar: {
    label: "Por autorizar",
    aviso: "Este pase está esperando autorización.",
    badge: "bg-amber-500",
  },
  rechazado: {
    label: "Rechazado",
    aviso: "Este pase fue rechazado.",
    badge: "bg-red-600",
  },
  cancelado: {
    label: "Cancelado",
    //---rechazar_pase deja el pase en "cancelado"
    aviso: "Este pase fue cancelado o rechazado.",
    badge: "bg-gray-500",
  },
};

type Archivo = { file_url?: string; file_name?: string };

//---Solo URLs https: el link es público y el href no debe aceptar otro esquema
const esHttps = (url?: string) => typeof url === "string" && url.startsWith("https://");

const archivos = (value: unknown): Archivo[] => {
  if (Array.isArray(value)) return value.filter((a) => esHttps(a?.file_url));
  if (typeof value === "string" && esHttps(value)) return [{ file_url: value, file_name: "foto" }];
  return [];
};

export const estatusSoloLectura = (estatus?: string) =>
  ESTATUS_PASE_SOLO_LECTURA.includes((estatus ?? "").toLowerCase());

const Dato = ({ icon, label, value }: { icon: ReactNode; label: string; value?: ReactNode }) => {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="flex items-start gap-3">
      <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center shrink-0 text-blue-600">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[11px] uppercase font-semibold text-slate-400 tracking-wide">{label}</p>
        <p className="text-sm text-slate-800 font-medium break-words">{value}</p>
      </div>
    </div>
  );
};

interface Props {
  pase: PassSelected;
  miembros: Miembro[];
  pasePadreBadge?: ReactNode;
  defaultCountry?: CountryCode;
}

/** Detalle del pase sin QR, Wallet ni descarga: para pases por autorizar,
 * rechazados o cancelados. Solo lectura. */
export default function PaseDetalleSoloLectura({ pase, miembros, pasePadreBadge, defaultCountry }: Props) {
  const info = ESTATUS_INFO[(pase.estatus ?? "").toLowerCase()] ??{ label: pase.estatus, aviso: "", badge: "bg-gray-500" };
  const fotos = [
    ...archivos(pase.foto).map((a) => ({ ...a, titulo: "Fotografía" })),
    ...archivos(pase.identificacion).map((a) => ({ ...a, titulo: "Identificación" })),
  ];
  const vehiculos = formatVehiculos(pase.grupo_vehiculos ?? []);
  const equipos = formatEquipos(pase.grupo_equipos ?? []);
  const ubicaciones = pase.ubicacion ?? [];

  return (
    <div className="flex flex-col items-center justify-start gap-3 max-w-2xl mx-auto pb-10">
      <div className="w-full text-center">
        <h1 className="font-extrabold text-3xl text-slate-900 tracking-tight">{pase.nombre}</h1>
        <p className="text-slate-400 text-sm mt-1">
          Pase de entrada · {pase.tipo_de_pase || "Visita General"}
        </p>
      </div>

      <div className="w-full flex flex-col items-center gap-1.5 text-center">
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide text-white ${info.badge}`}>
          {info.label}
        </span>
        {info.aviso && <p className="text-sm text-slate-500">{info.aviso}</p>}
      </div>

      <div className="w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4">
          <Dato icon={<Hash size={15} />} label="Folio" value={pase.folio} />
          <Dato icon={<User size={15} />} label="Visita a" value={pase.visita_a?.[0]?.nombre} />
          <Dato
            icon={<MapPin size={15} />}
            label={ubicaciones.length > 1 ? "Ubicaciones" : "Ubicación"}
            value={ubicaciones.join(", ")}
          />
          <Dato icon={<Building2 size={15} />} label="Empresa" value={pase.empresa} />
          <Dato icon={<Phone size={15} />} label="Teléfono" value={pase.telefono} />
          <Dato icon={<Mail size={15} />} label="Email" value={pase.email} />
          <Dato icon={<CalendarDays size={15} />} label="Fecha de expedición" value={pase.fecha_de_expedicion} />
          <Dato icon={<CalendarX size={15} />} label="Fecha de caducidad" value={pase.fecha_de_caducidad} />
          <Dato icon={<Clock size={15} />} label="Límite de accesos" value={pase.limite_de_acceso || undefined} />
        </div>
      </div>

      {fotos.length > 0 && (
        <div className="w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
          <div className="grid grid-cols-2 gap-4">
            {fotos.map((f, idx) => (
              <a
                key={`${f.file_url}-${idx}`}
                href={f.file_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col gap-1.5">
                <p className="text-[11px] uppercase font-semibold text-slate-400 tracking-wide">{f.titulo}</p>
                <Image
                  src={f.file_url!}
                  alt={f.titulo}
                  width={240}
                  height={180}
                  className="w-full h-40 object-cover rounded-lg border border-slate-100"
                />
              </a>
            ))}
          </div>
        </div>
      )}

      {vehiculos.length > 0 && (
        <div className="w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 mb-3">
            <Car size={15} className="text-blue-600" /> Vehículos
          </p>
          <ul className="flex flex-col gap-2 text-sm text-slate-700">
            {vehiculos.map((v, idx) => (
              <li key={idx}>
                {[v.tipo, v.marca, v.modelo, v.color].filter(Boolean).join(" · ")}
                {v.placas && <span className="text-slate-500"> — Placas {v.placas}</span>}
                {v.estado && <span className="text-slate-500"> ({v.estado})</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {equipos.length > 0 && (
        <div className="w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 mb-3">
            <Laptop size={15} className="text-blue-600" /> Equipos
          </p>
          <ul className="flex flex-col gap-2 text-sm text-slate-700">
            {equipos.map((e, idx) => (
              <li key={idx}>
                {[e.tipo, e.nombre, e.marca, e.modelo, e.color].filter(Boolean).join(" · ")}
                {e.serie && <span className="text-slate-500"> — Serie {e.serie}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {pasePadreBadge && <div className="w-full">{pasePadreBadge}</div>}

      {miembros.length > 0 && (
        <div className="w-full">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 mb-3">
            <Users size={15} className="text-blue-600" /> Acompañantes
          </p>
          <MiembrosPase
            miembros={miembros}
            setMiembros={() => {}}
            rowErrors={{}}
            setRowErrors={() => {}}
            defaultCountry={defaultCountry}
            modo="ver"
            showArrow={true}
          />
        </div>
      )}
    </div>
  );
}
