import React, { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation } from 'lucide-react';
import { StoreSettings } from '../types';

interface StoreLocationMapProps {
  storeSettings: StoreSettings;
}

interface ResolvedPlace {
  lat: number;
  lng: number;
  name: string;
  address: string;
}

const StoreMapInner: React.FC<{ storeSettings: StoreSettings }> = ({ storeSettings }) => {
  const placesLib = useMapsLibrary('places');
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const [resolved, setResolved] = useState<ResolvedPlace | null>(null);
  const searchedRef = useRef(false);

  const hasAdminCoords =
    typeof storeSettings.mapLat === 'number' &&
    typeof storeSettings.mapLng === 'number' &&
    storeSettings.mapLat !== 0 &&
    storeSettings.mapLng !== 0;

  useEffect(() => {
    if (hasAdminCoords) {
      setResolved({
        lat: storeSettings.mapLat as number,
        lng: storeSettings.mapLng as number,
        name: storeSettings.businessName,
        address: storeSettings.locationText,
      });
      return;
    }

    if (!placesLib || searchedRef.current) return;
    searchedRef.current = true;

    let cancelled = false;
    placesLib.Place.searchByText({
      textQuery: 'Mithoo Business Center, Nairobi, Kenya',
      fields: ['displayName', 'formattedAddress', 'location'],
    })
      .then(
        (res: {
          places?: Array<{
            displayName?: string | null;
            formattedAddress?: string | null;
            location?: { lat: () => number; lng: () => number } | null;
          }>;
        }) => {
          if (cancelled) return;
          const place = res.places?.[0];
          if (place?.location) {
            setResolved({
              lat: place.location.lat(),
              lng: place.location.lng(),
              name: place.displayName || 'Mithoo Business Center',
              address: place.formattedAddress || 'Mithoo Business Center, Nairobi, Kenya',
            });
          }
        }
      )
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (/RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|Quota|429/i.test(msg)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Places lookup error:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [
    placesLib,
    hasAdminCoords,
    storeSettings.mapLat,
    storeSettings.mapLng,
    storeSettings.businessName,
    storeSettings.locationText,
  ]);

  if (!resolved) {
    return (
      <div className="w-full h-[380px] rounded-2xl border border-white/10 bg-[#0B0F18] flex flex-col items-center justify-center p-6 text-center space-y-3">
        <MapPin className="w-8 h-8 text-[#2F7DFF]" />
        <div className="text-sm font-medium text-white">CAF HUB CENTRE</div>
        <p className="text-xs text-slate-400 max-w-sm">
          {storeSettings.locationText}. Loading verified Google Maps pin for Mithoo Business
          Center...
        </p>
      </div>
    );
  }

  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${resolved.lat},${resolved.lng}`
  )}`;

  return (
    <div className="relative w-full h-[380px] rounded-2xl overflow-hidden border border-white/10">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: resolved.lat, lng: resolved.lng }}
        defaultZoom={16}
        gestureHandling="greedy"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <AdvancedMarker
          ref={markerRef}
          position={{ lat: resolved.lat, lng: resolved.lng }}
          title="CAF HUB CENTRE — Mithoo Business Center"
          onClick={() => setInfoOpen(true)}
        >
          <Pin background="#2F7DFF" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
        </AdvancedMarker>

        {infoOpen && marker && (
          <InfoWindow anchor={marker} onCloseClick={() => setInfoOpen(false)} maxWidth={260}>
            <div className="text-slate-900 p-1 space-y-1">
              <div className="font-semibold text-sm">CAF HUB CENTRE</div>
              <div className="text-xs text-slate-600">{resolved.address}</div>
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline pt-1"
              >
                <Navigation className="w-3 h-3" />
                <span>Open in Google Maps</span>
              </a>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
};

export const StoreLocationMap: React.FC<StoreLocationMapProps> = ({ storeSettings }) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div className="w-full h-[380px] rounded-2xl border border-white/10 bg-[#0B0F18] flex flex-col items-center justify-center p-6 text-center space-y-2">
        <MapPin className="w-8 h-8 text-[#2F7DFF]" />
        <p className="text-sm font-medium text-white">CAF HUB CENTRE · Mithoo Business Center</p>
        <p className="text-xs text-slate-400">
          Nairobi, Kenya — Google Maps key can be enabled in AI Studio settings.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="en" region="KE">
      <StoreMapInner storeSettings={storeSettings} />
    </APIProvider>
  );
};
