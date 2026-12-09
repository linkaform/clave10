import {
  ColumnDef, 
} from "@tanstack/react-table";
import { Eye } from "lucide-react";
import { LoadingModal } from "@/components/modals/loading-modal";
import { useState } from "react";
import { EditarPaqueteria } from "@/components/modals/editar-paqueteria";
import { DevolucionPaqModal } from "@/components/modals/entregar-paqueteria";
import ViewImage from "@/components/modals/view-image";
import { Imagen } from "@/components/upload-Image";
import { EstatusBadge } from "@/components/estatus-badge";
import { PhotoGridCardModal } from "@/components/Bitacoras/PhotoGrid/PhotoGridCardModal";
import { mapPaqueteriaGrid } from "@/mappers/paqueteria.grid.mapper";
import { PaqueteriaActionButtons } from "@/components/Bitacoras/Paqueteria/customAction";
import { safeTextSortingFn } from "@/lib/utils";


export interface Paquete_record {
  folio: string
  _id: string
  ubicacion_paqueteria: string,
  area_paqueteria: string,
  fotografia_paqueteria: Imagen[],
  descripcion_paqueteria: string,
  quien_recibe_paqueteria: string,
  guardado_en_paqueteria:string,
  fecha_recibido_paqueteria: string,
  fecha_entregado_paqueteria: string,
  estatus_paqueteria: string, 
  entregado_a_paqueteria: string,
  fotografia_entrega_paqueteria?: Imagen[],
  firma_entrega_paqueteria?: Imagen[],
  proveedor: string
}


const OptionsCell: React.FC<{ row: any }> = ({ row}) => {
  	const paquete = row.original;
    const [showLoadingModal, setShowLoadingModal] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
  
    const record = mapPaqueteriaGrid(paquete, {});
  return (
    <div className="flex space-x-2">
      <div className="cursor-pointer" title="Ver Paquete" onClick={() => setIsModalOpen(true)}>
        <Eye className="w-5 h-5" />
      </div> 
      <PhotoGridCardModal
        record={record}
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        badges={[
          { label: "", value: record?.visit_type || "", customClass: "bg-purple-100 text-[#9159F4] text-xs font-semibold" },
          { label: "", value: `#${record?.folio || ""}`, customClass: "bg-c10-blue-light text-[#2987F7] text-xs font-semibold" },
        ]}
      >
        <PaqueteriaActionButtons paquete={paquete} />
      </PhotoGridCardModal>

      	<LoadingModal isOpen={showLoadingModal} text="Cargando..."/>

      	<EditarPaqueteria 
        	title="Editar Paqueteria"
        	data={paquete} setShowLoadingModal={setShowLoadingModal} showLoadingModal={showLoadingModal}/>

      {paquete.estatus_paqueteria !=="entregado" &&
       	<DevolucionPaqModal 
            title="Entregar paquete"
            data={paquete} />
      }
    </div>
  );
};


export const paqueteriaColumns: ColumnDef<Paquete_record>[] = [
    {
		id: "options",
		header: "Opciones",
		cell: ({ row }) => {
			
			return <OptionsCell row={row} key={row.original._id} />;
		},
		enableSorting: false,
		enableHiding: false,
	}, {
    accessorKey: "folio",
    header: "Folio",
    cell: ({ row }) => (
      <div className="capitalize">{row.getValue("folio")}</div>
    ),
    enableSorting: true,
    sortingFn: safeTextSortingFn,
  },
  {
    accessorKey: "quien_recibe_paqueteria",
    header: "Destinatario",
    cell: ({ row }) => (
      <div className="capitalize">{row.getValue("quien_recibe_paqueteria")}</div>
    ),
    enableSorting: true,
    sortingFn: safeTextSortingFn,
  },
    {
      accessorKey: "descripcion_paqueteria",
      header: "Descripcion",
      cell: ({ row }) => (
        <div className="capitalize truncate max-w-xs w-44">{row.getValue("descripcion_paqueteria")}</div>
      ),
      enableSorting: true,
      sortingFn: safeTextSortingFn,
    },
    {
      accessorKey:"foto_perdido",
      header:"Fotografía",
      cell: ({ row }) => {
        let foto = null
        if(row.original.fotografia_paqueteria){
          foto = row.original?.fotografia_paqueteria.length==0 ? [{file_url:"/package.svg", file_name:""}]: row.original.fotografia_paqueteria
        }
        return <ViewImage imageUrl={foto?? []} />;
      },
      enableSorting: false,
    },
    {
      accessorKey: "guardado_en_paqueteria",
      header: "Locker",
      cell: ({ row }) => (
        <div className="capitalize">{row.getValue("guardado_en_paqueteria")}</div>
      ),
      enableSorting: true,
      sortingFn: safeTextSortingFn,
    },
    {
      accessorKey: "estatus_paqueteria",
      header: "Estatus",
      cell: ({ row }) => <EstatusBadge estatus={row.getValue("estatus_paqueteria")} />,
      enableSorting: true,
      sortingFn: safeTextSortingFn,
    },
    {
      accessorKey: "fecha_recibido_paqueteria",
      header: "Fecha de entrega",
      cell: ({ row }) => (
        <div className="capitalize">{row.getValue("fecha_recibido_paqueteria")}</div>
      ),
      enableSorting: true,
      sortingFn: safeTextSortingFn,
    },
    {
      accessorKey: "fecha_entregado_paqueteria",
      header: "Fecha de devolucion",
      cell: ({ row }) => (
        <div>{row.getValue("fecha_entregado_paqueteria")}</div>
      ),
      enableSorting: true,
      sortingFn: safeTextSortingFn,
    },
 	{
		accessorKey: "proveedor",
		header: "Proveedor",
		cell: ({ row }) => (
		  <div className="capitalize">{row.getValue("proveedor")}</div>
		),
		enableSorting: true,
		sortingFn: safeTextSortingFn,
	  },

  ];
  