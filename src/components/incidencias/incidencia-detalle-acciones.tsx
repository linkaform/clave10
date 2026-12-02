"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IncidenciaDetalle } from "@/components/incidencias/incidencia-detalle";
import { EditarIncidenciaModal } from "@/components/modals/editar-incidencia";
import { EliminarIncidenciaModal } from "@/components/modals/delete-incidencia-modal";
import { descargarPdfIncidencia } from "@/lib/get-pdf-incidencias";
import { useIncidenciasPermisos } from "@/hooks/Incidencias/useIncidenciasPermisos";

type Props = Omit<React.ComponentProps<typeof IncidenciaDetalle>, "onEditar" | "onImprimir" | "onEliminar">;

/**
 * IncidenciaDetalle con editar / imprimir / eliminar resueltos aqui, para abrirlo desde cualquier
 * pantalla (p. ej. desde un rondin) con los mismos botones que en la pantalla de Incidencias.
 */
export function IncidenciaDetalleConAcciones(props: Props) {
  const { canDelete } = useIncidenciasPermisos();
  const qc = useQueryClient();
  // Se guarda la incidencia para los modales (al eliminar el panel se cierra).
  const [seleccionada, setSeleccionada] = useState<any | null>(null);
  const [editando, setEditando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [tab, setTab] = useState("datos");
  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ["getIncidenciaById"] });
    qc.invalidateQueries({ queryKey: ["getListIncidencias"] });
  };

  return (
    <>
      <IncidenciaDetalle
        {...props}
        onEditar={(inc) => {
          // El panel se queda abierto detras del modal; al guardar se refresca (refrescar).
          setSeleccionada(inc);
          setEditando(true);
        }}
        onImprimir={(inc) => descargarPdfIncidencia(inc)}
        onEliminar={
          canDelete
            ? (inc) => {
                setSeleccionada(inc);
                props.onOpenChange(false);
                setEliminando(true);
              }
            : undefined
        }
      />
      {editando && seleccionada && (
        <EditarIncidenciaModal
          title="Editar Incidencia"
          selectedIncidencia={seleccionada.incidencia}
          data={seleccionada}
          modalEditarAbierto={editando}
          setModalEditarAbierto={(o) => { setEditando(o); if (!o) refrescar(); }}
          onClose={() => { setEditando(false); refrescar(); }}
          tab={tab}
          setTab={setTab}
        />
      )}
      {eliminando && seleccionada && (
        <EliminarIncidenciaModal
          title="Eliminar Incidencias"
          arrayFolios={[seleccionada.folio]}
          modalEliminarAbierto={eliminando}
          setModalEliminarAbierto={(o) => { setEliminando(o); refrescar(); }}
        />
      )}
    </>
  );
}
