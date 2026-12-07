import React from 'react';
import { Plus, Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
  isLoading?: boolean;
  children: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  isLoading = false,
  children,
  className = '',
  disabled,
  ...props
}) => {
  // If children is a string starting with "+", display icon and trim or keep
  const isString = typeof children === 'string';
  const startsWithPlus = isString && children.trim().startsWith('+');
  const displayLabel = startsWithPlus ? children.trim().substring(1).trim() : children;

  let variantClass = 'btn-primary';
  if (variant === 'secondary') {
    variantClass = 'btn-secondary';
  } else if (variant === 'danger') {
    variantClass = 'btn-danger';
  }

  return (
    <button
      className={`${variantClass} ${className} relative overflow-hidden focus-ring-accent`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-5 h-5 animate-spin" />
      ) : (
        <>
          {startsWithPlus && variant === 'primary' && (
            <Plus className="w-5 h-5 -mr-1 stroke-[2.5]" />
          )}
          <span>{displayLabel}</span>
        </>
      )}
    </button>
  );
};
