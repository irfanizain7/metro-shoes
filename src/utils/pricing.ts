import type { Product, ProductVariant, RegionCode, RegionConfig } from '../types/store';

export const REGION_CONFIGS: Record<RegionCode, RegionConfig> = {
  PK: {
    code: 'PK',
    name: 'Pakistan',
    shortLabel: 'Pakistan (PKR)',
    currency: 'PKR',
    symbol: 'Rs',
    freeShippingThreshold: 10000,
    deliveryEstimate: '2–4 business days across Lahore, Karachi & Islamabad',
  },
  UK: {
    code: 'UK',
    name: 'United Kingdom',
    shortLabel: 'United Kingdom (GBP)',
    currency: 'GBP',
    symbol: '£',
    freeShippingThreshold: 100,
    deliveryEstimate: '1–3 business days via Royal Mail Tracked',
  },
};

export interface PriceBracket {
  id: string;
  label: string;
  min: number | null;
  max: number | null;
}

export const REGION_PRICE_BRACKETS: Record<RegionCode, PriceBracket[]> = {
  PK: [
    { id: 'pk-under-8000', label: 'Under Rs 8,000.00', min: null, max: 8000 },
    { id: 'pk-8000-14000', label: 'Rs 8,000.00 – Rs 14,000.00', min: 8000, max: 14000 },
    { id: 'pk-14000-22000', label: 'Rs 14,000.00 – Rs 22,000.00', min: 14000, max: 22000 },
    { id: 'pk-over-22000', label: 'Over Rs 22,000.00', min: 22000, max: null },
  ],
  UK: [
    { id: 'uk-under-30', label: 'Under £30.00', min: null, max: 30 },
    { id: 'uk-30-60', label: '£30.00 – £60.00', min: 30, max: 60 },
    { id: 'uk-60-100', label: '£60.00 – £100.00', min: 60, max: 100 },
    { id: 'uk-over-100', label: 'Over £100.00', min: 100, max: null },
  ],
};

export function getRegionConfig(region: RegionCode): RegionConfig {
  return REGION_CONFIGS[region];
}

/**
 * Formats an amount strictly as "Rs 12,000.00" (PK) or "£24.48" (UK).
 */
export function formatPrice(amount: number, region: RegionCode): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formattedNumber = new Intl.NumberFormat(region === 'PK' ? 'en-US' : 'en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeAmount);

  return region === 'PK' ? `Rs ${formattedNumber}` : `£${formattedNumber}`;
}

export function getVariantPrice(variant: ProductVariant, region: RegionCode): number {
  return region === 'PK' ? variant.pricePKR : variant.priceGBP;
}

export function getProductPriceStats(
  product: Product,
  region: RegionCode
): { min: number; max: number; formattedMin: string; formattedRange: string } {
  if (product.variants.length === 0) {
    return {
      min: 0,
      max: 0,
      formattedMin: formatPrice(0, region),
      formattedRange: formatPrice(0, region),
    };
  }

  const prices = product.variants.map((variant) => getVariantPrice(variant, region));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const formattedMin = formatPrice(min, region);

  return {
    min,
    max,
    formattedMin,
    formattedRange: min === max ? formattedMin : `${formattedMin} – ${formatPrice(max, region)}`,
  };
}

export function getAvailableStock(variant: ProductVariant): number {
  return Math.max(0, variant.stockOnHand - variant.reserved);
}

export function getProductTotalAvailable(product: Product): number {
  return product.variants.reduce((sum, variant) => sum + getAvailableStock(variant), 0);
}

export type AvailabilityStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface AvailabilityInfo {
  status: AvailabilityStatus;
  availableCount: number;
  label: string;
}

export const LOW_STOCK_THRESHOLD = 5;

export function getAvailabilityFromCount(availableCount: number): AvailabilityInfo {
  if (availableCount <= 0) {
    return {
      status: 'out_of_stock',
      availableCount: 0,
      label: 'Out of stock',
    };
  }

  if (availableCount <= LOW_STOCK_THRESHOLD) {
    return {
      status: 'low_stock',
      availableCount,
      label: `Only ${availableCount} left`,
    };
  }

  return {
    status: 'in_stock',
    availableCount,
    label: 'In stock',
  };
}

export function getProductAvailability(product: Product): AvailabilityInfo {
  const totalAvailable = getProductTotalAvailable(product);
  return getAvailabilityFromCount(totalAvailable);
}

export function getVariantAvailability(variant: ProductVariant): AvailabilityInfo {
  return getAvailabilityFromCount(getAvailableStock(variant));
}

export function calculateShippingRemaining(subtotal: number, region: RegionCode): number {
  const threshold = REGION_CONFIGS[region].freeShippingThreshold;
  return Math.max(0, threshold - subtotal);
}
