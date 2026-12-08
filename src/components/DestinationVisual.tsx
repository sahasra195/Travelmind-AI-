import React, { useState } from 'react';
import { Compass } from 'lucide-react';
import { isSafeImageUrl } from '../utils/urlValidation.ts';

interface DestinationVisualProps {
  imageUrl: string | null;
  name: string;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
  className?: string;
}

export const DestinationVisual: React.FC<DestinationVisualProps> = ({
  imageUrl,
  name,
  country,
  latitude,
  longitude,
  className = 'h-52 w-full',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = imageUrl && isSafeImageUrl(imageUrl) ? imageUrl : null;

  if (safeUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#E0F2FE] ${className}`}>
        <img
          src={safeUrl}
          alt={`${name}, ${country}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:transform-none"
        />
      </div>
    );
  }

  const coordsLabel =
    typeof latitude === 'number' && typeof longitude === 'number'
      ? `${Math.abs(latitude).toFixed(2)}°${latitude >= 0 ? 'N' : 'S'} · ${Math.abs(longitude).toFixed(2)}°${longitude >= 0 ? 'E' : 'W'}`
      : country;

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#E0F2FE] via-[#F0F9FF] to-[#DBEAFE] flex flex-col justify-between p-5 ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 320 180"
        className="absolute inset-0 h-full w-full opacity-45 pointer-events-none"
        preserveAspectRatio="none"
      >
        <path
          d="M0,120 Q80,65 160,105 T320,85"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="1.25"
        />
        <path
          d="M0,145 Q95,90 190,125 T320,115"
          fill="none"
          stroke="#2563EB"
          strokeWidth="1"
          strokeOpacity="0.4"
        />
        <circle cx="255" cy="48" r="26" fill="none" stroke="#38BDF8" strokeWidth="1" strokeDasharray="3 3" />
      </svg>

      <div className="relative z-10 flex items-center justify-between">
        <span className="text-xs font-medium text-[#2563EB] font-mono-num">{coordsLabel}</span>
        <Compass className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
      </div>

      <div className="relative z-10">
        <p className="text-xs font-medium text-[#0369A1]">{country}</p>
        <p className="text-lg font-bold text-[#0F172A] tracking-tight leading-snug">{name}</p>
      </div>
    </div>
  );
};
