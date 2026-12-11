// [EXTERNAL — free, no API key] Map tiles from OpenStreetMap (tile.openstreetmap.org),
// rendered with Leaflet. Only tile images are fetched; no user data is sent.
import { MapContainer, TileLayer, CircleMarker, Popup, useMap, useMapEvents } from 'react-leaflet';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import { swatch } from './ui.jsx';

function FitTo({ points, center }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [30, 30], maxZoom: 14 });
    else if (center) map.setView(center, 13);
  }, [JSON.stringify(points), center?.[0], center?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function ClickPick({ onPick }) {
  useMapEvents({ click: (e) => onPick?.({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }) });
  return null;
}

export default function ClinicMap({ clinics = [], me, onPick, pick, height = 460, center }) {
  const pts = clinics.map((c) => [c.lat, c.lng]);
  if (me) pts.push([me.lat, me.lng]);
  const c0 = center || (me ? [me.lat, me.lng] : pts[0]) || [26.8467, 80.9462];
  return (
    <div className="map" style={{ height }}>
      <MapContainer center={c0} zoom={12} style={{ height: '100%' }} scrollWheelZoom={!!onPick}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitTo points={pts} center={c0} />
        {me && <CircleMarker center={[me.lat, me.lng]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: '#2b6cb0', fillOpacity: 1 }}><Popup>You are here</Popup></CircleMarker>}
        {clinics.map((c) => (
          <CircleMarker key={c.id} center={[c.lat, c.lng]} radius={9} pathOptions={{ color: '#fff', weight: 2, fillColor: swatch(c.id), fillOpacity: 1 }}>
            <Popup><b>{c.name}</b><br />{c.address}<br /><Link to={`/clinic/${c.id}`}>Book →</Link></Popup>
          </CircleMarker>
        ))}
        {pick && <CircleMarker center={[pick.lat, pick.lng]} radius={10} pathOptions={{ color: '#fff', weight: 3, fillColor: '#C8553D', fillOpacity: 1 }} />}
        {onPick && <ClickPick onPick={onPick} />}
      </MapContainer>
    </div>
  );
}
