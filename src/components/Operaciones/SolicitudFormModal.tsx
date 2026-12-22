"use client";

import * as React from "react";
import { TareaFormModal } from "./TareaFormModal";

type Props = Omit<React.ComponentProps<typeof TareaFormModal>, "mode">;

// Alta y edición de una solicitud de apoyo (spec operaciones-013) en Operaciones > Solicitudes. Es el
// modal de Tareas con solo los tipos de solicitud y sin título, prioridad, responsable ni fecha
// compromiso: quien captura elige Tipo y Oficina, llena los datos de su tipo, la descripción y los
// adjuntos, y la cuenta pone el resto (Configuración de Tareas > Tipos habilitados).
export function SolicitudFormModal(props: Props) {
  return <TareaFormModal {...props} mode="solicitudes" />;
}
