"use client";
// ME-03 · "Nuevo empleado": elegir alta manual o carga masiva.
// Diseño: plataforma.dc.html, emModeOpen (~4418–4436).
import type { ReactNode } from "react";
import { Files, UserPlus } from "lucide-react";
import { Modal } from "@/components/contratistas/ui";

function Opcion({ icono, titulo, texto, onClick }: { icono: ReactNode; titulo: string; texto: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3.5 rounded-xl bg-c10-surface p-4 text-left outline-none shadow-[0_0_0_1px_var(--c10-line)] transition-[box-shadow,background-color] duration-150 hover:bg-c10-acc-s hover:shadow-[0_0_0_1px_var(--c10-acc)] focus-visible:shadow-[0_0_0_2px_var(--c10-acc)]"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-c10-acc-l text-c10-acc [&_svg]:size-5">{icono}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold text-c10-title">{titulo}</span>
        <span className="text-[13px] leading-snug text-c10-meta">{texto}</span>
      </span>
    </button>
  );
}

export function ModalNuevoEmpleado({
  abierto, onCerrar, onManual, onMasiva,
}: { abierto: boolean; onCerrar: () => void; onManual: () => void; onMasiva: () => void }) {
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} ancho={480} titulo="Nuevo empleado" descripcion="Elige cómo quieres dar de alta a los empleados.">
      <div className="flex flex-col gap-3 pb-2">
        <Opcion icono={<UserPlus />} titulo="Alta manual" texto="Registra un empleado nuevo con sus documentos y datos generales." onClick={onManual} />
        <Opcion icono={<Files />} titulo="Carga masiva" texto="Descarga la plantilla y sube un solo archivo con todos los empleados." onClick={onMasiva} />
      </div>
    </Modal>
  );
}
