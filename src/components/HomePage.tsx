import { ArrowRight } from 'lucide-react';
import { CATEGORY_SHOWCASE, HERO_CAMPAIGN_IMAGE } from '../data/products';
import type { CategorySlug, Product, ProductVariant, RegionCode } from '../types/store';
import { getRegionConfig } from '../utils/pricing';
import { ProductCard } from './ProductCard';
import { SafeImage } from './SafeImage';

interface HomePageProps {
  products: Product[];
  region: RegionCode;
  onNavigateCategory: (category: CategorySlug) => void;
  onSelectProduct: (product: Product, initialVariantId?: string) => void;
  onQuickAdd: (product: Product, variant: ProductVariant) => void;
}

export function HomePage({
  products,
  region,
  onNavigateCategory,
  onSelectProduct,
  onQuickAdd,
}: HomePageProps) {
  const regionConfig = getRegionConfig(region);
  const featuredProducts = products.filter((p) => p.isFeatured).slice(0, 6);

  const getCategoryCount = (slug: 'shoes' | 'handbags' | 'accessories') => {
    const target =
      slug === 'shoes' ? 'Shoes' : slug === 'handbags' ? 'Handbags' : 'Accessories';
    return products.filter((p) => p.category === target).length;
  };

  return (
    <div className="space-y-16 sm:space-y-24 pb-16 sm:pb-24">
      {/* 1. Storefront Hero */}
      <section aria-labelledby="hero-heading" className="border-b border-[#E5E2DC] bg-[#F3F1ED]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#7D2036]">
                Autumn · Winter Collection — {regionConfig.name}
              </p>
              <h1
                id="hero-heading"
                className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold text-[#171614] leading-[1.08] tracking-tight text-balance"
              >
                Tailored footwear and leather goods for every stride.
              </h1>
              <p className="text-base text-[#5C5852] leading-relaxed max-w-lg">
                From architectural burgundy slingbacks and hand-embroidered occasion heels to structured calfskin totes—designed for women across Pakistan and the United Kingdom.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateCategory('all')}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#171614] text-[#FAF9F7] text-sm font-semibold rounded-md hover:bg-[#7D2036] transition-colors min-h-[44px] whitespace-nowrap cursor-pointer"
                >
                  <span>Shop Collection</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateCategory('new-in')}
                  className="inline-flex items-center gap-2 px-5 py-3 border border-[#171614] text-[#171614] text-sm font-semibold rounded-md hover:bg-[#171614] hover:text-[#FAF9F7] transition-colors min-h-[44px] whitespace-nowrap cursor-pointer"
                >
                  <span>Explore New Arrivals</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative aspect-[16/9] lg:h-full lg:min-h-[420px] rounded-lg overflow-hidden border border-[#E5E2DC] bg-[#EAE6DF]">
                <SafeImage
                  src={HERO_CAMPAIGN_IMAGE}
                  alt="Metro Shoes burgundy leather slingback heels beside a structured camel leather top-handle handbag on travertine stone steps"
                  loading="eager"
                  className="w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3 text-white">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-white/85">
                      Featured Pairing
                    </p>
                    <p className="font-display text-xl sm:text-2xl font-medium">
                      Clifton Slingback &amp; Gulberg Frame Bag
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateCategory('shoes')}
                    className="px-4 py-2 bg-[#FAF9F7] text-[#171614] text-xs font-semibold rounded hover:bg-[#7D2036] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Shop Shoes
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Shop by Category */}
      <section aria-labelledby="categories-heading" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#5C5852] mb-1.5">
              Curated Departments
            </p>
            <h2
              id="categories-heading"
              className="font-display text-3xl sm:text-4xl font-semibold text-[#171614] tracking-tight"
            >
              Shop by Category
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateCategory('all')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7D2036] hover:text-[#171614] transition-colors self-start sm:self-auto cursor-pointer"
          >
            <span>Browse Full Catalog</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {CATEGORY_SHOWCASE.map((cat) => {
            const count = getCategoryCount(cat.slug);
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() => onNavigateCategory(cat.slug)}
                className="group text-left bg-white border border-[#E5E2DC] rounded-lg overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md flex flex-col cursor-pointer"
              >
                <div className="aspect-[4/3] bg-[#F3F1ED] overflow-hidden w-full">
                  <SafeImage
                    src={cat.image}
                    alt={cat.imageAlt}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-2xl font-semibold text-[#171614] group-hover:text-[#7D2036] transition-colors">
                        {cat.title}
                      </h3>
                      <span className="text-xs text-[#5C5852] tabular-nums shrink-0">
                        {count} {count === 1 ? 'style' : 'styles'}
                      </span>
                    </div>
                    <p className="text-sm text-[#5C5852] mt-1 leading-relaxed">
                      {cat.subtitle}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#171614] group-hover:text-[#7D2036] pt-2">
                    <span>Explore {cat.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Featured Collection */}
      <section aria-labelledby="featured-heading" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#5C5852] mb-1.5">
              Seasonal Highlights · Priced in {regionConfig.currency}
            </p>
            <h2
              id="featured-heading"
              className="font-display text-3xl sm:text-4xl font-semibold text-[#171614] tracking-tight"
            >
              Featured Editions
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateCategory('all')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7D2036] hover:text-[#171614] transition-colors self-start sm:self-auto cursor-pointer"
          >
            <span>View All Products</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {featuredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              region={region}
              onSelectProduct={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      </section>

      {/* 4. Craftsmanship & Regional Dispatch Strip */}
      <section
        aria-label="Service and craftsmanship guarantees"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
      >
        <div className="border-t border-b border-[#E5E2DC] py-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h3 className="text-sm font-semibold text-[#171614]">
              Artisanal Materials &amp; Lasting Fit
            </h3>
            <p className="text-sm text-[#5C5852] mt-1.5 leading-relaxed">
              Full-grain calfskin, water-resistant split suede, and 14-momme mulberry silk selected for all-day comfort and durability.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#171614]">
              Dual-Region Fulfilment (PK &amp; UK)
            </h3>
            <p className="text-sm text-[#5C5852] mt-1.5 leading-relaxed">
              Local stock dispatched directly from Lahore and London warehouses with transparent PKR and GBP pricing—no surprise conversion fees.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#171614]">
              14-Day Complimentary Exchanges
            </h3>
            <p className="text-sm text-[#5C5852] mt-1.5 leading-relaxed">
              Easy size exchanges and returns across all Metro Shoes boutiques in Pakistan and Royal Mail drop-off points across the UK.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
