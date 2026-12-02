"use client";

import React, { useEffect, useRef, useMemo, useId } from "react";
import {
  MapContainer,
  Marker,
  CircleMarker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L, { latLngBounds } from "leaflet";
import "leaflet/dist/leaflet.css";
import "../app/map.css";
import osm from "@/app/map-config";
import useAuthStore from "@/store/useAuthStore";
import { Map } from "leaflet";
import { MapItem } from "./table/rondines/recorridos/table";

interface RecordData {
  id: number;
  folio: string;
  form_name: string;
  user_name: string;
  duration: string;
  geolocation?: [number, number];
  bubble_color?: string;
  [key: string]: any;
}

type Punto = { id: string | number; lat: number; lng: number; nombre?: string; foto?: string };
type MapaRutasProps = { map_data: MapItem[] ,areas?: any[]; spread?: boolean; numbered?: boolean; onMarkerClick?: (id: string | number) => void };

const overlap = (rect1: DOMRect, rect2: DOMRect): boolean =>
  !(rect1.right < rect2.left || rect1.left > rect2.right ||
    rect1.bottom < rect2.top || rect1.top > rect2.bottom);

const MyComponent: React.FC<{ prefix: string }> = ({ prefix }) => {
  const hideOverlappingTooltips = () => {
    const selector = `.myTooltip-${prefix}`;
    const tooltips = document.querySelectorAll<HTMLElement>(selector);
    const rects: DOMRect[] = [];
    const idListData: string[] = [];
    const idListGroup: string[] = [];
    const idListTooltip: string[] = [];

    tooltips.forEach((tip, i) => {
      const attrData = tip.querySelector(".toltip-data") as HTMLElement;
      const attrGroup = tip.querySelector(".toltip-group") as HTMLElement;
      const attrDiv = tip.querySelector(".tooltip-div") as HTMLElement;

      tip.style.visibility = "";
      attrData?.style.setProperty("display", "");
      attrGroup?.style.setProperty("display", "none");
      if (attrDiv?.getAttribute("singlecolor")) {
        tip.style.background = attrDiv.getAttribute("singlecolor")!;
      }
      rects[i] = tip.getBoundingClientRect();
      idListData[i] = attrData?.id;
      idListGroup[i] = attrGroup?.id;
      idListTooltip[i] = tip?.id;
    });

    tooltips.forEach((tip, i) => {
      let countRecords = 1;
      if (tip.style.visibility !== "hidden") {
        tooltips.forEach((_, j) => {
          if (j > i && overlap(rects[i], rects[j])) {
            countRecords += 1;
            tooltips[j].style.visibility = "hidden";
            const dEl = document.getElementById(idListData[i]);
            const gEl = document.getElementById(idListGroup[i]);
            const tEl = document.getElementById(idListTooltip[i]);
            if (dEl) dEl.style.display = "none";
            if (gEl) { gEl.style.display = "block"; gEl.textContent = `Records: ${countRecords}`; }
            if (tEl) tEl.style.background = "#99a3a4";
          }
        });
      }
    });
  };

  useMapEvents({ zoomend: hideOverlappingTooltips });
  return null;
};

// El scroll normal debe mover la pagina; el zoom solo con Ctrl/Cmd + rueda.
const CtrlWheelZoom = () => {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const point = map.mouseEventToContainerPoint(e);
      const zoom = map.getZoom() + (e.deltaY < 0 ? 1 : -1);
      map.setZoomAround(point, Math.min(Math.max(zoom, map.getMinZoom()), map.getMaxZoom()));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [map]);
  return null;
};

// Encuadra TODOS los puntos y reencuadra cuando el contenedor cambia de tamaño
// (el panel lateral se anima/redimensiona despues de montar el mapa).
const FitBounds = ({ points }: { points: [number, number][] }) => {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize();
      const bounds = latLngBounds(points);
      if (!bounds.isValid()) return;
      if (points.length === 1) map.setView(points[0], 17);
      else map.fitBounds(bounds, { padding: [40, 40], maxZoom: 19 });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map, points]);
  return null;
};

// Puntos que quedan a menos de SPREAD_PX pixeles (p. ej. varios checks hechos en el
// mismo lugar) se abren en abanico alrededor de su posicion real, para que todos se
// vean. Se recalcula con el zoom: al acercarse se separan solos y el abanico se quita.
const SPREAD_PX = 40;
function useSpreadPositions(points: [number, number][], enabled: boolean) {
  const map = useMap();
  const [zoom, setZoom] = React.useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  return useMemo(() => {
    const out = points.map((p) => ({ real: p, shown: p, moved: false }));
    if (!enabled) return out;
    const px = points.map((p) => map.project(p, zoom));
    const groups: number[][] = [];
    px.forEach((pt, i) => {
      const g = groups.find((members) => px[members[0]].distanceTo(pt) < SPREAD_PX);
      if (g) g.push(i);
      else groups.push([i]);
    });
    groups.forEach((members) => {
      if (members.length < 2) return;
      const center = px[members[0]];
      const radius = 30 + 5 * members.length;
      members.forEach((idx, k) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * k) / members.length;
        const pt = L.point(center.x + radius * Math.cos(angle), center.y + radius * Math.sin(angle));
        out[idx] = { real: points[idx], shown: (() => { const ll = map.unproject(pt, zoom); return [ll.lat, ll.lng] as [number, number]; })(), moved: true };
      });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, enabled, zoom, map]);
}

// Marcadores + ruta; vive dentro del MapContainer para poder leer el zoom.
const RouteLayer = ({
  records,
  instanceId,
  spread,
  numbered,
  getIcon,
  onMarkerClick,
}: {
  records: RecordData[];
  instanceId: string;
  spread: boolean;
  numbered: boolean;
  getIcon: (foto?: string, n?: number) => L.DivIcon;
  onMarkerClick?: (id: string | number) => void;
}) => {
  const pts = useMemo(() => records.map((r) => r.geolocation as [number, number]), [records]);
  const spreadPts = useSpreadPositions(pts, spread);
  return (
    <>
      <Polyline positions={spreadPts.map((p) => p.shown)} color="green" />
      {spreadPts.map((p, i) =>
        p.moved ? (
          <React.Fragment key={`lead_${i}`}>
            <Polyline positions={[p.real, p.shown]} color="#64748b" weight={1} dashArray="3 4" />
            <CircleMarker center={p.real} radius={3} pathOptions={{ color: "#fff", weight: 1, fillColor: "#475569", fillOpacity: 1 }} />
          </React.Fragment>
        ) : null,
      )}
      {records.map((obj, i) => (
        <Marker
          key={`${instanceId}_${obj.id}`}
          position={spreadPts[i].shown}
          icon={getIcon((obj as any).foto, numbered ? i + 1 : undefined)}
          eventHandlers={{ click: (e) => { e.originalEvent.stopPropagation(); onMarkerClick?.((obj as any).areaId); } }}
        >
          <Tooltip
            direction="right"
            offset={[8, -22]}
            className={`myTooltip myTooltip-${instanceId}`}
            interactive={false}
          >
            <div className="tooltip-div" style={{ pointerEvents: "none" }}>
              <span className="toltip-data text-xs font-medium whitespace-nowrap">
                {numbered ? `${i + 1}. ` : ""}{obj.folio}
              </span>
            </div>
          </Tooltip>
        </Marker>
      ))}
    </>
  );
};

const MapView = ({ map_data, spread = false, numbered = false, onMarkerClick }: MapaRutasProps) => {
  const user = useAuthStore();
  const instanceId = useId().replace(/:/g, "_");
  const mapKey = useMemo(
    () => instanceId + "_" + JSON.stringify(map_data?.map(i => i.id)),
    [instanceId, map_data]
  );


const puntos = useMemo<Punto[]>(() =>
  (map_data ?? [])
    .filter(item =>
      item.geolocation_area?.latitude &&
      item.geolocation_area?.longitude &&
      item.geolocation_area.latitude !== 0 &&
      item.geolocation_area.longitude !== 0
    )
    .map(item => ({
      id: item.id,
      nombre: item.nombre_area,
      lat: item.geolocation_area!.latitude,
      lng: item.geolocation_area!.longitude,
      foto: (item.foto_area as any)?.[0]?.file_url || "", 
    })),
  [map_data]
);

  const DEFAULT_ZOOM = 15;
  const mapRef = useRef<Map | null>(null);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  const center = puntos.length
    ? { lat: puntos[0].lat, lng: puntos[0].lng }
    : { lat: 19.4326, lng: -99.1332 };

  const records: RecordData[] = puntos.map((p, index) => ({
    id: index + 1,
    areaId: p.id,
    folio: p.nombre ?? `Área ${index + 1}`,
    form_name: p.nombre ?? "",
    user_name: "",
    duration: "",
    geolocation: [p.lat, p.lng],
    foto: p.foto || "",
  }));

  const getIcon = (foto?: string, n?: number) => {
    const badge = n
      ? `<div style="position:absolute;top:-8px;left:-8px;min-width:20px;height:20px;padding:0 4px;box-sizing:border-box;border-radius:10px;background:#2563eb;color:#fff;font:700 11px/16px sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35);">${n}</div>`
      : "";
    if (foto) {
      return L.divIcon({
        className: "",
        html: `<div style="position:relative;width:44px;height:44px;pointer-events:none;"><div style="
          width: 44px;
          height: 44px;
          border-radius: 10px;
          overflow: hidden;
          border: 2.5px solid white;
          box-shadow: 0 3px 8px rgba(0,0,0,0.25);
          pointer-events: none;
          box-sizing: border-box;
        ">
          <img 
            src="${foto}" onerror="this.onerror=null;this.src='/sin_imagen.png'"
            style="width:100%; height:100%; object-fit:cover; pointer-events:none;"
            draggable="false"
          />
        </div>${badge}</div>`,
        iconSize: [44, 44],
        iconAnchor: [22, 44],
        popupAnchor: [0, -44],
      });
    }
    return L.divIcon({
      className: "",
      html: `<div style="
        width: 32px;
        height: 32px;
        border-radius: 50%;
        background: #3b82f6;
        border: 2.5px solid white;
        box-shadow: 0 3px 8px rgba(0,0,0,0.25);
        pointer-events: none;
        color:#fff;font:700 12px/27px sans-serif;text-align:center;
      ">${n ?? ""}</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
  };

  const linePositions = useMemo<[number, number][]>(() => puntos.map(p => [p.lat, p.lng]), [puntos]);

  return (
    <article key={mapKey} style={{ height: "100%", width: "100%" }}>
      <MapContainer
        center={center}
        zoom={DEFAULT_ZOOM}
        ref={mapRef}
        maxZoom={22}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          url={user?.userIdSoter === 126 ? osm?.maptiler.url_126 : osm.maptiler.url}
          attribution={osm.maptiler.attribution}
          maxZoom={22}        
          maxNativeZoom={19} 
        />
        <FitBounds points={linePositions} />
        <CtrlWheelZoom />
        <MyComponent prefix={instanceId} />
        <RouteLayer records={records} instanceId={instanceId} spread={spread} numbered={numbered} getIcon={getIcon} onMarkerClick={onMarkerClick} />
      </MapContainer>
    </article>
  );
};

export default MapView;