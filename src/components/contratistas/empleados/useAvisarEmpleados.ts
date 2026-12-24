"use client";
// MX-04 · Campana de Cumplimiento › Empleados y Sesiones: manda el aviso (correo y bandeja
// del empleado) y marca "Alerta enviada" solo a quien de verdad le llegó.
import { useCallback, useState } from "react";
import { avisar } from "@/components/contratistas/ui";
import { notificarEmpleados } from "@/services/contratistas";
import { textoNotificado } from "./cumplimientoEmpleados";
import { textoNotificadoSesiones } from "./sesionesEmpleados";

const nombres = (l: { nombre: string }[]) =>
  l.length > 3 ? `${l.slice(0, 3).map((x) => x.nombre).join(", ")} y ${l.length - 3} más` : l.map((x) => x.nombre).join(", ");

export function useAvisarEmpleados(tipo: "documentos" | "sesiones") {
  const [enviadas, setEnviadas] = useState<Set<string>>(new Set());
  const [enviando, setEnviando] = useState(false);

  const notificar = useCallback(async (ids: string[]) => {
    if (!ids.length || enviando) return;
    setEnviando(true);
    try {
      const r = await notificarEmpleados(ids, tipo);
      if (r.enviados.length) {
        setEnviadas((s) => new Set([...s, ...r.enviados.map((x) => x.id)]));
        const texto = tipo === "documentos" ? textoNotificado : textoNotificadoSesiones;
        const [uno] = r.enviados;
        avisar(r.enviados.length === 1 ? texto(uno.nombre, uno.pendientes) : `Se notificó a ${r.enviados.length} empleados`, "exito");
      }
      if (r.sin_aviso.length) avisar(`No se pudo avisar a ${nombres(r.sin_aviso)}: sin correo ni usuario, o falló el envío`);
      if (!r.enviados.length && !r.sin_aviso.length) avisar("No hay pendientes que notificar", "info");
    } catch (e) {
      avisar(`No se pudo enviar el aviso: ${(e as Error).message}`);
    } finally {
      setEnviando(false);
    }
  }, [tipo, enviando]);

  return { enviadas, notificar };
}
