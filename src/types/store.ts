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
  rate?: number;
  errors: string[];
}

export interface Address {
  id: number;
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  province: string;
  postcode: string;
  country: RegionCode;
}

export type PaymentMethod = 'card' | 'cod' | 'bank';

export interface OrderItemSummary {
  name: string;
  sku: string;
  colour: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderSummary {
  number: string;
  status: string;
  statusLabel: string;
  region: RegionCode;
  currency: CurrencyCode;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  cardLast4: string;
  placedAt: string;
  confirmDeadline: string;
  trackingNumber: string;
  courier: string;
  goodsFull: number;
  goodsSale: number;
  bundle: number;
  loyalty: number;
  promo: number;
  promoCode: string;
  delivery: number;
  codFee: number;
  total: number;
  taxIncluded: number;
  canCancel: boolean;
  canReturn: boolean;
  address: Record<string, string>;
  items: OrderItemSummary[];
  timeline: Array<{ status: string; at: string; note: string }>;
}

export interface StaffOrder extends OrderSummary {
  customer: { name: string; email: string; mobile: string };
  contacts: Array<{ method: string; outcome: string; notes: string; by: string; at: string }>;
  contactsLeft: number;
  secondsToDeadline: number;
  nextStatuses: string[];
  canConfirm: boolean;
  refundMethod: string;
}

export interface StockRow {
  variantId: number;
  sku: string;
  name: string;
  colour: string;
  size: string;
  onHand: number;
  reserved: number;
  available: number;
  low: boolean;
}
