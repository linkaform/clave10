"use client";

import { Suspense } from "react";
import { UbicacionesExplorer } from "@/components/Ubicaciones/UbicacionesExplorer";

export default function UbicacionesPage() {
  return (
    <Suspense fallback={null}>
      <UbicacionesExplorer />
    </Suspense>
  );
}
