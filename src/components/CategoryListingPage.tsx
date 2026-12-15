import { useId, useMemo, useState } from 'react';
import { ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import type {
  CategorySlug,
  FilterState,
  Product,
  ProductVariant,
  RegionCode,
  SortOption,
} from '../types/store';
import {
  CATEGORY_LABELS,
  extractCategoryFacets,
  filterAndSortProducts,
  getCategoryScopedProducts,
} from '../utils/catalog';
import { formatPrice } from '../utils/pricing';
import { FilterPanel } from './FilterPanel';
import { ProductCard } from './ProductCard';

interface CategoryListingPageProps {
  products: Product[];
  activeCategory: CategorySlug;
  region: RegionCode;
  filters: FilterState;
  sort: SortOption;
  onNavigateHome: () => void;
  onNavigateCategory: (category: CategorySlug) => void;
  onUpdateFilters: (updater: (prev: FilterState) => FilterState) => void;
  onResetFilters: () => void;
  onSortChange: (sort: SortOption) => void;
  onSelectProduct: (product: Product, initialVariantId?: string) => void;
  onQuickAdd: (product: Product, variant: ProductVariant) => void;
}

const CATEGORY_TABS: CategorySlug[] = ['all', 'shoes', 'handbags', 'accessories', 'new-in'];

export function CategoryListingPage({
  products,
  activeCategory,
  region,
  filters,
  sort,
  onNavigateHome,
  onNavigateCategory,
  onUpdateFilters,
  onResetFilters,
  onSortChange,
  onSelectProduct,
  onQuickAdd,
}: CategoryListingPageProps) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const sortSelectId = useId();
  const searchInputId = useId();

  const scopedProducts = useMemo(
    () => getCategoryScopedProducts(products, activeCategory),
    [products, activeCategory]
  );

  const facets = useMemo(() => extractCategoryFacets(scopedProducts), [scopedProducts]);

  const displayedProducts = useMemo(
    () => filterAndSortProducts(scopedProducts, filters, sort, region),
    [scopedProducts, filters, sort, region]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    count += filters.subCategories.length;
    count += filters.sizes.length;
    count += filters.colours.length;
    if (filters.minPrice !== null || filters.maxPrice !== null) count += 1;
    if (filters.inStockOnly) count += 1;
    if (filters.searchQuery.trim() !== '') count += 1;
    return count;
  }, [filters]);

  const toggleArrayFilter = (key: 'subCategories' | 'sizes' | 'colours', value: string) => {
    onUpdateFilters((prev) => {
      const exists = prev[key].includes(value);
      return {
        ...prev,
        [key]: exists ? prev[key].filter((item) => item !== value) : [...prev[key], value],
      };
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#5C5852] mb-4">
        <button
          type="button"
          onClick={onNavigateHome}
          className="hover:text-[#171614] transition-colors cursor-pointer"
        >
          Home
        </button>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="font-medium text-[#171614]">{CATEGORY_LABELS[activeCategory]}</span>
      </nav>

      {/* Category Header & Department Switcher */}
      <div className="border-b border-[#E5E2DC] pb-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold text-[#171614] tracking-tight">
              {CATEGORY_LABELS[activeCategory]}
            </h1>
            <p className="text-sm text-[#5C5852] mt-1">
              Showing{' '}
              <span className="font-semibold text-[#171614] tabular-nums">
                {displayedProducts.length}
              </span>{' '}
              of{' '}
              <span className="tabular-nums">{scopedProducts.length}</span>{' '}
              {scopedProducts.length === 1 ? 'style' : 'styles'} · Priced in{' '}
              {region === 'PK' ? 'PKR (Rs)' : 'GBP (£)'}
            </p>
          </div>

          {/* Search within category */}
          <div className="relative w-full md:w-72">
            <label htmlFor={searchInputId} className="sr-only">
              Search within {CATEGORY_LABELS[activeCategory]}
            </label>
            <Search
              className="w-4 h-4 text-[#5C5852] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id={searchInputId}
              type="search"
              value={filters.searchQuery}
              onChange={(e) =>
                onUpdateFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
              }
              placeholder="Search styles or materials..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E2DC] rounded-md text-[#171614] placeholder:text-[#5C5852] focus:border-[#7D2036]"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Filter by department"
          className="flex items-center gap-2 overflow-x-auto pt-5 pb-1"
        >
          {CATEGORY_TABS.map((slug) => {
            const isSelected = activeCategory === slug;
            return (
              <button
                key={slug}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onNavigateCategory(slug)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-[#171614] text-[#FAF9F7] border-[#171614]'
                    : 'bg-white text-[#5C5852] border-[#E5E2DC] hover:text-[#171614] hover:border-[#171614]'
                }`}
              >
                {CATEGORY_LABELS[slug]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Grid: Filter Sidebar + Product Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Desktop Sidebar */}
        <aside aria-label="Catalog filters" className="hidden lg:block lg:col-span-3">
          <FilterPanel
            region={region}
            filters={filters}
            subCategories={facets.subCategories}
            sizes={facets.sizes}
            colours={facets.colours}
            activeFilterCount={activeFilterCount}
            onToggleSubCategory={(val) => toggleArrayFilter('subCategories', val)}
            onToggleSize={(val) => toggleArrayFilter('sizes', val)}
            onToggleColour={(val) => toggleArrayFilter('colours', val)}
            onPriceRangeChange={(min, max) =>
              onUpdateFilters((prev) => ({ ...prev, minPrice: min, maxPrice: max }))
            }
            onToggleInStockOnly={() =>
              onUpdateFilters((prev) => ({ ...prev, inStockOnly: !prev.inStockOnly }))
            }
            onResetFilters={onResetFilters}
          />
        </aside>

        {/* Product Listing Column */}
        <div className="lg:col-span-9 space-y-6">
          {/* Toolbar: Mobile Filter Button + Active Filter Removers + Sort Select */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E5E2DC]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-white border border-[#E5E2DC] rounded-md text-[#171614] hover:border-[#171614] min-h-[44px] cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="text-[#7D2036] tabular-nums">({activeFilterCount})</span>
                )}
              </button>

              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="text-xs font-medium text-[#7D2036] underline underline-offset-4 hover:text-[#171614] cursor-pointer"
                >
                  Clear all filters
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <label htmlFor={sortSelectId} className="text-xs font-medium text-[#5C5852] whitespace-nowrap">
                Sort by
              </label>
              <select
                id={sortSelectId}
                value={sort}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                className="px-3 py-2 text-sm bg-white border border-[#E5E2DC] rounded-md text-[#171614] font-medium min-h-[40px] cursor-pointer focus:border-[#7D2036]"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="newest">Newest Arrivals</option>
                <option value="availability">Availability</option>
              </select>
            </div>
          </div>

          {/* Active Filters Summary Row (clean interactive dismiss buttons) */}
          {activeFilterCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs" aria-label="Active filters">
              {filters.subCategories.map((sub) => (
                <button
                  key={`sub-${sub}`}
                  type="button"
                  onClick={() => toggleArrayFilter('subCategories', sub)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F3F1ED] text-[#171614] rounded border border-[#E5E2DC] hover:border-[#171614] cursor-pointer"
                >
                  <span>{sub}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              ))}
              {filters.sizes.map((size) => (
                <button
                  key={`size-${size}`}
                  type="button"
                  onClick={() => toggleArrayFilter('sizes', size)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F3F1ED] text-[#171614] rounded border border-[#E5E2DC] hover:border-[#171614] cursor-pointer"
                >
                  <span>Size: {size}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              ))}
              {filters.colours.map((colour) => (
                <button
                  key={`col-${colour}`}
                  type="button"
                  onClick={() => toggleArrayFilter('colours', colour)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F3F1ED] text-[#171614] rounded border border-[#E5E2DC] hover:border-[#171614] cursor-pointer"
                >
                  <span>Colour: {colour}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              ))}
              {(filters.minPrice !== null || filters.maxPrice !== null) && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateFilters((prev) => ({ ...prev, minPrice: null, maxPrice: null }))
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F3F1ED] text-[#171614] rounded border border-[#E5E2DC] hover:border-[#171614] tabular-nums cursor-pointer"
                >
                  <span>
                    Price:{' '}
                    {filters.minPrice !== null ? formatPrice(filters.minPrice, region) : 'Any'} –{' '}
                    {filters.maxPrice !== null ? formatPrice(filters.maxPrice, region) : 'Any'}
                  </span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {filters.inStockOnly && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateFilters((prev) => ({ ...prev, inStockOnly: false }))
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F3F1ED] text-[#171614] rounded border border-[#E5E2DC] hover:border-[#171614] cursor-pointer"
                >
                  <span>In-stock only</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {filters.searchQuery.trim() !== '' && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters((prev) => ({ ...prev, searchQuery: '' }))}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F3F1ED] text-[#171614] rounded border border-[#E5E2DC] hover:border-[#171614] cursor-pointer"
                >
                  <span>Search: &ldquo;{filters.searchQuery}&rdquo;</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* Product Grid or Empty State */}
          {displayedProducts.length === 0 ? (
            <div className="bg-white border border-[#E5E2DC] rounded-lg p-10 text-center space-y-4">
              <p className="font-display text-2xl font-semibold text-[#171614]">
                No matching styles found
              </p>
              <p className="text-sm text-[#5C5852] max-w-md mx-auto">
                No products matched your selected combination of size, colour, price, or stock availability. Try clearing a filter to see more of our collection.
              </p>
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center justify-center px-5 py-2.5 bg-[#171614] text-[#FAF9F7] text-sm font-semibold rounded-md hover:bg-[#7D2036] transition-colors min-h-[44px] cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {displayedProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  region={region}
                  onSelectProduct={onSelectProduct}
                  onQuickAdd={onQuickAdd}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Slide-Over Filters Drawer */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Filter products"
        >
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileFiltersOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-sm bg-[#FAF9F7] h-full overflow-y-auto p-6 shadow-xl flex flex-col">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#E5E2DC]">
              <h2 className="font-display text-2xl font-semibold text-[#171614]">
                Filter Collection
              </h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filter drawer"
                className="w-11 h-11 inline-flex items-center justify-center rounded-md border border-[#E5E2DC] text-[#171614] hover:bg-[#F3F1ED] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1">
              <FilterPanel
                region={region}
                filters={filters}
                subCategories={facets.subCategories}
                sizes={facets.sizes}
                colours={facets.colours}
                activeFilterCount={activeFilterCount}
                onToggleSubCategory={(val) => toggleArrayFilter('subCategories', val)}
                onToggleSize={(val) => toggleArrayFilter('sizes', val)}
                onToggleColour={(val) => toggleArrayFilter('colours', val)}
                onPriceRangeChange={(min, max) =>
                  onUpdateFilters((prev) => ({ ...prev, minPrice: min, maxPrice: max }))
                }
                onToggleInStockOnly={() =>
                  onUpdateFilters((prev) => ({ ...prev, inStockOnly: !prev.inStockOnly }))
                }
                onResetFilters={onResetFilters}
              />
            </div>

            <div className="pt-5 mt-6 border-t border-[#E5E2DC] sticky bottom-0 bg-[#FAF9F7]">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full py-3 bg-[#171614] text-[#FAF9F7] text-sm font-semibold rounded-md hover:bg-[#7D2036] transition-colors min-h-[44px] cursor-pointer"
              >
                Show {displayedProducts.length}{' '}
                {displayedProducts.length === 1 ? 'Result' : 'Results'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
