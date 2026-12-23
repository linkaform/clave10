"use client";
// MX-03 · Notificar incumplimientos: por fila, masivo o por requerimiento. Carga los
// destinatarios (get_incumplimientos), abre el modal de F0-15 con el motivo sugerido y
// envía (notificar_incumplimientos: correo al representante legal + aviso en el portal).
// Ficha: lkf-claude, contratistas_mx03_notificar.md. Diseño: plataforma.dc.html, ccNtf
// (~2921) y openN / ntf (~5891). En masivo, el modal deja buscar y quitar destinatarios.
//
//   const n = useNotificarIncumplimientos({ periodo: "2026" });
//   <Matriz onNotificar={(ids) => n.abrir(ids)} … />
//   {n.modal}
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ModalNotificar, descripcionNotificar } from "@/components/contratistas/ligar";
import { avisar } from "@/components/contratistas/ui";
import { getIncumplimientos, notificarIncumplimientos } from "@/services/contratistas";
import type { DestinatarioIncumplimiento, Id } from "@/types/contratistas";

interface Abierto {
  items: DestinatarioIncumplimiento[];
  motivo: string;
  requerimiento?: { id: Id; nombre: string };
}

export function useNotificarIncumplimientos({ periodo }: { periodo: string }) {
  const qc = useQueryClient();
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  const [cargando, setCargando] = useState(false);
  /** "Alerta enviada" en esta sesión (el back también guarda ultima_notificacion). */
  const [enviadas, setEnviadas] = useState<Set<string>>(new Set());

  const abrir = async (relacionIds: Id[], requerimiento?: { id: Id; nombre: string }) => {
    if (!relacionIds.length || cargando) return;
    setCargando(true);
    try {
      const r = await getIncumplimientos(relacionIds, requerimiento?.id);
      const items = r.items.filter((i) => i.total > 0);
      if (!items.length) return avisar("No hay incumplimientos que notificar", "info");
      setAbierto({ items, motivo: items.length === 1 ? items[0].mensaje_sugerido : r.mensaje_sugerido, requerimiento });
    } catch (e) {
      avisar(`No se pudieron cargar los incumplimientos: ${(e as Error).message}`);
    } finally {
      setCargando(false);
    }
  };

  const enviar = async (motivo: string, ids: Id[]) => {
    if (!abierto || !ids.length) return;
    const r = await notificarIncumplimientos(ids, motivo, abierto.requerimiento?.id);
    setEnviadas((s) => new Set([...s, ...r.items.map((i) => i.relacion_id)]));
    qc.invalidateQueries({ queryKey: ["contratistas", "relaciones"] });
    qc.invalidateQueries({ queryKey: ["contratistas", "incumplimientos"] });
    ids.forEach((id) => qc.invalidateQueries({ queryKey: ["contratistas", "relacion", id] }));
  };

  const n = abierto?.items.length ?? 0;
  const modal = abierto && (
    <ModalNotificar
      abierto
      onCerrar={() => setAbierto(null)}
      descripcion={
        abierto.requerimiento && n === 1
          ? descripcionNotificar({ cuantos: 1, documento: abierto.requerimiento.nombre })
          : descripcionNotificar({ cuantos: n, periodo })
      }
      destinatarios={abierto.items.map((i) => ({
        id: i.relacion_id,
        razonSocial: i.contratista.razon_social,
        representante: i.destinatario?.nombre ?? "Sin correo registrado",
        correo: i.destinatario?.email ?? "solo aviso en el portal",
        incumplimientos: i.total,
        detalle: i.incumplimientos.map((g) => g.requerimiento.nombre),
      }))}
      motivoInicial={abierto.motivo}
      onEnviar={enviar}
    />
  );

  return { abrir, cargando, modal, enviadas };
}
