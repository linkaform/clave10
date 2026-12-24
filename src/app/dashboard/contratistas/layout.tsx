import { MainLayout } from "@/components/Layout/MainLayout";
import { Metadata } from "next";
import React from "react";
import { USE_CONTRATISTAS_MOCKS } from "@/services/contratistas/client";

export const metadata: Metadata = {
  title: "Contratistas",
};

export default function ContratistasLayout({ children }: { children: React.ReactNode }) {
  return (
    <MainLayout>
      {USE_CONTRATISTAS_MOCKS && (
        <p role="status" className="bg-amber-100 px-4 py-2 text-sm font-medium text-amber-800 min-[1080px]:px-6">
          Modo demo: los datos son de ejemplo y lo que guardes no llega a la cuenta.
        </p>
      )}
      {children}
    </MainLayout>
  );
}
