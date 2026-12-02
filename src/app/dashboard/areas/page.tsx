"use client";

import { Suspense } from "react";
import { AreasExplorer } from "@/components/Areas/AreasExplorer";

export default function AreasPage() {
  return (
    <Suspense fallback={null}>
      <AreasExplorer />
    </Suspense>
  );
}
