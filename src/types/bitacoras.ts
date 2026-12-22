import { Imagen } from "@/components/upload-Image";

export interface FilterOption {
  label: string;
  value: string;
}

export interface FilterConfig {
  defaultDisplayOpen?: boolean;
  label: string;
  type: "multiple" | "single" | "search" | "multiselect";
  options: FilterOption[];
  storeLocations?: string[];
  key: string;
}

export type PhotoStatus =
  | "completado"
  | "en_proceso"
  | "cerrado"
  | "entrada"
  | "salida";
export type ListStatus =
  | "completado"
  | "en_proceso"
  | "cerrado"
  | "entrada"
  | "salida";

export interface PhotoRecord {
  id: string;
  folio?: string;
  visit_type?: string;
  title: string;
  /** Badge chico junto al título (ej. "+1 artículo"). */
  titleBadge?: string;
  description: string;
  images: string[];
  /** Etiqueta de cada imagen (mismo orden que `images`), se muestra sobre la foto. */
  imageLabels?: string[];
  status: PhotoStatus;
  statusLabel?: string;
  /** Clases para el badge de estatus de la tarjeta; pisa el color de EstatusBadge. */
  statusClassName?: string;
  /** Clases extra para la card del grid (ej. pases cancelados en rojo). */
  cardClassName?: string;
  detailsList?: DetailsListItem[];
  modalDetailsList?: DetailsListItem[];
  rawData?: any;
  vehiculos?: Vehiculo[];
  equipos?: Equipo[];
}

export interface Vehiculo {
  tipo: string;
  marca_vehiculo: string;
  modelo_vehiculo: string;
  placas: string;
  color: string;
  nombre_estado: string;
  color_code?: string;
  imagen?: string;
  foto_vehiculo?: Imagen[];
}

export interface Equipo {
  tipo_equipo: string;
  marca_articulo: string;
  modelo_articulo: string;
  nombre_articulo: string;
  numero_serie: string;
  color_articulo: string;
  color_code?: string;
  imagen?: string;
  foto_equipo?: Imagen[];
}
export type ModalType = "rondines" | "normal" | "rondines_v2" | "incidencia" | "incidencia_rondin" | "art_concesionado";

export interface ListRecord {
  id: string;
  folio?: string;
  visit_type?: string;
  title: string;
  /** Badge chico junto al título (ej. "+1 artículo"). */
  titleBadge?: string;
  description: string;
  images: string[];
  status: PhotoStatus;
  badgesList?: BadgesListItem[];
  detailsList?: DetailsListItem[];
  modalDetailsList?: DetailsListItem[];
  vehiculos?: Vehiculo[];
  equipos?: Equipo[];
  rawData?: any;
  map_data?: AreaItem[]
  areas?: MapDataItem[]
  devolucionProgreso?: {
    devueltas: number;
    total: number;
    porcentaje: number;
  };
}
export interface MapDataItem {
  nombre_area: string;
  geolocation_area: {
    latitude: number;
    longitude: number;
  };
  id: string;
}
export interface FotoArea {
  file_name: string;
  file_url: string;
}

export interface GeolocalizacionArea {
  latitude: number;
  longitude: number;
}

export interface AreaItem {
  rondin_area: string;
  geolocalizacion_area_ubicacion: GeolocalizacionArea[];
  area_tag_id: string[];
  foto_area: FotoArea[];
  tipo_de_area?: string;
  area_state?: string;
  area_status?: string;
  folio?: string;
  record_id?: string;
  ubicacion?: string;
}

export interface CardConfiguration {
  tagPosition?: "sup-izq" | "sup-der" | "inf-izq" | "inf-der";
  folioTag?: boolean;
}

export interface BadgesListItem {
  isEstatus: any;
  label: string;
  customClass?: string;
}

export interface DetailsListItem {
  label?: string;
  icon: React.ReactNode;
  value: React.ReactNode | string[];
  customClass?: string;
}

export interface PhotoCardProps {
  headerBadge?: string;
  titleCard?: string;
  descriptionCard?: string;
  record: PhotoRecord;
  cardConfig?: CardConfiguration;
  onClick?: (record: any) => void;
  children?: React.ReactNode | ((record: any) => React.ReactNode);
  isSelected?: boolean;
  onSelect?: (record: any) => void;
  isSelectionMode?: boolean;
}

export interface ListCardProps {
  titleCard?: string;
  descriptionCard?: string;
  record: ListRecord;
  cardConfig?: CardConfiguration;
  onClick?: (record: any) => void;
  children?: React.ReactNode | ((record: any) => React.ReactNode);
  isSelected?: boolean;
  onSelect?: (record: any) => void;
  isSelectionMode?: boolean;
  devolucionProgreso?: {
    devueltas: number;
    total: number;
    porcentaje: number;
  };
}

export interface PhotoListViewProps {
  isLoading?: boolean;
  records: PhotoRecord[];
  onRecordClick?: (record: PhotoRecord) => void;
  children?: React.ReactNode | ((record: PhotoRecord) => React.ReactNode);
  filtersConfig: FilterConfig[];
  externalFilters?: FilterState;
  onExternalFiltersChange?: (filters: FilterState) => void;
  hideSidebar?: boolean; // Nueva prop
  onSelectionChange?: (
    selectedItems: { record_id: string; record_status?: string }[],
  ) => void;
  renderCustomActions?: (
    selectedItems: { record_id: string; record_status?: string }[],
  ) => React.ReactNode;
  modalActions?: (record: PhotoRecord | null) => React.ReactNode;
}

export interface PhotoGridViewProps {
  isLoading?: boolean;
  records: PhotoRecord[];
  onRecordClick?: (record: PhotoRecord) => void;
  children?: React.ReactNode | ((record: PhotoRecord) => React.ReactNode);
  filtersConfig: FilterConfig[];
  externalFilters?: FilterState;
  onExternalFiltersChange?: (filters: FilterState) => void;
  hideSidebar?: boolean; // Nueva prop
  onSelectionChange?: (
    selectedItems: { record_id: string; record_status?: string }[],
  ) => void;
  renderCustomActions?: (
    selectedItems: { record_id: string; record_status?: string }[],
  ) => React.ReactNode;
  showStatusBadge?: boolean,
  modalActions?: (record: PhotoRecord | null) => React.ReactNode;
}

export interface FilterState {
  dynamic: Record<string, string | string[]>;
  dateFilter?: string;
  date1?: Date | "";
  date2?: Date | "";
}

export interface FiltersPanelProps {
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  filtersConfig?: FilterConfig[];
  stats?: {
    personas_dentro: number;
    salidas_registradas: number;
  };
  filtroUbicacion?:boolean
  hideFecha?: boolean
  /** Si se pasa, muestra el botón "<" junto al título para colapsar el panel acoplado. */
  onCollapse?: () => void
}

export interface Visitor {
  id: string;
  code: string;
  name: string;
  profile: string;
  status: "entrada" | "salida";
  datetime: string;
  visitTo: string;
  visitToRole?: string;
  visitToDepartment?: string;
  company: string;
  photo: string;
  idPhoto?: string;
  location: string;
  caseta?: string;
  passId?: string;
  // Additional details for modal
  document?: string;
  phone?: string;
  email?: string;
  vehicle?: string;
  plates?: string;
  authorizedBy?: string;
  badge?: string;
}

export interface Action {
  label: string;
  icon?: React.ReactNode;
  onClick: (
    selectedItems: { record_id: string; record_status?: string }[],
  ) => void;
  variant?:
    | "default"
    | "destructive"
    | "outline"
    | "secondary"
    | "ghost"
    | "link";
}
