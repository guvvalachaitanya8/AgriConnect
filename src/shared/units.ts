export type WeightUnit = 'kg' | 'quintal' | 'tonne';

export const UNIT_TO_KG: Record<WeightUnit, number> = {
  kg: 1,
  quintal: 100,
  tonne: 1000,
};

export function quantityToKg(qty: number, unit: WeightUnit): number {
  return Number((qty * UNIT_TO_KG[unit]).toFixed(2));
}

export function kgToUnit(kg: number, unit: WeightUnit): number {
  return Number((kg / UNIT_TO_KG[unit]).toFixed(2));
}

export function priceToPerKg(price: number, unit: WeightUnit): number {
  return Number((price / UNIT_TO_KG[unit]).toFixed(2));
}

export function perKgToPrice(pricePerKg: number, unit: WeightUnit): number {
  return Number((pricePerKg * UNIT_TO_KG[unit]).toFixed(2));
}

export function formatINR(amount: number, decimals = 0): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatWeight(kg: number, preferred: WeightUnit = 'kg'): string {
  const safeKg = Number.isFinite(kg) ? kg : 0;
  if (preferred === 'quintal') {
    return `${kgToUnit(safeKg, 'quintal').toLocaleString('en-IN')} qtl`;
  }
  if (preferred === 'tonne') {
    return `${kgToUnit(safeKg, 'tonne').toLocaleString('en-IN')} t`;
  }
  return `${Math.round(safeKg).toLocaleString('en-IN')} kg`;
}
