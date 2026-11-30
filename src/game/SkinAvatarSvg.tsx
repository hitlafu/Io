import React from 'react';
import { getSkinById } from '../shared/skins';

interface SkinAvatarSvgProps {
  skinId: string;
  size?: number;
  className?: string;
}

export const SkinAvatarSvg: React.FC<SkinAvatarSvgProps> = ({
  skinId,
  size = 40,
  className = '',
}) => {
  const skin = getSkinById(skinId);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className={className}
      aria-label={skin.name}
    >
      {/* 3D lip */}
      <rect x="4" y="8" width="32" height="30" rx="9" fill={skin.lip} />
      {/* Top body */}
      <rect x="4" y="4" width="32" height="30" rx="9" fill={skin.head} />
      <rect
        x="4.75"
        y="4.75"
        width="30.5"
        height="28.5"
        rx="8.25"
        fill="none"
        stroke="rgba(255,255,255,0.4)"
        strokeWidth="1.5"
      />

      {/* Emblem */}
      {skin.emblem === 'crown' && (
        <path d="M12 24L14 14L20 18L26 14L28 24H12Z" fill={skin.accent} />
      )}
      {skin.emblem === 'visor' && (
        <rect x="10" y="14" width="20" height="8" rx="4" fill={skin.accent} />
      )}
      {skin.emblem === 'fangs' && (
        <path d="M13 15L16 25L19 15H13ZM21 15L24 25L27 15H21Z" fill={skin.accent} />
      )}
      {skin.emblem === 'bolt' && (
        <path d="M22 10L13 21H20L18 29L27 18H20L22 10Z" fill={skin.accent} />
      )}
      {skin.emblem === 'prism' && (
        <path d="M20 10L29 19L20 28L11 19L20 10Z" fill={skin.accent} />
      )}
      {skin.emblem === 'fox' && (
        <g fill={skin.accent}>
          <path d="M10 11L17 15L12 19Z" />
          <path d="M30 11L23 15L28 19Z" />
          <circle cx="20" cy="23" r="3" />
        </g>
      )}
      {skin.emblem === 'astro' && (
        <path d="M12 19C12 14 15.5 11 20 11C24.5 11 28 14 28 19C28 22 25 24 20 24C15 24 12 22 12 19Z" fill={skin.accent} />
      )}
      {skin.emblem === 'ninja' && (
        <g>
          <rect x="6" y="14" width="28" height="7" fill={skin.accent} />
          <circle cx="15" cy="17.5" r="2.2" fill="#FFFFFF" />
          <circle cx="25" cy="17.5" r="2.2" fill="#FFFFFF" />
        </g>
      )}
      {skin.emblem === 'sakura' && (
        <g fill={skin.accent}>
          <circle cx="20" cy="13" r="3.2" />
          <circle cx="25.5" cy="17" r="3.2" />
          <circle cx="23.5" cy="23.5" r="3.2" />
          <circle cx="16.5" cy="23.5" r="3.2" />
          <circle cx="14.5" cy="17" r="3.2" />
        </g>
      )}
      {skin.emblem === 'pixel' && (
        <g fill={skin.accent}>
          <rect x="12" y="14" width="5" height="5" />
          <rect x="23" y="14" width="5" height="5" />
          <rect x="15" y="22" width="10" height="3" />
        </g>
      )}
      {skin.emblem === 'knight' && (
        <g fill={skin.accent}>
          <rect x="18" y="10" width="4" height="18" rx="1" />
          <rect x="11" y="16" width="18" height="4" rx="1" />
        </g>
      )}
      {skin.emblem === 'oni' && (
        <g fill={skin.accent}>
          <path d="M11 16L14 9L17 15Z" />
          <path d="M29 16L26 9L23 15Z" />
          <rect x="14" y="21" width="12" height="3.5" rx="1.5" />
        </g>
      )}
      {skin.emblem === 'frost' && (
        <g stroke={skin.accent} strokeWidth="2.4" strokeLinecap="round">
          <line x1="20" y1="10" x2="20" y2="28" />
          <line x1="11" y1="19" x2="29" y2="19" />
          <line x1="13.5" y1="12.5" x2="26.5" y2="25.5" />
          <line x1="26.5" y1="12.5" x2="13.5" y2="25.5" />
        </g>
      )}
      {skin.emblem === 'phantom' && (
        <g fill={skin.accent}>
          <circle cx="15" cy="18" r="2.8" />
          <circle cx="25" cy="18" r="2.8" />
        </g>
      )}
    </svg>
  );
};
