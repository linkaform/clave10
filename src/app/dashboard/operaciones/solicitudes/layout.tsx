import { MainLayout } from "@/components/Layout/MainLayout";
import { Metadata } from "next";
import { RequireMenuAccess } from "@/components/menus-admin/require-menu-access";

export const metadata: Metadata = {
  title: "Solicitudes",
};

export default function OperacionesSolicitudesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <MainLayout>
      <RequireMenuAccess requiredKey="solicitudes">{children}</RequireMenuAccess>
    </MainLayout>
  );
}
