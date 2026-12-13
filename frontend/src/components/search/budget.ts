import { formatCurrency } from '@/utils/format';
import type { SearchFilters } from '@/types';

export const BUDGET_PRESETS: { label: string; min?: number; max?: number }[] = [
  { label: 'Under ₹8,000', max: 8000 },
  { label: '₹8,000 – ₹12,000', min: 8000, max: 12000 },
  { label: '₹12,000 – ₹18,000', min: 12000, max: 18000 },
  { label: '₹18,000+', min: 18000 },
];

function compact(n: number) {
  return n >= 1000 && n % 1000 === 0 ? `₹${n / 1000}k` : formatCurrency(n);
}

export function budgetLabel(f: Pick<SearchFilters, 'minRent' | 'maxRent'>): string | null {
  const { minRent, maxRent } = f;
  if (minRent === undefined && maxRent === undefined) return null;
  if (minRent !== undefined && maxRent !== undefined) return `${compact(minRent)} – ${compact(maxRent)}`;
  if (maxRent !== undefined) return `Under ${compact(maxRent)}`;
  return `${compact(minRent!)}+`;
}
