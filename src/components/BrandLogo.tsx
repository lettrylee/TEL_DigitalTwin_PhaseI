import React from 'react';
import telOfficialLogo from '../assets/brand/tel-official.png';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = '', size = 'md' }) => {
  // Respecting VIS p.11 vertical lockup (TEL + TOKYO ELECTRON) web min width: >= 90px
  const widthClass =
    size === 'sm'
      ? 'w-[90px]'
      : size === 'lg'
      ? 'w-[160px]'
      : 'w-[94px]';

  return (
    <div
      className={`inline-flex items-center justify-center bg-[var(--bg-surface)] px-1 py-0.5 ${className}`}
      title="Tokyo Electron Limited Official Brand Identity"
    >
      <img
        src={telOfficialLogo}
        alt="TEL TOKYO ELECTRON"
        className={`${widthClass} h-auto object-contain block`}
      />
    </div>
  );
};
