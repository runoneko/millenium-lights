import { useEffect, useRef } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { CONFIG } from '../config';
// A small, still map of one venue (same OpenFreeMap tiles as the atlas). Loaded only when the venue page is opened.
export default function VenueMap({ lon, lat, label }: { lon: number; lat: number; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dead = false, map: import('maplibre-gl').Map | null = null;
    import('maplibre-gl').then(gl => {
      if (dead || !box.current) return;
      try {
        map = new gl.Map({ container: box.current, center: [lon, lat], zoom: 14.2, interactive: false, attributionControl: false, style: CONFIG.MAP_STYLE_URL });
        const pin = document.createElement('div'); pin.className = 'venue-pin'; pin.innerHTML = '<i></i>';
        new gl.Marker({ element: pin }).setLngLat([lon, lat]).addTo(map);
        map.addControl(new gl.AttributionControl({ compact: true }));
      } catch { /* no WebGL: the grid underneath stays */ }
    }).catch(() => {});
    return () => { dead = true; map?.remove(); };
  }, [lon, lat]);
  return <div ref={box} className="venue-map" role="img" aria-label={label} />;
}
