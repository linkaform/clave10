/* eslint-disable react-hooks/exhaustive-deps */
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";

import SearchInput from "../search-input";
import { Dispatch, SetStateAction, useEffect, useState } from "react";
import Image from "next/image";
import { esHexadecimal } from "@/lib/utils";
import { toast } from "sonner";
import { useAccessStore } from "@/store/useAccessStore";
import { usePasses } from "@/hooks/usePasses";
import { useBoothStore } from "@/store/useBoothStore";
import { ArrowRight } from "lucide-react";

// La lista trae los pases activos y los "por autorizar" (también pueden entrar).
const ESTATUS_PASE: Record<string, { label: string; className: string }> = {
  activo: { label: "Activo", className: "bg-green-100 text-green-700 font-bold" },
  por_autorizar: { label: "Por autorizar", className: "bg-gray-200 text-gray-700 font-bold" },
};

const EstatusPase = ({ estatus }: { estatus?: string }) => {
  const valor = String(estatus ?? "").toLowerCase();
  if (!valor) return null;
  const { label, className } = ESTATUS_PASE[valor] ?? {
    label: valor.replace(/_/g, " "),
    className: "bg-gray-100 text-gray-600 font-medium capitalize",
  };
  return (
    <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs ${className}`}>
      {label}
    </span>
  );
};

interface ActivePassesModalProps {
  title: string;
  children: React.ReactNode;
  setOpen: Dispatch<SetStateAction<boolean>>;
  open: boolean;
  input: string;
}

export const ActivePassesModal: React.FC<ActivePassesModalProps> = ({
  title,
  children,
  open,
  setOpen,
  input,
}) => {
  const { location, area } = useBoothStore();
  const { setPassCode, passCode } = useAccessStore();
  const [searchText, setSearchText] = useState("");

  const { data: activePasses, isLoadingPasses } = usePasses(location??"", area??"");

  useEffect(() => {
    if (open) {
      setSearchText(input);
    } else {
      const timeout = setTimeout(() => setSearchText(""), 300);
      return () => clearTimeout(timeout);
    }
  }, [open, input]);

  const filteredTemporaryPasses = (search: string) =>
    activePasses?.filter((item: any) =>
      item.nombre?.toLowerCase().includes(search?.toLowerCase())
    );

  // url_padre es el link al pase padre; su _id es el último segmento.
  const extraerIdDeUrl = (url?: string): string | null => {
    if (!url) return null;
    const partes = url.split("/").filter(Boolean);
    return partes[partes.length - 1] || null;
  };

  const handleSelectPass = (item: any) => {
    if (esHexadecimal(item._id) && item._id !== passCode) {
      setPassCode(item._id);
      setSearchText("");
      setOpen(false);
    } else {
      toast.error("Escoge un pase diferente...");
    }
  };


  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild onClick={() => setOpen(true)}>
        {children}
      </DialogTrigger>

      <DialogContent className="max-w-xl flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-2xl text-center font-bold my-5">
            {title}
          </DialogTitle>
        </DialogHeader>

        {isLoadingPasses ? (
          <div className="flex flex-col justify-center items-center min-h-[50vh]">
            <div className="mb-3 font-semibold text-gray-500">
              Cargando información...
            </div>
            <div className="w-16 h-16 border-8 border-gray-300 border-t-blue-500 rounded-full animate-spin"></div>
          </div>
        ) : (
          <>
            <SearchInput
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />

            <div className="flex-1 overflow-y-auto max-h-[500px] space-y-0 border-t border-b mt-2">
              {filteredTemporaryPasses(searchText)?.length === 0 ? (
                <div className="text-center text-lg text-gray-500 py-10">
                  No hay resultados disponibles
                </div>
              ) : (
                filteredTemporaryPasses(searchText)?.map((item: any) => {
                  const avatarUrl =
                    item?.foto?.[0]?.file_url || "/nouser.svg";
                  // Pase de acompañante: mismo estilo que en Pases en Proceso.
                  const esVinculado = !!item.tiene_padre;

                  return (
                    <div
                      key={item._id}
                      className={`flex items-center justify-between px-4 py-4 border-b cursor-pointer transition-colors ${
                        esVinculado ? "bg-blue-50 hover:bg-blue-100" : "hover:bg-gray-100"
                      }`}
                      onClick={() => handleSelectPass(item)}
                    >
                      <div className="flex items-center space-x-4 min-w-0">
                        <div
                          className={`relative w-14 h-14 rounded-full overflow-hidden border-2 shrink-0 ${
                            esVinculado ? "border-blue-300" : "border-transparent"
                          }`}
                        >
                          <Image
                            src={avatarUrl}
                            alt={item.nombre || "Sin nombre"}
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{item.nombre}</p>
                          <div className="flex flex-wrap items-center gap-1">
                            <EstatusPase estatus={item.estatus} />
                            {esVinculado && (
                              <span className="inline-block mt-1 text-[10px] font-bold text-white bg-blue-600 px-2 py-0.5 rounded-full whitespace-nowrap">
                                Pase vinculado
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {esVinculado && item.url_padre && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const padreId = extraerIdDeUrl(item.url_padre);
                            if (padreId) handleSelectPass({ _id: padreId });
                          }}
                          className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors ml-3"
                        >
                          Ver pase padre
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
