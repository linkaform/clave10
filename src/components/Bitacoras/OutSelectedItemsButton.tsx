import React, { useState } from "react";
import { Button } from "../ui/button";
import { DoorOpen, Printer } from "lucide-react";
import OutSelectedItemsModal from "./OutSelectedItemsModal";
import { useDoOutMany } from "@/hooks/bitacora/useDoOut";

type BitacoraSalida = {
  _id: string;
  row_id?: string;
  codigo_qr: string;
  ubicacion: string;
  caseta_entrada: string;
  status_visita: string;
  nombre_visitante: string;
};

const OutSelectedItemsButton = ({
  selectedItems,
  bitacoras,
  variant = "salida",
  onImprimir,
}: {
  selectedItems: { record_id: string; record_status?: string }[];
  /** Filas de la tabla: de aquí salen los datos de cada salida. */
  bitacoras?: BitacoraSalida[];
  variant?: "salida" | "imprimir";
  onImprimir?: () => void;
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const doOutMany = useDoOutMany();

  const allAreSalida =
    selectedItems.length > 0 &&
    selectedItems.every(
      (item) => item.record_status?.toLowerCase() === "salida",
    );

  // Una salida por registro: en Vehículos/Equipos varias filas pueden ser de la misma visita.
  const selectedIds = new Set(selectedItems.map((i) => i.record_id));
  const pendientes = [
    ...new Map(
      (bitacoras ?? [])
        .filter(
          (b) =>
            selectedIds.has(b.row_id ?? b._id) &&
            b.status_visita?.toLowerCase() === "entrada",
        )
        .map((b) => [b._id, b]),
    ).values(),
  ];

  const handleConfirm = () => {
    if (!bitacoras) {
      setIsModalOpen(false);
      return;
    }
    doOutMany.mutate(
      pendientes.map((b) => ({
        qr_code: b.codigo_qr,
        location: b.ubicacion,
        area: b.caseta_entrada,
        record_id: b._id,
        nombre: b.nombre_visitante,
      })),
      { onSettled: () => setIsModalOpen(false) },
    );
  };

  return (
    <>
      {variant === "imprimir" ? (
        <Button
          variant="outline"
          size="sm"
          onClick={onImprimir}
          className="bg-white text-blue-600 hover:bg-blue-50 active:scale-95 border-none font-bold rounded-lg shadow-md px-5 transition-all duration-200">
          <Printer className="h-4 w-4 mr-2" />
          Imprimir
        </Button>
      ) : (
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsModalOpen(true)}
            disabled={bitacoras ? pendientes.length === 0 : allAreSalida}
            className="bg-white text-blue-600 hover:bg-blue-50 active:scale-95 border-none font-bold rounded-lg shadow-md px-5 transition-all duration-200">
            <DoorOpen className="h-4 w-4 mr-2" />
            Dar salida
          </Button>
          <OutSelectedItemsModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            total={bitacoras ? pendientes.length : selectedItems.length}
            isLoading={doOutMany.isPending}
            onConfirm={handleConfirm}
          />
        </>
      )}
    </>
  );
};

export default OutSelectedItemsButton;