export type RegionCode = 'PK' | 'UK';

export type CurrencyCode = 'PKR' | 'GBP';

export type CategorySlug = 'all' | 'shoes' | 'handbags' | 'accessories' | 'new-in';

export type ProductCategory = 'Shoes' | 'Handbags' | 'Accessories';

export interface ProductVariant {
  id: string;
  sku: string;
  size: string;
  colour: string;
  colourHex: string;
  stockOnHand: number;
  reserved: number;
  pricePKR: number;
  priceGBP: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: ProductCategory;
  subCategory: string;
  description: string;
  material: string;
  heelHeight?: string;
  dimensions?: string;
  image: string;
  imageAlt: string;
  isNewArrival: boolean;
  isFeatured: boolean;
  createdAt: string;
  variants: ProductVariant[];
}

export type SortOption =
  | 'featured'
  | 'price-asc'
  | 'price-desc'
  | 'newest'
  | 'availability';

export interface FilterState {
  subCategories: string[];
  sizes: string[];
  colours: string[];
  minPrice: number | null;
  maxPrice: number | null;
  inStockOnly: boolean;
  searchQuery: string;
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface RegionConfig {
  code: RegionCode;
  name: string;
  shortLabel: string;
  currency: CurrencyCode;
  symbol: string;
  freeShippingThreshold: number;
  deliveryEstimate: string;
}

export interface Quote {
  currency: CurrencyCode;
  goodsFull: number;
  goodsSale: number;
  bundle: number;
  loyalty: number;
  promo: number;
  goodsAfter: number;
  delivery: number;
  codFee: number;
  total: number;
  taxIncluded: number;
  amountToFreeDelivery: number;
  errors: string[];
}
