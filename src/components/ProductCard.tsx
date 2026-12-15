import { useMemo, useState } from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import type { Product, ProductVariant, RegionCode } from '../types/store';
import {
  formatPrice,
  getAvailableStock,
  getProductAvailability,
  getVariantAvailability,
  getVariantPrice,
} from '../utils/pricing';
import { AvailabilityLabel } from './AvailabilityLabel';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
  region: RegionCode;
  onSelectProduct: (product: Product, initialVariantId?: string) => void;
  onQuickAdd: (product: Product, variant: ProductVariant) => void;
}

export function ProductCard({
  product,
  region,
  onSelectProduct,
  onQuickAdd,
}: ProductCardProps) {
  // Unique colour options for swatch selection
  const colourOptions = useMemo(() => {
    const map = new Map<string, { colour: string; colourHex: string }>();
    for (const v of product.variants) {
      if (!map.has(v.colour)) {
        map.set(v.colour, { colour: v.colour, colourHex: v.colourHex });
      }
    }
    return Array.from(map.values());
  }, [product.variants]);

  const [selectedColour, setSelectedColour] = useState<string>(
    colourOptions[0]?.colour ?? ''
  );

  // Pick a representative variant for the active colour (preferring in-stock)
  const activeVariant = useMemo(() => {
    const matching = product.variants.filter((v) => v.colour === selectedColour);
    if (matching.length === 0) return product.variants[0];
    return matching.find((v) => getAvailableStock(v) > 0) ?? matching[0];
  }, [product.variants, selectedColour]);

  const productAvailability = useMemo(() => getProductAvailability(product), [product]);

  // If user selected a specific colour with multiple sizes vs single size, show accurate availability:
  // If product has 1 size (e.g. One Size), show that variant's availability; if multi-size, show
  // product total availability unless the selected colour is completely out of stock.
  const displayAvailability = useMemo(() => {
    const uniqueSizes = new Set(product.variants.map((v) => v.size));
    if (uniqueSizes.size === 1 && activeVariant) {
      return getVariantAvailability(activeVariant);
    }
    const colourVariants = product.variants.filter((v) => v.colour === selectedColour);
    const colourTotal = colourVariants.reduce((sum, v) => sum + getAvailableStock(v), 0);
    if (colourTotal === 0) {
      return getVariantAvailability(activeVariant);
    }
    if (productAvailability.status === 'low_stock' || productAvailability.status === 'out_of_stock') {
      return productAvailability;
    }
    return getVariantAvailability(activeVariant);
  }, [product.variants, activeVariant, selectedColour, productAvailability]);

  const price = activeVariant ? getVariantPrice(activeVariant, region) : 0;
  const formattedPrice = formatPrice(price, region);
  const isProductOutOfStock = productAvailability.status === 'out_of_stock';
  const canDirectQuickAdd =
    activeVariant &&
    getAvailableStock(activeVariant) > 0 &&
    new Set(product.variants.map((v) => v.size)).size === 1;

  return (
    <article className="group flex flex-col bg-white border border-[#E5E2DC] rounded-lg overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Image Container */}
      <div className="relative aspect-[4/3] bg-[#F3F1ED] overflow-hidden">
        <button
          type="button"
          onClick={() => onSelectProduct(product, activeVariant?.id)}
          aria-label={`View details for ${product.name}`}
          className="w-full h-full block cursor-pointer focus-visible:outline-offset-[-4px]"
        >
          <SafeImage
            src={product.image}
            alt={product.imageAlt}
            className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
              isProductOutOfStock ? 'opacity-75 grayscale-[25%]' : ''
            }`}
          />
        </button>

        {/* Max 1 quiet text marker on image corner */}
        {product.isNewArrival && !isProductOutOfStock && (
          <span className="absolute top-3 left-3 bg-[#FAF9F7]/92 text-[#171614] text-[11px] font-semibold tracking-wide uppercase px-2.5 py-1 rounded">
            New In
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="flex flex-col flex-1 p-4 sm:p-5 gap-3">
        {/* Unboxed Metadata */}
        <div className="flex items-center justify-between gap-2 text-xs text-[#5C5852]">
          <span className="truncate">
            {product.category} · {product.subCategory}
          </span>
          {activeVariant && (
            <span className="font-mono text-[11px] text-[#5C5852] shrink-0">
              {activeVariant.sku}
            </span>
          )}
        </div>

        {/* Title & Price */}
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-semibold text-[#171614] leading-snug">
            <button
              type="button"
              onClick={() => onSelectProduct(product, activeVariant?.id)}
              className="text-left hover:text-[#7D2036] transition-colors cursor-pointer"
            >
              {product.name}
            </button>
          </h3>
          <p className="text-[15px] font-semibold text-[#171614] tabular-nums whitespace-nowrap shrink-0">
            {formattedPrice}
          </p>
        </div>

        {/* Colour Swatches & Availability Row */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2" role="group" aria-label={`Colours for ${product.name}`}>
            {colourOptions.map((opt) => {
              const isSelected = opt.colour === selectedColour;
              return (
                <button
                  key={opt.colour}
                  type="button"
                  onClick={() => setSelectedColour(opt.colour)}
                  aria-label={`Select colour ${opt.colour}`}
                  aria-pressed={isSelected}
                  title={opt.colour}
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                    isSelected
                      ? 'ring-2 ring-[#171614] ring-offset-2 ring-offset-white scale-105'
                      : 'ring-1 ring-[#D6D2CA] hover:scale-105'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-black/10"
                    style={{ backgroundColor: opt.colourHex }}
                  />
                </button>
              );
            })}
            <span className="text-xs text-[#5C5852] ml-1 truncate">{selectedColour}</span>
          </div>

          <AvailabilityLabel availability={displayAvailability} />
        </div>

        {/* Card Footer Actions */}
        <div className="mt-auto pt-3 border-t border-[#F3F1ED] flex items-center gap-2">
          {canDirectQuickAdd ? (
            <button
              type="button"
              onClick={() => onQuickAdd(product, activeVariant)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#171614] text-[#FAF9F7] rounded-md hover:bg-[#7D2036] transition-colors min-h-[40px] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add to Bag</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectProduct(product, activeVariant?.id)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors min-h-[40px] cursor-pointer ${
                isProductOutOfStock
                  ? 'bg-[#F3F1ED] text-[#5C5852] hover:bg-[#E5E2DC]'
                  : 'bg-[#171614] text-[#FAF9F7] hover:bg-[#7D2036]'
              }`}
            >
              <span>{isProductOutOfStock ? 'Check Variant Stock' : 'Select Size & View'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
