import React from 'react';
import { APP_INITIALS } from '../../config/appConfig';

interface LogoTileProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const LogoTile: React.FC<LogoTileProps> = ({ size = 'md', className = '' }) => {
  let sizeClasses = 'w-8 h-8 rounded-[8px] text-sm';
  if (size === 'lg') {
    sizeClasses = 'w-[52px] h-[52px] rounded-[12px] text-xl shadow-[0_4px_20px_rgba(26,35,126,0.5)]';
  } else if (size === 'sm') {
    sizeClasses = 'w-7 h-7 rounded-[6px] text-xs';
  }

  return (
    <div
      className={`bg-[#1A237E] flex items-center justify-center font-bold tracking-tight text-[#FFD60A] select-none shrink-0 ${sizeClasses} ${className}`}
    >
      <span className="scale-y-110 tracking-tighter">{APP_INITIALS}</span>
    </div>
  );
};
