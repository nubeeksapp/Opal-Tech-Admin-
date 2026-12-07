import React from 'react';

export interface CategoryTheme {
  bg: string;
  text: string;
  border: string;
}

export const CATEGORY_PALETTES: CategoryTheme[] = [
  // Purple
  { bg: '#2A1F5C', text: '#B7A4FF', border: '#3D2F86' },
  // Blue
  { bg: '#0F2147', text: '#6FA0F0', border: '#1B3A75' },
  // Green
  { bg: '#0E2E26', text: '#3CCB8F', border: '#17503F' },
  // Red
  { bg: '#341820', text: '#E5707E', border: '#5A2634' },
  // Amber
  { bg: '#33240D', text: '#FFB020', border: '#5E4113' },
  // Teal
  { bg: '#0B2C30', text: '#2DD4BF', border: '#16535B' },
];

/**
 * Deterministically get color scheme from category ID or name
 */
export function getCategoryTheme(identifier: string): CategoryTheme {
  if (!identifier) return CATEGORY_PALETTES[0];
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = (hash << 5) - hash + identifier.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % CATEGORY_PALETTES.length;
  return CATEGORY_PALETTES[index];
}

interface CategoryPillProps {
  name: string;
  id?: string;
  className?: string;
}

export const CategoryPill: React.FC<CategoryPillProps> = ({ name, id, className = '' }) => {
  const theme = getCategoryTheme(id || name || 'default');

  return (
    <span
      className={`inline-flex items-center rounded-full text-[13px] font-medium px-[12px] py-[4px] border transition-colors ${className}`}
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
        borderColor: theme.border,
      }}
    >
      {name || 'Uncategorized'}
    </span>
  );
};
