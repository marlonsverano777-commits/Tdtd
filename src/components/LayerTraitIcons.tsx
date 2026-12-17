import React from 'react';
import {
  describeUnitTargetLayers,
  getUnitTargetLayers,
  TargetLayerBadge,
  TRAIT_MAP,
} from '../data/roster';
import { UnitDef } from '../types/game';

export const TargetLayerIcon: React.FC<{
  layer: TargetLayerBadge;
  size?: number;
  className?: string;
}> = ({ layer, size = 12, className = '' }) => {
  if (layer === 'ground') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        <rect x="2" y="12" width="20" height="9" rx="2.5" fill="#78350F" stroke="#0F172A" strokeWidth="1.6" />
        <path
          d="M2 13 C2 10.5 4 9 6.5 9 L17.5 9 C20 9 22 10.5 22 13 L22 14.5 L2 14.5 Z"
          fill="#10B981"
          stroke="#064E3B"
          strokeWidth="1.4"
        />
        <path d="M7 9 L9 4.5 L11.5 9 M13.5 9 L15.5 5 L17.5 9" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </svg>
    );
  }

  if (layer === 'airborne') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        <path
          d="M3 16 C6 9 13 4.5 21 4 C19 8.5 16.5 11.5 13 13 L18 14 C15 16.5 11.5 18 7.5 18 L12 20 C8.5 20.5 5 19.5 3 16 Z"
          fill="#38BDF8"
          stroke="#0C4A6E"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M7 14.5 C10.5 10.5 14 8 18 7" stroke="#E0F2FE" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      </svg>
    );
  }

  if (layer === 'underground') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        {/* Dirt surface strip */}
        <path d="M2 10 L22 10 L22 20 C22 21 21 22 20 22 L4 22 C3 22 2 21 2 20 Z" fill="#92400E" stroke="#0F172A" strokeWidth="1.5" />
        {/* Burrow tunnel cavern */}
        <path d="M5.5 22 L5.5 15.5 C5.5 12 8.5 10 12 10 C15.5 10 18.5 12 18.5 15.5 L18.5 22 Z" fill="#1E1B18" stroke="#F59E0B" strokeWidth="1.4" />
        {/* Downward burrow arrow */}
        <path d="M12 3.5 L12 16 M8.5 12.5 L12 16.5 L15.5 12.5" stroke="#FBBF24" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }

  if (layer === 'support') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        <circle cx="12" cy="12" r="9.5" fill="#0F172A" stroke="#22D3EE" strokeWidth="1.6" />
        <circle cx="12" cy="12" r="6" fill="none" stroke="#4ADE80" strokeWidth="1.5" strokeDasharray="3 2" />
        <polygon points="12,5 14,10 19,12 14,14 12,19 10,14 5,12 10,10" fill="#A7F3D0" stroke="#064E3B" strokeWidth="1.1" />
      </svg>
    );
  }

  // 'dew'
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M12 2.5 C12 2.5 5 10.2 5 15 C5 19 8.1 21.8 12 21.8 C15.9 21.8 19 19 19 15 C19 10.2 12 2.5 12 2.5 Z"
        fill="#38BDF8"
        stroke="#0C4A6E"
        strokeWidth="1.6"
      />
      <path d="M9 14.5 C9 12.2 10.6 9.8 11.4 8.5" stroke="#E0F2FE" strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </svg>
  );
};

export const UnitLayerLogos: React.FC<{
  unit: UnitDef;
  size?: number;
  className?: string;
  showPrefixBadge?: boolean;
}> = ({ unit, size = 12, className = '', showPrefixBadge = false }) => {
  const layers = getUnitTargetLayers(unit);
  const label = describeUnitTargetLayers(unit);
  return (
    <span
      title={label}
      aria-label={label}
      data-testid={`unit-layer-logos-${unit.id}`}
      className={`inline-flex shrink-0 items-center gap-0.5 ${className}`}
    >
      {showPrefixBadge && (
        <span className="mr-0.5 text-[8px] font-black uppercase text-slate-300">
          {unit.category === 'summoner'
            ? 'Spawns'
            : unit.category === 'farm'
            ? 'Farm'
            : unit.category === 'support'
            ? 'Aura'
            : 'Hits'}
        </span>
      )}
      {layers.map((layer) => (
        <span
          key={layer}
          className="inline-flex items-center justify-center rounded-[4px] bg-slate-950/85 p-[1.5px] ring-1 ring-slate-700/80"
        >
          <TargetLayerIcon layer={layer} size={size} />
        </span>
      ))}
    </span>
  );
};

export const TraitLogoIcon: React.FC<{
  traitId: string;
  size?: number;
  className?: string;
}> = ({ traitId, size = 24, className = '' }) => {
  const trait = TRAIT_MAP[traitId];
  const color = trait?.color || '#10B981';
  const accent = trait?.accentColor || '#D1FAE5';
  const title = trait?.name || 'Root Trait';

  const renderEmblem = () => {
    switch (traitId) {
      case 'sunlit_sapling':
        return (
          <>
            <circle cx="16" cy="9.5" r="4" fill="#FDE047" />
            <path d="M16 3.5 L16 5 M16 14 L16 15.5 M10 9.5 L11.5 9.5 M20.5 9.5 L22 9.5" stroke="#FEF08A" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M16 26 L16 16 M16 20 C12 20 9.5 17.5 10.5 14.5 C13.5 14.5 16 16.5 16 20 Z M16 18 C20 18 22.5 15.5 21.5 12.5 C18.5 12.5 16 14.5 16 18 Z" fill="#4ADE80" stroke="#052E16" strokeWidth="1.4" strokeLinejoin="round" />
          </>
        );
      case 'quick_sprout':
        return (
          <>
            <polygon points="17.5,4 9.5,16.5 15,16.5 13.5,27.5 22.5,14 16.5,14" fill="#A7F3D0" stroke="#064E3B" strokeWidth="1.6" strokeLinejoin="round" />
          </>
        );
      case 'thorn_hardened':
        return (
          <>
            <path d="M16 5 L25 8.5 L23.5 18.5 C22.5 23 19.5 25.5 16 27 C12.5 25.5 9.5 23 8.5 18.5 L7 8.5 Z" fill="#BEF264" stroke="#1A2E05" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M16 9 L16 22 M12 13 L16 16 L20 13" stroke="#365314" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        );
      case 'swift_swarm':
        return (
          <>
            <path d="M6 12 C11 7 18 7 25 10 C21 13.5 16 14.5 12 14 L18 16.5 C14 19 9 19 5.5 17" fill="#FCA5A5" stroke="#450A0A" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M12 22 L24 22 M19 19.5 L24.5 22 L19 24.5" stroke="#FEF2F2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        );
      case 'keen_petals':
        return (
          <>
            <circle cx="16" cy="16" r="8" fill="none" stroke="#BAE6FD" strokeWidth="2" />
            <circle cx="16" cy="16" r="3" fill="#FDE047" />
            <path d="M16 4.5 L16 9.5 M16 22.5 L16 27.5 M4.5 16 L9.5 16 M22.5 16 L27.5 16" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'skyward_barrage':
        return (
          <>
            <path d="M6 21 C9 12 16 7 25 6.5 C22 12 18 15 13 17 L20 18.5 C16 21.5 11 23 6 21 Z" fill="#E0F2FE" stroke="#0C4A6E" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M11 25 L16 19.5 L21 25" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        );
      case 'subterranean_tremor':
        return (
          <>
            <path d="M5 12 L27 12" stroke="#FEF3C7" strokeWidth="2" strokeLinecap="round" />
            <path d="M16 5 L16 18 M11.5 14 L16 19 L20.5 14" stroke="#FDE047" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M7 25 L12 19 L16 24 L20 19 L25 25" stroke="#FDBA74" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        );
      case 'fertile_blessing':
        return (
          <>
            <circle cx="16" cy="12" r="4" fill="#FEF08A" stroke="#14532D" strokeWidth="1.4" />
            <circle cx="11.5" cy="17.5" r="4" fill="#86EFAC" stroke="#14532D" strokeWidth="1.4" />
            <circle cx="20.5" cy="17.5" r="4" fill="#86EFAC" stroke="#14532D" strokeWidth="1.4" />
            <path d="M16 18 L16 26.5" stroke="#DCFCE7" strokeWidth="2.4" strokeLinecap="round" />
          </>
        );
      case 'twin_volley':
        return (
          <>
            <polygon points="16,4 19,12.5 28,13 20.5,18.5 23,27 16,22 9,27 11.5,18.5 4,13 13,12.5" fill="#FDE047" stroke="#3B0764" strokeWidth="1.5" strokeLinejoin="round" />
            <circle cx="16" cy="16" r="2.8" fill="#FFFFFF" />
          </>
        );
      case 'bounty_harvest':
        return (
          <>
            <path d="M16 5 C16 5 9 13 9 18.5 C9 22.5 12 25.5 16 25.5 C20 25.5 23 22.5 23 18.5 C23 13 16 5 16 5 Z" fill="#FDE047" stroke="#713F12" strokeWidth="1.6" />
            <path d="M16 12 L16 21 M13 16.5 L19 16.5" stroke="#713F12" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'hive_overdrive':
        return (
          <>
            <polygon points="16,5 25,10 25,21 16,26 7,21 7,10" fill="#F5D0FE" stroke="#4A044E" strokeWidth="1.6" strokeLinejoin="round" />
            <polygon points="16,10 20.5,12.8 20.5,18.5 16,21.2 11.5,18.5 11.5,12.8" fill="#A21CAF" />
            <circle cx="16" cy="15.8" r="2.2" fill="#FDE047" />
          </>
        );
      case 'vampiric_roots':
        return (
          <>
            <path d="M16 25.5 C16 25.5 6.5 19.5 6.5 12.5 C6.5 9 9.2 6.5 12.2 6.5 C14.1 6.5 15.4 7.6 16 9 C16.6 7.6 17.9 6.5 19.8 6.5 C22.8 6.5 25.5 9 25.5 12.5 C25.5 19.5 16 25.5 16 25.5 Z" fill="#FBCFE8" stroke="#500724" strokeWidth="1.6" />
            <path d="M11.5 12.5 L13.5 19 L15.5 12.5 M16.5 12.5 L18.5 19 L20.5 12.5" stroke="#9D174D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        );
      case 'tectonic_core':
        return (
          <>
            <polygon points="16,4.5 26.5,16 16,27.5 5.5,16" fill="#FED7AA" stroke="#431407" strokeWidth="1.6" strokeLinejoin="round" />
            <polygon points="16,9.5 21.5,16 16,22.5 10.5,16" fill="#EA580C" />
            <circle cx="16" cy="16" r="2.4" fill="#FEF08A" />
          </>
        );
      case 'golden_overgrowth':
        return (
          <>
            <path d="M6 21 L8.5 10 L13 15 L16 7 L19 15 L23.5 10 L26 21 Z" fill="#FEF08A" stroke="#78350F" strokeWidth="1.6" strokeLinejoin="round" />
            <rect x="6" y="22" width="20" height="4" rx="1.5" fill="#FDE047" stroke="#78350F" strokeWidth="1.4" />
            <circle cx="16" cy="16.5" r="2" fill="#10B981" />
          </>
        );
      case 'prismatic_apex':
      default:
        return (
          <>
            <polygon points="16,3.5 21.5,11 28,16 21.5,21 16,28.5 10.5,21 4,16 10.5,11" fill="#FBCFE8" stroke="#500724" strokeWidth="1.6" strokeLinejoin="round" />
            <polygon points="16,8 22,16 16,24 10,16" fill="#FDE047" stroke="#DB2777" strokeWidth="1.4" />
            <circle cx="16" cy="16" r="2.5" fill="#FFFFFF" />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label={`${title} logo`}
      data-testid={`trait-logo-${traitId}`}
      className={`shrink-0 drop-shadow-sm ${className}`}
    >
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="7.5"
        fill={color}
        stroke={accent}
        strokeWidth="2"
      />
      <rect
        x="3.5"
        y="3.5"
        width="25"
        height="25"
        rx="6"
        fill="#0F172A"
        fillOpacity="0.24"
      />
      {renderEmblem()}
    </svg>
  );
};
