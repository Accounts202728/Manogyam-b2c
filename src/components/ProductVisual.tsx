import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { ArtworkKind } from '../types/store';
import { getProductImageSrc, isRemoteCatalogPhoto } from '../utils/display';

interface ProductVisualProps {
  productId?: string;
  image?: string;
  artworkKind?: ArtworkKind;
  alt: string;
  className?: string;
  priority?: boolean;
}

export function ProductVisual({
  productId,
  image,
  artworkKind,
  alt,
  className,
  priority = false,
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);
  const resolvedImage = getProductImageSrc({
    id: productId,
    image,
    artworkKind,
  });

  useEffect(() => {
    setFailed(false);
  }, [resolvedImage]);

  const effectiveClassName =
    className ??
    (isRemoteCatalogPhoto(resolvedImage)
      ? 'w-full h-full object-contain bg-white p-2'
      : 'w-full h-full object-cover');

  if (resolvedImage && !failed) {
    return (
      <img
        src={resolvedImage}
        width={720}
        height={540}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={effectiveClassName}
      />
    );
  }

  if (artworkKind === 'jump-rope') {
    return (
      <div
        className="w-full h-full bg-[#EFEFEF] flex items-center justify-center p-6 select-none"
        aria-label={alt}
      >
        <svg
          viewBox="0 0 400 300"
          className="w-full h-full max-w-[320px]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Studio plinth shadow */}
          <ellipse cx="200" cy="246" rx="135" ry="18" fill="#DEDEDE" />
          {/* Steel cable coil */}
          <path
            d="M112 160 C82 95, 130 56, 200 58 C275 60, 322 100, 286 168 C262 214, 150 222, 118 184"
            stroke="#24292E"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M126 172 C104 114, 146 78, 204 80 C264 82, 300 116, 272 174"
            stroke="#0F5132"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          {/* Left CNC Handle */}
          <g transform="translate(106 162) rotate(-26)">
            <rect x="0" y="0" width="22" height="84" rx="5" fill="#181A1C" />
            <rect x="2" y="14" width="18" height="44" rx="2" fill="#2A2E33" />
            <line x1="4" y1="22" x2="18" y2="22" stroke="#474E54" strokeWidth="1.2" />
            <line x1="4" y1="28" x2="18" y2="28" stroke="#474E54" strokeWidth="1.2" />
            <line x1="4" y1="34" x2="18" y2="34" stroke="#474E54" strokeWidth="1.2" />
            <line x1="4" y1="40" x2="18" y2="40" stroke="#474E54" strokeWidth="1.2" />
            <line x1="4" y1="46" x2="18" y2="46" stroke="#474E54" strokeWidth="1.2" />
            <rect x="0" y="4" width="22" height="5" fill="#0F5132" />
            <rect x="5" y="-10" width="12" height="10" rx="2" fill="#8C949C" />
          </g>
          {/* Right CNC Handle */}
          <g transform="translate(268 148) rotate(24)">
            <rect x="0" y="0" width="22" height="84" rx="5" fill="#181A1C" />
            <rect x="2" y="14" width="18" height="44" rx="2" fill="#2A2E33" />
            <line x1="4" y1="22" x2="18" y2="22" stroke="#474E54" strokeWidth="1.2" />
            <line x1="4" y1="28" x2="18" y2="28" stroke="#474E54" strokeWidth="1.2" />
            <line x1="4" y1="34" x2="18" y2="34" stroke="#474E54" strokeWidth="1.2" />
            <line x1="4" y1="40" x2="18" y2="40" stroke="#474E54" strokeWidth="1.2" />
            <line x1="4" y1="46" x2="18" y2="46" stroke="#474E54" strokeWidth="1.2" />
            <rect x="0" y="4" width="22" height="5" fill="#0F5132" />
            <rect x="5" y="-10" width="12" height="10" rx="2" fill="#8C949C" />
          </g>
        </svg>
      </div>
    );
  }

  if (artworkKind === 'cast-iron-skillet') {
    return (
      <div
        className="w-full h-full bg-[#EFEFEF] flex items-center justify-center p-6 select-none"
        aria-label={alt}
      >
        <svg
          viewBox="0 0 400 300"
          className="w-full h-full max-w-[330px]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <ellipse cx="188" cy="222" rx="134" ry="26" fill="#DCDCDC" />
          {/* Main handle */}
          <path
            d="M276 150 L368 128 C377 126 382 136 374 142 L280 172 Z"
            fill="#1D1F22"
          />
          <ellipse cx="358" cy="136" rx="7" ry="4" fill="#EFEFEF" />
          {/* Helper ear */}
          <path
            d="M78 164 C56 164 56 184 80 186"
            stroke="#1D1F22"
            strokeWidth="12"
            strokeLinecap="round"
          />
          {/* Skillet outer body */}
          <ellipse cx="182" cy="170" rx="108" ry="50" fill="#181A1C" />
          <ellipse cx="182" cy="156" rx="108" ry="46" fill="#2A2D31" />
          {/* Inner cooking floor */}
          <ellipse cx="182" cy="158" rx="92" ry="37" fill="#1F2225" />
          <ellipse
            cx="182"
            cy="158"
            rx="80"
            ry="30"
            stroke="#363A40"
            strokeWidth="1.5"
            opacity="0.7"
          />
          {/* Subtle seasoned oil sheen */}
          <path
            d="M124 146 Q178 134 234 148"
            stroke="#4B5158"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.55"
          />
        </svg>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-[#F2F3F4] flex flex-col items-center justify-center gap-2 p-6 text-center text-[#5A6068]">
      <Package className="w-7 h-7 stroke-[1.5]" />
      <span className="text-xs font-medium max-w-[180px] line-clamp-2">{alt}</span>
    </div>
  );
}
