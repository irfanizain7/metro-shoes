import type { CategorySlug, FilterState, Product, RegionCode, SortOption } from '../types/store';
import { getAvailableStock, getProductPriceStats, getProductTotalAvailable, getVariantPrice } from './pricing';

export const CATEGORY_LABELS: Record<CategorySlug, string> = {
  all: 'All Collections',
  shoes: "Ladies' Shoes",
  handbags: 'Handbags',
  accessories: 'Accessories',
  'new-in': 'New Arrivals',
};

export function matchesCategorySlug(product: Product, category: CategorySlug): boolean {
  switch (category) {
    case 'all':
      return true;
    case 'shoes':
      return product.category === 'Shoes';
    case 'handbags':
      return product.category === 'Handbags';
    case 'accessories':
      return product.category === 'Accessories';
    case 'new-in':
      return product.isNewArrival;
  }
}

export function getCategoryScopedProducts(products: Product[], category: CategorySlug): Product[] {
  return products.filter((product) => matchesCategorySlug(product, category));
}

export interface FacetItem {
  value: string;
  count: number;
  hex?: string;
}

export function extractCategoryFacets(scopedProducts: Product[]): {
  subCategories: FacetItem[];
  sizes: FacetItem[];
  colours: FacetItem[];
} {
  const subCatMap = new Map<string, number>();
  const sizeMap = new Map<string, number>();
  const colourMap = new Map<string, { count: number; hex: string }>();

  for (const product of scopedProducts) {
    subCatMap.set(product.subCategory, (subCatMap.get(product.subCategory) ?? 0) + 1);

    const uniqueSizes = new Set(product.variants.map((v) => v.size));
    for (const size of uniqueSizes) {
      sizeMap.set(size, (sizeMap.get(size) ?? 0) + 1);
    }

    const uniqueColours = new Map<string, string>();
    for (const variant of product.variants) {
      if (!uniqueColours.has(variant.colour)) {
        uniqueColours.set(variant.colour, variant.colourHex);
      }
    }
    for (const [colour, hex] of uniqueColours.entries()) {
      const existing = colourMap.get(colour);
      colourMap.set(colour, {
        count: (existing?.count ?? 0) + 1,
        hex,
      });
    }
  }

  const sizeOrder = ['36', '37', '38', '39', '40', '41', 'S/M', 'M/L', 'One Size'];

  const subCategories: FacetItem[] = Array.from(subCatMap.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => a.value.localeCompare(b.value));

  const sizes: FacetItem[] = Array.from(sizeMap.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => {
      const idxA = sizeOrder.indexOf(a.value);
      const idxB = sizeOrder.indexOf(b.value);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.value.localeCompare(b.value);
    });

  const colours: FacetItem[] = Array.from(colourMap.entries())
    .map(([value, meta]) => ({ value, count: meta.count, hex: meta.hex }))
    .sort((a, b) => a.value.localeCompare(b.value));

  return { subCategories, sizes, colours };
}

export function filterAndSortProducts(
  scopedProducts: Product[],
  filters: FilterState,
  sort: SortOption,
  region: RegionCode
): Product[] {
  const query = filters.searchQuery.trim().toLowerCase();

  const filtered = scopedProducts.filter((product) => {
    if (query) {
      const haystack = `${product.name} ${product.subCategory} ${product.category} ${product.material} ${product.description}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    if (filters.subCategories.length > 0 && !filters.subCategories.includes(product.subCategory)) {
      return false;
    }

    // Check variant-level matches across size, colour, price, and inStockOnly
    const hasMatchingVariant = product.variants.some((variant) => {
      if (filters.sizes.length > 0 && !filters.sizes.includes(variant.size)) {
        return false;
      }
      if (filters.colours.length > 0 && !filters.colours.includes(variant.colour)) {
        return false;
      }
      const price = getVariantPrice(variant, region);
      if (filters.minPrice !== null && price < filters.minPrice) {
        return false;
      }
      if (filters.maxPrice !== null && price > filters.maxPrice) {
        return false;
      }
      if (filters.inStockOnly && getAvailableStock(variant) <= 0) {
        return false;
      }
      return true;
    });

    return hasMatchingVariant;
  });

  return [...filtered].sort((a, b) => {
    switch (sort) {
      case 'price-asc': {
        const priceA = getProductPriceStats(a, region).min;
        const priceB = getProductPriceStats(b, region).min;
        return priceA - priceB;
      }
      case 'price-desc': {
        const priceA = getProductPriceStats(a, region).min;
        const priceB = getProductPriceStats(b, region).min;
        return priceB - priceA;
      }
      case 'newest':
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      case 'availability': {
        const availA = getProductTotalAvailable(a);
        const availB = getProductTotalAvailable(b);
        return availB - availA;
      }
      case 'featured':
      default: {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    }
  });
}

export const INITIAL_FILTER_STATE: FilterState = {
  subCategories: [],
  sizes: [],
  colours: [],
  minPrice: null,
  maxPrice: null,
  inStockOnly: false,
  searchQuery: '',
};
