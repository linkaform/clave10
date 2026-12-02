"use client";

import { Printer } from "lucide-react";
import Swal from "sweetalert2";
import { toast } from "sonner";
import { useGetPdfMutation } from "@/hooks/usetGetPdf";
import useAuthStore from "@/store/useAuthStore";
import { errorMsj, imprimirUrlEnIframe } from "@/lib/utils";

const TEMPLATE_PDF_RONDIN = 590;

/** Boton Imprimir del detalle del rondin (el mismo en la pantalla Rondines y en la lista del recorrido). */
export function ImprimirRondinButton({ rondin }: { rondin: { id?: string; folio?: string } | null }) {
  const { userParentId } = useAuthStore();
  const { refetch } = useGetPdfMutation(
    rondin?.id ?? "",
    TEMPLATE_PDF_RONDIN,
    userParentId || 0,
    `Bitacora_de_Rondines_${rondin?.folio ?? ""}`,
  );

  if (!rondin) return null;

  const imprimir = async () => {
    Swal.fire({
      title: "Preparando documento",
      html: "Cargando PDF para imprimir...",
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => Swal.showLoading(),
    });
    const aviso = (texto: any) =>
      toast.warning(`Error al imprimir: ${texto}`, { style: { background: "#f97316", color: "#fff" } });
    try {
      const result = await refetch();
      const downloadUrl = result.data?.response?.data?.json?.download_url;
      if (downloadUrl) {
        await imprimirUrlEnIframe(downloadUrl, () => Swal.close());
        Swal.close();
      } else {
        await new Promise((resolve) => setTimeout(resolve, 600));
        Swal.close();
        aviso(errorMsj(result.data)?.text);
      }
    } catch (err) {
      Swal.close();
      aviso(errorMsj(err));
    }
  };

  return (
    <button
      type="button"
      title="Imprimir"
      className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 transition-all shadow-sm"
      onClick={imprimir}
    >
      <Printer className="w-4 h-4" />
      Imprimir
    </button>
  );
}
