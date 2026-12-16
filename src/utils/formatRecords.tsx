import { PhotoRecord, ListRecord } from "@/types/bitacoras";
import {
  mapBitacoraList,
  mapBitacoraListEquipos,
  mapBitacoraListVehiculos,
} from "@/mappers/bitacora.list.mapper";
import {
  mapBitacoraGrid,
  mapBitacoraGridEquipos,
  mapBitacoraGridVehiculos,
} from "@/mappers/bitacora.grid.mapper";
import { mapAsistenciaList } from "@/mappers/asistencia.list.mapper";
import { mapAsistenciaGrid } from "@/mappers/asistencia.grid.mapper";
import { mapRondinGrid } from "@/mappers/rondin.grid.mapper";
import { mapIncidenciaList } from "@/mappers/incidencias.list.mapper";
import { mapFallaList } from "@/mappers/fallas.list.mapper";
import { mapIncidenciaGrid } from "@/mappers/incidencias.grid.mapper";
import { mapFallaGrid } from "@/mappers/fallas.grid.mapper";
import { mapRondinIncidenciaList } from "@/mappers/incidencias.rondines.list.mapper";
import { mapRondinIncidenciaGrid } from "@/mappers/incidencias.rondines.grid.mapper";
import { mapCheckUbicacionGrid } from "@/mappers/check-ubicaciones.grid.mapper";
import { mapCheckUbicacionList } from "@/mappers/check-ubicaciones.list.mapper";

import { mapRondinBitacoraList } from "@/mappers/rondin.bitacora.list.mapper";
import { mapPaseGrid } from "@/mappers/pase.grid.mapper";
import { mapPaqueteriaGrid } from "@/mappers/paqueteria.grid.mapper";
import { mapArticuloConcesionadoGrid } from "@/mappers/concesionados.grid.mapper";
import { mapArticuloPerdidoGrid } from "@/mappers/perdidos.grid.mapper";
import { mapPaqueteriaList } from "@/mappers/paqueteria.list.mapper";
import { mapArticuloConcesionadoList } from "@/mappers/concesionados.list.mapper";
import { mapArticuloPerdidoList } from "@/mappers/perdidos.list.mapper";
import { mapNotaList } from "@/mappers/notas.list.mapper";
import { mapNotaGrid } from "@/mappers/notas.grid.mapper";
import { mapAreaGrid } from "@/mappers/areas.grid.mapper";
import { mapAreaList } from "@/mappers/areas.list.mapper";
import { mapUbicacionGrid } from "@/mappers/ubicaciones.grid.mapper";
import { mapUbicacionList } from "@/mappers/ubicaciones.list.mapper";
import { mapTransportistaBitacoraGrid } from "@/mappers/transportista.bitacora.grid.mapper";
import { mapTransportistaBitacoraList } from "@/mappers/transportista.bitacora.list.mapper";

const mappers_list: Record<string, (raw: any, base: any) => ListRecord> = {
  bitacora: mapBitacoraList,
  bitacoras_equipos: mapBitacoraListEquipos,
  bitacora_vehiculos: mapBitacoraListVehiculos,
  asistencia_personal: mapAsistenciaList,
  incidencia: mapIncidenciaList,
  falla: mapFallaList,
  rondin_incidencia: mapRondinIncidenciaList,
  check_ubicacion: mapCheckUbicacionList,
  rondin_bitacora: mapRondinBitacoraList,
  paqueteria: mapPaqueteriaList,
  concesionados: mapArticuloConcesionadoList,
  perdidos: mapArticuloPerdidoList,
  notas: mapNotaList,
  area: mapAreaList,
  ubicacion: mapUbicacionList,
  bitacora_transportista: mapTransportistaBitacoraList,
};

const mappers_grid: Record<string, (raw: any, base: any) => PhotoRecord> = {
  pase: mapPaseGrid,
  bitacora: mapBitacoraGrid,
  bitacoras_equipos: mapBitacoraGridEquipos,
  bitacora_vehiculos: mapBitacoraGridVehiculos,
  asistencia_personal: mapAsistenciaGrid,
  rondin: mapRondinGrid,
  incidencia: mapIncidenciaGrid,
  falla: mapFallaGrid,
  rondin_incidencia: mapRondinIncidenciaGrid,
  check_ubicacion: mapCheckUbicacionGrid,
  paqueteria: mapPaqueteriaGrid,
  concesionados: mapArticuloConcesionadoGrid,
  perdidos: mapArticuloPerdidoGrid,
  notas: mapNotaGrid,
  area: mapAreaGrid,
  ubicacion: mapUbicacionGrid,
  bitacora_transportista: mapTransportistaBitacoraGrid,
};

export type RegistryType =
  | "pase"
  | "bitacora"
  | "bitacora_vehiculos"
  | "bitacoras_equipos"
  | "asistencia_personal"
  | "rondin"
  | "incidencia"
  | "falla"
  | "check_ubicaciones"
  | "rondin_incidencia"
  | "check_ubicacion"
  | "rondin_bitacora"
  | "paqueteria"
  | "concesionados"
  | "perdidos"
  | "notas"
  | "area"
  | "ubicacion"
  | "bitacora_transportista";



export function formatListRecord(raw: any, type: RegistryType): ListRecord {
  const base = {
    id: raw?.row_id || raw?._id || raw?.id || "no-id",
    folio: raw?.folio || "S/F",
  };
  const mapper = mappers_list[type];
  if (!mapper) {
    return {
      ...base,
      title: "Registro Desconocido",
      description: "No se encontró un formateador para este tipo",
      images: [],
      status: "cerrado",
      modalDetailsList: [],
      rawData: [],
    };
  }
  return mapper(raw, base);
}

export function formatPhotoRecord(raw: any, type: RegistryType): PhotoRecord {
  const base = {
    id: raw?.row_id || raw?._id || raw?.id || "no-id",
    folio: raw?.folio || "S/F",
  };
  const mapper = mappers_grid[type];
  if (!mapper) {
    return {
      ...base,
      title: "Registro Desconocido",
      description: "No se encontró un formateador para este tipo",
      images: [],
      status: "cerrado",
      modalDetailsList: [],
      rawData: [],
    };
  }
  return mapper(raw, base);
}
