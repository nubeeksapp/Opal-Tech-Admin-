import React from 'react';
import { PackageOpen } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
  className = '',
}) => {
  return (
    <div
      className={`app-card flex flex-col items-center justify-center text-center p-8 sm:p-12 border-dashed border-[#252D42] ${className}`}
    >
      <div className="w-14 h-14 rounded-2xl bg-[#0D1322] border border-[#1E2638] flex items-center justify-center text-[#8A93A8] mb-4">
        {icon || <PackageOpen className="w-7 h-7 text-[#8A93A8]" />}
      </div>
      <h3 className="text-white text-lg font-semibold tracking-tight">{title}</h3>
      {description && (
        <p className="text-[#8A93A8] text-sm max-w-sm mt-1.5 mb-6">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
};
