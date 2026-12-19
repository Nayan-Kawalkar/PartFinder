"use client";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { t } from "@/lib/i18n";
import type { MapProps, PickerProps, Point, ShortageProps } from "./map";

const FACTORY_ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="display:inline;vertical-align:-2px;margin-right:4px"><path d="M2 22V10l6 4v-4l6 4V3h6v19z"/></svg>';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const pin = (tone: string, label: string, active = false, factory = false) =>
  L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="pin pin-${tone}${active ? " pin-active" : ""}"><b${factory ? ' style="border-radius:2px"' : ""}>${factory ? FACTORY_ICON : ""}${esc(label)}</b><i></i></div>` });
const here = L.divIcon({ className: "", iconSize: [0, 0], html: '<div class="here"></div>' }); // a dot, so it never hides a seller next door
const radar = L.divIcon({ className: "", iconSize: [0, 0], html: '<div class="radar"><span></span><span></span></div>' });

function Fit({ lat, lng, radiusM }: { lat: number; lng: number; radiusM: number }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize();
      map.fitBounds(L.latLng(lat, lng).toBounds(radiusM * 2), { animate: false, padding: [4, 4] });
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(map.getContainer());
    return () => watch.disconnect();
  }, [map, lat, lng, radiusM]);
  return null;
}

const Tiles = () => <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />;

export function SellerMapInner({ center, radiusM, pins, activeId, onSelect, searching }: MapProps) {
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={12} scrollWheelZoom zoomSnap={0.25}>
      <Tiles />
      <Fit lat={center.lat} lng={center.lng} radiusM={radiusM} />
      <Circle center={[center.lat, center.lng]} radius={radiusM} pathOptions={{ color: "#1e3a8a", weight: 2, dashArray: "6 6", fillOpacity: 0.05 }} interactive={false} />
      {searching && <Marker position={[center.lat, center.lng]} icon={radar} interactive={false} keyboard={false} />}
      <Marker position={[center.lat, center.lng]} icon={here} title={t("map.you")} zIndexOffset={-100} />
      {pins.map((p) => (
        <Marker key={p.id} position={[p.lat, p.lng]} icon={pin(p.tone, p.label, p.id === activeId, p.factory)} title={p.name} zIndexOffset={p.id === activeId ? 1000 : 0} eventHandlers={{ click: () => onSelect?.(p.id) }} />
      ))}
    </MapContainer>
  );
}

function Clicks({ onChange }: Pick<PickerProps, "onChange">) {
  useMapEvents({ click: (e) => onChange({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}
const CLOSE = 14;
const NAGPUR: Point = { lat: 21.1458, lng: 79.0882 };
/** Comes closer after the first rough tap, so the next one can be exact. */
function Follow({ lat, lng }: Point) {
  const map = useMap();
  useEffect(() => { map.setView([lat, lng], Math.max(map.getZoom(), CLOSE)); }, [map, lat, lng]);
  return null;
}
export function PickerInner({ value, onChange }: PickerProps) {
  return (
    <MapContainer center={value ?? NAGPUR} zoom={value ? CLOSE : 11}>
      <Tiles />
      <Clicks onChange={onChange} />
      {value && <Follow {...value} />}
      {value && <Marker position={value} icon={pin("factory", t("map.here"))} draggable title={t("map.here")} eventHandlers={{ dragend: (e) => { const p = (e.target as L.Marker).getLatLng(); onChange({ lat: p.lat, lng: p.lng }); } }} />}
    </MapContainer>
  );
}

/** Shows every area, with room around the edge for the circles. */
function FitAll({ points }: { points: Point[] }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat},${p.lng}`).join(";");
  useEffect(() => {
    const fit = () => {
      map.invalidateSize();
      if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])).pad(0.25), { animate: false });
      else map.setView(points[0] ?? NAGPUR, points.length ? 13 : 11, { animate: false });
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(map.getContainer());
    return () => watch.disconnect();
  }, [map, key]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` stands for the points
  return null;
}

/** One circle per industrial area: bigger and darker where more parts were asked for (G1). */
export function ShortageMapInner({ areas, activeArea, onSelect }: ShortageProps) {
  const max = Math.max(1, ...areas.map((a) => a.requests));
  return (
    <MapContainer center={NAGPUR} zoom={11} scrollWheelZoom zoomSnap={0.25}>
      <Tiles />
      <FitAll points={areas} />
      {areas.map((a) => {
        const share = a.requests / max;
        const active = a.area === activeArea;
        return (
          <CircleMarker
            key={a.area}
            center={[a.lat, a.lng]}
            radius={14 + 22 * Math.sqrt(share)}
            pathOptions={{ color: "#c81e1e", weight: active ? 4 : 1.5, fillColor: "#c81e1e", fillOpacity: 0.18 + 0.4 * share }}
            eventHandlers={{ click: () => onSelect?.(a.area) }}
          >
            <Tooltip permanent direction="center" className="shortage-label" interactive={false}>{a.requests}</Tooltip>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
