"use client";

import { useMemo } from "react";
import { PhotoGridView } from "@/components/Bitacoras/PhotoGrid/PhotoGridView";
import { PhotoRecord } from "@/types/bitacoras";
import { formatPhotoRecord } from "@/utils/formatRecords";
import { AutorizarPaseAcciones } from "@/components/pases/autorizar-pase-acciones";

interface PasesGridProps {
  pases: any[];
  isLoading?: boolean;
}

export default function PasesGrid({ pases, isLoading }: PasesGridProps) {
  const records: PhotoRecord[] = useMemo(
    () => (pases ?? []).map((p) => formatPhotoRecord(p, "pase")),
    [pases],
  );

  return (
    <PhotoGridView
      isLoading={isLoading}
      skeleton
      records={records}
      modalActions={(record) => {
        const raw = (record as any)?.rawData;
        return raw?._id ? (
          <div className="mt-4">
            <AutorizarPaseAcciones pase={raw} variante="botones" />
          </div>
        ) : null;
      }}
    />
  );
}
