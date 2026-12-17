import React from 'react';
import { HERO_MAP, PET_MAP, UNIT_MAP } from '../data/roster';
import { HeroId } from '../types/game';

const INK = '#090D16';

export const HeroAvatarIcon: React.FC<{ heroId: HeroId; size?: number }> = ({
  heroId,
  size = 44,
}) => {
  const hero = HERO_MAP[heroId] || HERO_MAP.jm;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
      {/* Studded backing square */}
      <rect x="6" y="6" width="52" height="52" rx="10" fill={hero.secondaryColor} stroke={INK} strokeWidth="3.2" />
      <rect x="22" y="8" width="20" height="5" rx="1.5" fill={hero.primaryColor} stroke={INK} strokeWidth="2" />
      {/* Blocky head */}
      <rect x="19" y="14" width="26" height="20" rx="4" fill="#FDE68A" stroke={INK} strokeWidth="2.8" />
      {/* Helmet / Crest */}
      <path d="M17 20 L47 20 L45 12 L19 12 Z" fill={hero.primaryColor} stroke={INK} strokeWidth="2.4" />
      {/* Twin Slit Eyes */}
      <rect x="25" y="22" width="4" height="7" rx="1" fill={heroId === 'jm' ? INK : hero.visorColor} />
      <rect x="35" y="22" width="4" height="7" rx="1" fill={heroId === 'jm' ? INK : hero.visorColor} />
      {/* Blocky Torso */}
      <rect x="16" y="35" width="32" height="18" rx="3" fill={hero.primaryColor} stroke={INK} strokeWidth="2.8" />
      <polygon points="32,38 38,44 32,50 26,44" fill={hero.accentColor} stroke={INK} strokeWidth="1.6" />
      {hero.weaponStyle === 'chrono_staff' && (
        <g>
          <line x1="51" y1="16" x2="51" y2="52" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="51" cy="15" r="4.8" fill="#FDE047" stroke={INK} strokeWidth="2.2" />
        </g>
      )}
      {hero.weaponStyle === 'crimson_blade' && (
        <polygon points="49,13 55,19 49,47 45,45" fill="#F59E0B" stroke={INK} strokeWidth="2.2" />
      )}
      {hero.weaponStyle === 'hive_beacon' && (
        <g>
          <polygon points="51,14 56,21 51,28 46,21" fill="#F472B6" stroke={INK} strokeWidth="2.2" />
          <line x1="51" y1="28" x2="51" y2="50" stroke="#A855F7" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

export const UnitSpriteIcon: React.FC<{ unitId: number; size?: number }> = ({
  unitId,
  size = 44,
}) => {
  const unit = UNIT_MAP[unitId];
  if (!unit) return null;

  if (unit.category === 'farm') {
    if (unit.id === 1) {
      // Ref 4 Iconic Blocky Sunflower Sprite
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
          <rect x="14" y="47" width="36" height="8" rx="2" fill="#15803D" stroke={INK} strokeWidth="2.6" />
          <rect x="29" y="29" width="7" height="20" rx="1.5" fill="#22A63C" stroke={INK} strokeWidth="2.4" />
          {/* 8 Blocky Yellow Brick Petals */}
          <rect x="25" y="6" width="14" height="10" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="25" y="32" width="14" height="10" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="14" y="17" width="10" height="14" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="40" y="17" width="10" height="14" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="16" y="9" width="11" height="11" rx="2" fill="#FDE047" stroke={INK} strokeWidth="2.2" />
          <rect x="37" y="9" width="11" height="11" rx="2" fill="#FDE047" stroke={INK} strokeWidth="2.2" />
          <rect x="16" y="28" width="11" height="11" rx="2" fill="#EAB308" stroke={INK} strokeWidth="2.2" />
          <rect x="37" y="28" width="11" height="11" rx="2" fill="#EAB308" stroke={INK} strokeWidth="2.2" />
          {/* Brown Seed Square Face + Vertical Slit Eyes */}
          <rect x="22" y="14" width="20" height="20" rx="3" fill="#783F1D" stroke={INK} strokeWidth="2.6" />
          <rect x="26" y="19" width="3.5" height="9" rx="1" fill={INK} />
          <rect x="34.5" y="19" width="3.5" height="9" rx="1" fill={INK} />
          <path d="M25 18 L30 20 M39 18 L34 20" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    }
    if (unit.id === 41) {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
          <rect x="10" y="42" width="44" height="12" rx="3" fill="#78350F" stroke={INK} strokeWidth="2.8" />
          <polygon points="32,10 48,18 48,36 32,44 16,36 16,18" fill={unit.color} stroke={INK} strokeWidth="2.8" />
          <rect x="23" y="21" width="18" height="13" rx="2" fill={INK} />
          <rect x="27" y="23" width="3.2" height="8" rx="1" fill="#FEF08A" />
          <rect x="34" y="23" width="3.2" height="8" rx="1" fill="#FEF08A" />
          <circle cx="50" cy="16" r="5" fill="#FDE047" stroke={INK} strokeWidth="2.2" />
        </svg>
      );
    }
    if (unit.id === 42) {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
          <rect x="10" y="43" width="44" height="12" rx="3" fill="#1E1B4B" stroke={INK} strokeWidth="2.8" />
          <ellipse cx="32" cy="27" rx="14" ry="15" fill={unit.color} stroke={INK} strokeWidth="2.8" />
          <polygon points="32,15 39,27 32,39 25,27" fill={unit.glowColor} stroke={INK} strokeWidth="2" />
          <circle cx="50" cy="18" r="5" fill="#38BDF8" stroke={INK} strokeWidth="2" />
        </svg>
      );
    }
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
        <rect x="10" y="40" width="44" height="14" rx="3" fill="#92400E" stroke={INK} strokeWidth="2.8" />
        <rect x="16" y="35" width="10" height="5" rx="1" fill="#B45309" stroke={INK} strokeWidth="2" />
        <rect x="38" y="35" width="10" height="5" rx="1" fill="#B45309" stroke={INK} strokeWidth="2" />
        <rect x="28" y="22" width="8" height="18" rx="2" fill="#16A34A" stroke={INK} strokeWidth="2.2" />
        <polygon points="32,8 44,20 32,32 20,20" fill={unit.color} stroke={INK} strokeWidth="2.8" />
        <polygon points="32,13 38,20 32,27 26,20" fill={unit.glowColor} />
      </svg>
    );
  }

  if (unit.category === 'support') {
    // Ref 3 Ancient Carved Rune Pillar Totem Sprite
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
        <rect x="14" y="45" width="36" height="11" rx="2" fill="#7A698E" stroke={INK} strokeWidth="2.8" />
        {/* Wooden Totem Column */}
        <rect x="23" y="22" width="18" height="24" rx="2" fill="#C88D48" stroke={INK} strokeWidth="2.8" />
        {/* Twig Arms + Leaf Cubes */}
        <path d="M23 32 L14 27 M41 34 L50 28" stroke="#C88D48" strokeWidth="4" strokeLinecap="round" />
        <rect x="9" y="20" width="9" height="9" rx="1.5" fill="#4ADE80" stroke={INK} strokeWidth="2.2" />
        <rect x="46" y="21" width="9" height="9" rx="1.5" fill="#4ADE80" stroke={INK} strokeWidth="2.2" />
        {/* Carved Black Vertical Slit Eyes */}
        <rect x="27" y="29" width="3.2" height="9" rx="1" fill={INK} />
        <rect x="34" y="29" width="3.2" height="9" rx="1" fill={INK} />
        {/* Forked Crown + Glowing Core */}
        <path d="M22 22 L32 8 L42 22 Z" fill="none" stroke="#C88D48" strokeWidth="5" strokeLinejoin="round" />
        <path d="M22 22 L32 8 L42 22 Z" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <polygon points="32,12 37,19 32,26 27,19" fill={unit.id === 43 ? '#E879F9' : unit.glowColor} stroke={INK} strokeWidth="1.8" />
      </svg>
    );
  }

  if (unit.category === 'summoner') {
    const isBoss = Boolean(unit.bug?.isBoss);
    const layer = unit.bug?.layer || 'ground';
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
        <rect x="10" y="42" width="44" height="12" rx="3" fill="#451A03" stroke={INK} strokeWidth="2.8" />
        <rect x="16" y="38" width="8" height="4" rx="1" fill="#78350F" stroke={INK} strokeWidth="2" />
        <rect x="40" y="38" width="8" height="4" rx="1" fill="#78350F" stroke={INK} strokeWidth="2" />
        <rect x="17" y="17" width="30" height="25" rx="4" fill={unit.color} stroke={INK} strokeWidth="2.8" />
        <rect x="24" y="11" width="16" height="6" rx="1.5" fill={unit.glowColor} stroke={INK} strokeWidth="2.2" />
        <rect x="22" y="23" width={isBoss ? 20 : 18} height="13" rx="3" fill={INK} />
        <rect x="26" y="25" width="3.5" height="8" rx="1" fill={unit.glowColor} />
        <rect x="34.5" y="25" width="3.5" height="8" rx="1" fill={unit.glowColor} />
        {layer === 'airborne' && (
          <path d="M10 21 L18 26 L10 31 Z M54 21 L46 26 L54 31 Z" fill={unit.glowColor} stroke={INK} strokeWidth="1.8" />
        )}
        {layer === 'underground' && (
          <path d="M22 42 L26 36 L30 42 L34 36 L38 42 L42 36 L44 42 Z" fill="#F59E0B" stroke={INK} strokeWidth="1.5" />
        )}
      </svg>
    );
  }

  if (unit.id === 8 || unit.id === 13 || unit.id === 17) {
    // Ref 4 Mossy Brick Golem Sprite
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
        <rect x="17" y="42" width="11" height="14" rx="2" fill="#8D645B" stroke={INK} strokeWidth="2.8" />
        <rect x="36" y="42" width="11" height="14" rx="2" fill="#8D645B" stroke={INK} strokeWidth="2.8" />
        <rect x="16" y="16" width="32" height="28" rx="3" fill="#8D645B" stroke={INK} strokeWidth="2.8" />
        <rect x="8" y="24" width="10" height="20" rx="2" fill="#8D645B" stroke={INK} strokeWidth="2.6" />
        <rect x="46" y="24" width="10" height="20" rx="2" fill="#8D645B" stroke={INK} strokeWidth="2.6" />
        <rect x="16" y="12" width="32" height="8" rx="2" fill={unit.id === 8 ? unit.glowColor : '#22A63C'} stroke={INK} strokeWidth="2.4" />
        <rect x="22" y="23" width="20" height="13" rx="2" fill={INK} />
        <rect x="25" y="25" width="4.5" height="8" rx="1" fill="#FEF08A" />
        <rect x="34.5" y="25" width="4.5" height="8" rx="1" fill="#FEF08A" />
      </svg>
    );
  }

  if (unit.id === 4 || unit.id === 14 || unit.id === 16 || unit.id === 18) {
    // Ref 2 Crimson Radial Thorn Blossom Sprite
    const petalCol = unit.id === 4 ? '#DC2626' : unit.color;
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
        <rect x="28" y="39" width="8" height="17" rx="2" fill="#15803D" stroke={INK} strokeWidth="2.4" />
        {/* Radial Petals */}
        <rect x="24" y="6" width="16" height="12" rx="2" fill={petalCol} stroke={INK} strokeWidth="2.5" />
        <rect x="24" y="38" width="16" height="12" rx="2" fill={petalCol} stroke={INK} strokeWidth="2.5" />
        <rect x="8" y="21" width="14" height="15" rx="2" fill={petalCol} stroke={INK} strokeWidth="2.5" />
        <rect x="42" y="21" width="14" height="15" rx="2" fill={petalCol} stroke={INK} strokeWidth="2.5" />
        {/* Dark Recessed Face + Glowing Golden Slit Eyes */}
        <rect x="20" y="16" width="24" height="24" rx="3" fill={INK} />
        <rect x="25" y="21" width="4" height="13" rx="1" fill="#FEF08A" />
        <rect x="35" y="21" width="4" height="13" rx="1" fill="#FEF08A" />
        {/* Glowing Crystal Thorn Dots */}
        <rect x="29" y="9" width="5" height="5" rx="1" fill="#FDBA74" />
        <rect x="12" y="26" width="5" height="5" rx="1" fill="#FDBA74" />
        <rect x="47" y="26" width="5" height="5" rx="1" fill="#FDBA74" />
      </svg>
    );
  }

  // Default Outlined Canopy / Hooded Shooter Sprite (Ref 1 style)
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
      <rect x="12" y="45" width="40" height="10" rx="2" fill="#15803D" stroke={INK} strokeWidth="2.6" />
      <rect x="27" y="28" width="10" height="18" rx="2" fill="#22A63C" stroke={INK} strokeWidth="2.4" />
      <rect x="15" y="14" width="32" height="22" rx="4" fill={unit.color} stroke={INK} strokeWidth="2.8" />
      <rect x="11" y="9" width="40" height="7" rx="2" fill={unit.glowColor} stroke={INK} strokeWidth="2.4" />
      <rect x="43" y="18" width="11" height="9" rx="2" fill={unit.glowColor} stroke={INK} strokeWidth="2.4" />
      {/* Vertical Slit Eyes + Slanted Brows */}
      <rect x="23" y="20" width="3.6" height="9" rx="1" fill={INK} />
      <rect x="31" y="20" width="3.6" height="9" rx="1" fill={INK} />
      <path d="M21 18 L27 20 M37 18 L31 20" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
};

export const PetSpriteIcon: React.FC<{ petId: string; size?: number }> = ({
  petId,
  size = 40,
}) => {
  const pet = PET_MAP[petId];
  if (!pet) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
      <rect x="10" y="14" width="44" height="38" rx="9" fill={pet.color} stroke={INK} strokeWidth="3" />
      <rect x="25" y="7" width="14" height="7" rx="2" fill={pet.accentColor} stroke={INK} strokeWidth="2.2" />
      <rect x="22" y="25" width="4" height="10" rx="1" fill={INK} />
      <rect x="38" y="25" width="4" height="10" rx="1" fill={INK} />
      <rect x="26" y="40" width="12" height="3.5" rx="1.5" fill={INK} />
    </svg>
  );
};
