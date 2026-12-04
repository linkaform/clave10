import { Suspense } from "react";
import { ConectarCuenta } from "@/components/contratistas/relaciones/ConectarCuenta";

export default function ConectarPage() {
  return (
    <Suspense fallback={null}>
      <ConectarCuenta />
    </Suspense>
  );
}
