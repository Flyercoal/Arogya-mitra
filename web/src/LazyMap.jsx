// Loads Leaflet only when a map is actually shown — keeps the first page light on 2G/3G.
import { lazy, Suspense } from 'react';
const ClinicMap = lazy(() => import('./ClinicMap.jsx'));
export default function LazyMap(props) {
  return (
    <Suspense fallback={<div className="map" style={{ height: props.height || 460, display: 'grid', placeItems: 'center' }}><span className="spinner" /></div>}>
      <ClinicMap {...props} />
    </Suspense>
  );
}
