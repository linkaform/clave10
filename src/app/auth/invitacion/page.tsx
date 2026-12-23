// R-02 · Liga del correo de invitación (pública): aceptar con cuenta o pedir una.
import { Suspense } from "react";
import { InvitacionPublica } from "@/components/contratistas/relaciones/InvitacionPublica";

export default function InvitacionPage() {
  return (
    <Suspense>
      <InvitacionPublica />
    </Suspense>
  );
}
