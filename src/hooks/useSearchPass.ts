import { Imagen } from "@/components/upload-Image"
import { addNewVisit, exitRegister, getAccessAssets, searchAccessPass } from "@/lib/access"
import { Equipo, Vehiculo } from "@/lib/update-pass"
import { errorMsj } from "@/lib/utils"
import { useAccessStore } from "@/store/useAccessStore"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useState } from "react"
import { useBoothStore } from "@/store/useBoothStore"
import { Miembro } from "@/components/miembros-del-pase"
import { buscarQrCaseta, esQrEmpleado, QR_PREFIJO_EMPLEADO } from "@/services/contratistas/empresa"
import type { QrCaseta } from "@/types/contratistas"


export interface SearchAccessPass {
  empresa: any[]
  curp: string
  config_dia_de_acceso: string
  visita_a_departamento: any[][]
  visita_a_user_id: any[][]
  fecha_de_expedicion: string
  grupo_instrucciones_pase: any[]
  motivo_visita: string
  comentario: any[]
  folio: string
  grupo_vehiculos: Vehiculo[]
  status_pase: string
  visita_a_puesto: any[][]
  tipo_movimiento: string
  ubicacion: string[]
  nombre: string
  telefono: string
  email: string
  limitado_a_dias: string | string[]
  grupo_areas_acceso: any[]
  foto: Imagen[]
  gafete_id: any
  estatus: string
  visita_a_email: any[][]
  grupo_equipos: Equipo[]
  ultimo_acceso: any[]
  identificacion: Imagen[]
  visita_a: any[]
  locker_id: any
  certificaciones: any[]
  fecha_de_caducidad: Date
  tipo_de_pase: string
  _id: string
  qr_pase: QrPase[]
  link:string
  limite_de_acceso?: number;
  total_entradas?:string;
  anfitrions_data?:any;
  habilitar_vehiculo:string
  acompanantes_grupo?: Miembro[]
  acompanantes_pases?:Miembro[]
  /** Solo cuando el QR es de un empleado de contratista (ver buscarQrCaseta). */
  tipo?: "empleado"
  empleado_caseta?: Extract<QrCaseta, { es_empleado: true }>
}



export interface QrPase {
  file_name: string
  file_url: string
  file: string
}

/** ¿El código que no es un pase es el id de un empleado de contratista? (QR sin "EMP:"). */
const esEmpleadoSinPrefijo = async (codigo: string) => {
  if (!/^[0-9a-f]{24}$/i.test(codigo.trim())) return false
  try {
    return (await buscarQrCaseta(`${QR_PREFIJO_EMPLEADO}${codigo.trim()}`)).es_empleado
  } catch {
    return false // cuenta sin Contratistas, o no se pudo preguntar: queda el error del pase
  }
}

// assetsLocation: ubicación de los catálogos (visita a, perfiles); por default la de la caseta.
export const useSearchPass = (enable:boolean, cat?:string, assetsLocation?:string) => {
  const { area, location } = useBoothStore();
  const assetsLoc = assetsLocation || location;
  const [loading,setLoading]=useState(false)
  const { passCode , setPassCode, clearPassCode} = useAccessStore()
  const queryClient = useQueryClient()

  const {
    data: searchPass,
    isLoading,
    error,
    isFetching,
    refetch,
  } = useQuery<SearchAccessPass>({
    queryKey: ["serchPass",area, location, passCode],
    enabled:!!(area && location && passCode),
    // El QR de un empleado vence y puede rechazarse por algo pasajero: no se guarda.
    // Tampoco lo que no se encontró: al escanearlo otra vez tiene que buscarse de nuevo.
    staleTime: (query) => (esQrEmpleado(passCode ?? "") || !(query.state.data as SearchAccessPass | undefined)?._id ? 0 : Infinity),
    gcTime: esQrEmpleado(passCode ?? "") ? 0 : Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false, 
    queryFn: async () => {
      // QR de empleado (contratistas, prefijo EMP:): se evalúa en Sanic.
      // Cualquier otro QR es un pase y sigue el flujo de siempre.
      if (esQrEmpleado(passCode)) {
        try {
          const qr = await buscarQrCaseta(passCode)
          if (qr.es_empleado) {
            return { tipo: "empleado", _id: qr.empleado.id, tipo_movimiento: qr.tipo_movimiento,
                     empleado_caseta: qr } as SearchAccessPass
          }
          toast.error("El QR no corresponde a un empleado de esta cuenta.")
        } catch (e) {
          toast.error(`Error al buscar empleado: ${e instanceof Error ? e.message : e}`)
        }
        clearPassCode()
        return {}
      }
      const data = await searchAccessPass(area??"", location??"", passCode)
      const textMsj = errorMsj(data) 
      if (textMsj){
        if (await esEmpleadoSinPrefijo(passCode)) {
          // Si mientras tanto escanearon otro código, ese es el que vale.
          if (useAccessStore.getState().passCode === passCode) setPassCode(`${QR_PREFIJO_EMPLEADO}${passCode.trim()}`) // vuelve a buscar, ya como empleado
          return {}
        }
        toast.error(`Error al buscar pase, Error: ${textMsj.text}`);
        clearPassCode()
        return {}
      }else {
        // setPassCode(passCode)
        return data ? data?.response?.data : {};
      }
    },
  })




  const { data: assets, isLoading: assetsLoading } = useQuery<any>({
    queryKey: ["getAssetsAccess", cat, assetsLoc],
    enabled: !!assetsLoc && enable,
    queryFn: async () => {
        const cached = localStorage.getItem(`assets_${assetsLoc}`);
        if (cached) {
            return JSON.parse(cached);
        }
        
        const data = await getAccessAssets(assetsLoc ?? "", cat)
        const result = data.response?.data || {}
        localStorage.setItem(`assets_${assetsLoc}`, JSON.stringify(result));
        return result;
    },
    staleTime: Infinity,        
    gcTime: Infinity,           
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,  
    refetchOnMount: false,
});

  const exitRegisterAccess = useMutation({
    mutationFn: async () => {
      const data = await exitRegister(area??"", location??"", passCode)
      return data.response?.data || []
    },
    onMutate: () => {
      setLoading(true)
    },
    onSuccess: (response: any) => {
      console.log("exitRegisterAccess:", response)

      queryClient.invalidateQueries({ queryKey: ["searchPass"] })
    },
    onError: (err) => {
      console.log(err)
    },
    onSettled: () => {
      setLoading(false)
    },
  })

  const fetchAccessAssets = useMutation({
    mutationFn: async () => {
      const data = await getAccessAssets(location??"")

      return data.response?.data || []
    },
    onMutate: () => {
      setLoading(true)
    },
    onSuccess: (response: any) => {
      console.log("Error Obteniendo los assets", response)
    },
    onError: (err) => {
      console.log("Error Obteniendo los assets", err)
    },
    onSettled: () => {
      setLoading(false)
    },
  })



     const registerNewVisit = useMutation({
      mutationFn: ({ location, access_pass }: { location: string; access_pass: any }) => addNewVisit(location, access_pass),
      onMutate: () => { setLoading(true);},
      onSuccess: (response) => {
        const id = response?.response?.data?.json?.id;
    
        if (id) {
          setPassCode(id);
          console.log("ID de la nueva visita guardado en passCode:", id);
        } else {
          console.error("No se encontró el ID en la respuesta.");
        }
        queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] === 'searchPass'
        });
        queryClient.invalidateQueries({ queryKey: ["getTemporaryPasses"] });
        

      },
    
      onError: (error: any) => {
        console.error("Error registrando nueva visita:", error);
      },
      onSettled: () => {
        setLoading(false);
      },
    });
    

  return {
    /* Obtener Acceso */
    searchPass,
    isLoading,
    loading,
    error,
    isFetching,
    refetch,

    /* Registrar Salida */
    exitRegisterAccess,

    /* obtener assets registrar visita */
    fetchAccessAssets,

    /* nueva visita */
    registerNewVisit,


    /* assets visita */
    assets,
    assetsLoading
  }
}












