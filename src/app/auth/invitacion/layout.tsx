import { BasicLayout } from "@/components/Layout/BasicLayout";
import React from "react";

export const metadata = {
  title: "Invitación",
};

export default function InvitacionLayout({ children }: { children: React.ReactNode }) {
  return <BasicLayout>{children}</BasicLayout>;
}
