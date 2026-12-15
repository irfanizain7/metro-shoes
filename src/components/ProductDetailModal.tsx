import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { Product, ProductVariant, RegionCode } from '../types/store';
import {
  formatPrice,
  getAvailableStock,
  getVariantAvailability,
  getVariantPrice,
} from '../utils/pricing';
import { AvailabilityLabel } from './AvailabilityLabel';
import { SafeImage } from './SafeImage';

interface ProductDetailModalProps {
  product: Product | null;
  initialVariantId?: string;
  region: RegionCode;
  onClose: () => void;
  onAddToBag: (product: Product, variant: ProductVariant) => void;
}

export function ProductDetailModal({
  product,
  initialVariantId,
  region,
  onClose,
  onAddToBag,
}: ProductDetailModalProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [addedFeedback, setAddedFeedback] = useState(false);

  useEffect(() => {
    if (!product) return;
    const preferred =
      product.variants.find((v) => v.id === initialVariantId) ??
      product.variants.find((v) => getAvailableStock(v) > 0) ??
      product.variants[0];
    setSelectedVariantId(preferred?.id ?? '');
    setAddedFeedback(false);
  }, [product, initialVariantId]);

  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  const colourOptions = useMemo(() => {
    if (!product) return [];
    const map = new Map<string, string>();
    for (const v of product.variants) {
      if (!map.has(v.colour)) map.set(v.colour, v.colourHex);
    }
    return Array.from(map.entries()).map(([colour, colourHex]) => ({ colour, colourHex }));
  }, [product]);

  if (!product) return null;

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];

  const activeColour = selectedVariant?.colour ?? '';
  const variantsForColour = product.variants.filter((v) => v.colour === activeColour);
  const availability = selectedVariant ? getVariantAvailability(selectedVariant) : null;
  const price = selectedVariant ? getVariantPrice(selectedVariant, region) : 0;
  const isOutOfStock = availability?.status === 'out_of_stock';

  const handleColourChange = (colour: string) => {
    const matching = product.variants.filter((v) => v.colour === colour);
    const sameSize = matching.find((v) => v.size === selectedVariant?.size);
    const next = sameSize ?? matching.find((v) => getAvailableStock(v) > 0) ?? matching[0];
    if (next) setSelectedVariantId(next.id);
  };

  const handleAdd = () => {
    if (!selectedVariant || isOutOfStock) return;
    onAddToBag(product, selectedVariant);
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-3xl bg-[#FAF9F7] border border-[#E5E2DC] rounded-lg shadow-2xl overflow-hidden max-h-[92vh] flex flex-col md:flex-row">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-3 right-3 z-20 w-10 h-10 inline-flex items-center justify-center rounded-md bg-white/95 border border-[#E5E2DC] text-[#171614] hover:bg-[#171614] hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Image Column */}
        <div className="md:w-1/2 bg-[#F3F1ED] flex items-center justify-center">
          <div className="aspect-[4/3] md:aspect-auto md:h-full w-full">
            <SafeImage
              src={product.image}
              alt={product.imageAlt}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Details & Variant Purchase Module */}
        <div className="md:w-1/2 p-6 sm:p-7 overflow-y-auto flex flex-col gap-5">
          <div>
            <p className="text-xs text-[#5C5852]">
              {product.category} · {product.subCategory}
            </p>
            <h2
              id="pdp-modal-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-[#171614] mt-1"
            >
              {product.name}
            </h2>
            <div className="flex items-center justify-between gap-3 mt-2">
              <p className="text-xl font-semibold text-[#171614] tabular-nums">
                {formatPrice(price, region)}
              </p>
              {availability && <AvailabilityLabel availability={availability} />}
            </div>
          </div>

          <p className="text-sm text-[#5C5852] leading-relaxed">{product.description}</p>

          {/* Colour Selector */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#171614] mb-2">
              Colour: <span className="font-normal normal-case text-[#5C5852]">{activeColour}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              {colourOptions.map((opt) => {
                const isSelected = opt.colour === activeColour;
                return (
                  <button
                    key={opt.colour}
                    type="button"
                    onClick={() => handleColourChange(opt.colour)}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#171614] bg-white text-[#171614] ring-1 ring-[#171614]'
                        : 'border-[#E5E2DC] bg-white text-[#5C5852] hover:border-[#171614]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/15"
                      style={{ backgroundColor: opt.colourHex }}
                      aria-hidden="true"
                    />
                    <span>{opt.colour}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size Selector */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#171614] mb-2">
              Select Size
            </p>
            <div className="flex flex-wrap gap-2">
              {variantsForColour.map((variant) => {
                const avail = getAvailableStock(variant);
                const isSelected = variant.id === selectedVariant?.id;
                const soldOut = avail === 0;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    aria-pressed={isSelected}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors min-h-[40px] cursor-pointer ${
                      isSelected
                        ? 'bg-[#171614] text-[#FAF9F7] border-[#171614]'
                        : soldOut
                        ? 'bg-[#F3F1ED] text-[#5C5852] border-[#E5E2DC] line-through'
                        : 'bg-white text-[#171614] border-[#E5E2DC] hover:border-[#171614]'
                    }`}
                  >
                    {variant.size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Variant Inventory & Specs Breakdown */}
          {selectedVariant && (
            <div className="bg-white border border-[#E5E2DC] rounded-md p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5C5852]">Variant SKU</span>
                <span className="font-mono font-medium text-[#171614]">{selectedVariant.sku}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5C5852]">Stock Ledger</span>
                <span className="tabular-nums text-[#171614]">
                  {selectedVariant.stockOnHand} on hand · {selectedVariant.reserved} reserved ·{' '}
                  <strong>{getAvailableStock(selectedVariant)} available</strong>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5C5852]">Material</span>
                <span className="text-[#171614] text-right">{product.material}</span>
              </div>
              {(product.heelHeight || product.dimensions) && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5C5852]">
                    {product.heelHeight ? 'Heel Height' : 'Dimensions'}
                  </span>
                  <span className="text-[#171614] text-right">
                    {product.heelHeight ?? product.dimensions}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* CTA */}
          <div className="mt-auto pt-2">
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleAdd}
              className={`w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-md text-sm font-semibold transition-colors min-h-[44px] ${
                isOutOfStock
                  ? 'bg-[#E5E2DC] text-[#5C5852] cursor-not-allowed'
                  : addedFeedback
                  ? 'bg-[#166534] text-white cursor-pointer'
                  : 'bg-[#171614] text-[#FAF9F7] hover:bg-[#7D2036] cursor-pointer'
              }`}
            >
              {isOutOfStock ? (
                <span>Out of stock in this variant</span>
              ) : addedFeedback ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Added to Bag</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add to Bag — {formatPrice(price, region)}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
