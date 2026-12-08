import React, { useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation } from 'lucide-react';

export interface MapMarkerPoint {
  id: string | number;
  name: string;
  lat: number;
  lng: number;
  subtitle?: string;
}

interface DestinationMapProps {
  center: { lat: number; lng: number };
  title: string;
  markers?: MapMarkerPoint[];
  heightClass?: string;
}

const MarkerWithInfo: React.FC<{ point: MapMarkerPoint; isMain?: boolean }> = ({
  point,
  isMain = false,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: point.lat, lng: point.lng }}
        onClick={() => setOpen(true)}
        title={point.name}
      >
        <Pin
          background={isMain ? '#2563EB' : '#38BDF8'}
          borderColor={isMain ? '#1E40AF' : '#0284C7'}
          glyphColor="#FFFFFF"
          scale={isMain ? 1.15 : 0.95}
        />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)} maxWidth={220}>
          <div className="p-1 text-[#0F172A]">
            <p className="font-semibold text-sm">{point.name}</p>
            {point.subtitle && <p className="text-xs text-slate-600 mt-0.5">{point.subtitle}</p>}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const InnerMapView: React.FC<DestinationMapProps> = ({
  center,
  title,
  markers = [],
  heightClass = 'h-80',
}) => {
  const isLoaded = useApiIsLoaded();
  const status = useApiLoadingStatus();

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <MapFallbackCard
        center={center}
        title={title}
        markers={markers}
        heightClass={heightClass}
        note="Interactive Google Map could not be loaded with the current API key configuration."
      />
    );
  }

  return (
    <div className={`relative w-full rounded-2xl overflow-hidden border border-[#E0F2FE] bg-[#F8FAFC] ${heightClass}`}>
      {!isLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#F0F9FF] text-sm text-slate-600 z-10">
          Loading interactive map...
        </div>
      )}
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={center}
        defaultZoom={12}
        gestureHandling="cooperative"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <MarkerWithInfo
          point={{ id: 'primary', name: title, lat: center.lat, lng: center.lng, subtitle: 'Destination center' }}
          isMain
        />
        {markers.map((m) => (
          <MarkerWithInfo key={m.id} point={m} />
        ))}
      </GoogleMap>
    </div>
  );
};

const MapFallbackCard: React.FC<DestinationMapProps & { note: string }> = ({
  center,
  title,
  markers = [],
  heightClass = 'h-80',
  note,
}) => (
  <div
    className={`w-full rounded-2xl border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] to-white p-6 flex flex-col justify-between ${heightClass}`}
  >
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-[#2563EB]">
          <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Coordinates View</span>
        </div>
        <h4 className="text-lg font-bold text-[#0F172A] mt-1">{title}</h4>
        <p className="text-xs font-mono-num text-slate-600 mt-0.5">
          {center.lat.toFixed(4)}, {center.lng.toFixed(4)}
        </p>
      </div>
      <MapPin className="h-6 w-6 text-[#38BDF8] shrink-0" aria-hidden="true" />
    </div>

    {markers.length > 0 && (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 my-3 overflow-y-auto max-h-36">
        {markers.slice(0, 4).map((m) => (
          <div key={m.id} className="rounded-xl bg-white/90 border border-[#E0F2FE] px-3 py-2">
            <p className="text-xs font-semibold text-[#0F172A] truncate">{m.name}</p>
            <p className="text-[11px] font-mono-num text-slate-500">
              {m.lat.toFixed(3)}, {m.lng.toFixed(3)}
            </p>
          </div>
        ))}
      </div>
    )}

    <p className="text-xs text-slate-600">{note}</p>
  </div>
);

export const DestinationMap: React.FC<DestinationMapProps> = (props) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey || !apiKey.trim()) {
    return (
      <MapFallbackCard
        {...props}
        note="Configure VITE_GOOGLE_MAPS_API_KEY in Settings > Secrets to enable interactive Google Maps pins."
      />
    );
  }

  return (
    <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="US">
      <InnerMapView {...props} />
    </APIProvider>
  );
};
