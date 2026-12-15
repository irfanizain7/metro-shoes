import { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { getToken } from '../utils/auth';
import type { CartItem, Product, Quote, RegionCode } from '../types/store';
import {
  formatPrice,
  getAvailableStock,
  getRegionConfig,
  getVariantPrice,
} from '../utils/pricing';
import { SafeImage } from './SafeImage';

interface BagDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  products: Product[];
  region: RegionCode;
  onClose: () => void;
  onUpdateQuantity: (variantId: string, delta: number) => void;
  onRemoveItem: (variantId: string) => void;
  onBrowseCatalog: () => void;
  onCheckout: () => void;
}

export function BagDrawer({
  isOpen,
  items,
  products,
  region,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onBrowseCatalog,
  onCheckout,
}: BagDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const [quote, setQuote] = useState<Quote | null>(null);

  useEffect(() => {
    if (!isOpen || items.length === 0) {
      setQuote(null);
      return;
    }
    const controller = new AbortController();
    fetch('/api/quote/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(getToken() ? { Authorization: `Token ${getToken()}` } : {}),
      },
      body: JSON.stringify({
        region,
        items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      }),
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then(setQuote)
      .catch(() => {});
    return () => controller.abort();
  }, [isOpen, items, region]);

  if (!isOpen) return null;

  const regionConfig = getRegionConfig(region);

  const enrichedItems = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant) return null;
      const unitPrice = getVariantPrice(variant, region);
      const maxAvailable = getAvailableStock(variant);
      return {
        ...item,
        product,
        variant,
        unitPrice,
        lineTotal: unitPrice * item.quantity,
        maxAvailable,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);


  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
    >
      <div
        className="fixed inset-0 bg-black/50"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-[#FAF9F7] h-full shadow-2xl border-l border-[#E5E2DC] flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-5 border-b border-[#E5E2DC] flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#171614]">
              Shopping Bag
            </h2>
            <p className="text-xs text-[#5C5852]">
              {regionConfig.shortLabel} · {enrichedItems.reduce((acc, i) => acc + i.quantity, 0)}{' '}
              {enrichedItems.length === 1 ? 'item' : 'items'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-10 h-10 inline-flex items-center justify-center rounded-md border border-[#E5E2DC] text-[#171614] hover:bg-[#F3F1ED] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Free Shipping Progress */}
        {enrichedItems.length > 0 && quote && (
          <div className="px-6 py-3 bg-[#F3F1ED] border-b border-[#E5E2DC] text-xs text-[#171614]">
            {quote.amountToFreeDelivery === 0 ? (
              <span className="font-semibold text-[#166534]">
                You qualify for complimentary {regionConfig.name} delivery.
              </span>
            ) : (
              <span>
                Add{' '}
                <strong className="font-semibold tabular-nums">
                  {formatPrice(quote.amountToFreeDelivery, region)}
                </strong>{' '}
                more for complimentary {regionConfig.name} delivery.
              </span>
            )}
          </div>
        )}

        {/* Item List */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {enrichedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#F3F1ED] flex items-center justify-center text-[#5C5852]">
                <ShoppingBag className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-2xl font-semibold text-[#171614]">
                  Your bag is empty
                </p>
                <p className="text-sm text-[#5C5852] mt-1 max-w-xs">
                  Explore our ladies&rsquo; footwear, structured handbags, and silk accessories.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBrowseCatalog();
                }}
                className="px-5 py-2.5 bg-[#171614] text-[#FAF9F7] text-sm font-semibold rounded-md hover:bg-[#7D2036] transition-colors min-h-[44px] cursor-pointer"
              >
                Browse Collection
              </button>
            </div>
          ) : (
            enrichedItems.map((item) => (
              <div
                key={item.variantId}
                className="flex gap-4 pb-5 border-b border-[#E5E2DC] last:border-b-0"
              >
                <div className="w-20 h-20 rounded-md bg-[#F3F1ED] overflow-hidden shrink-0 border border-[#E5E2DC]">
                  <SafeImage
                    src={item.product.image}
                    alt={item.product.imageAlt}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#171614] truncate">
                        {item.product.name}
                      </h3>
                      <p className="text-sm font-semibold text-[#171614] tabular-nums shrink-0">
                        {formatPrice(item.lineTotal, region)}
                      </p>
                    </div>
                    <p className="text-xs text-[#5C5852] mt-0.5">
                      {item.variant.colour} · Size {item.variant.size}
                    </p>
                    <p className="font-mono text-[11px] text-[#5C5852] mt-0.5">
                      {item.variant.sku}
                    </p>
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-[#E5E2DC] rounded-md bg-white">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.variantId, -1)}
                        aria-label={`Decrease quantity of ${item.product.name}`}
                        className="w-8 h-8 inline-flex items-center justify-center text-[#171614] hover:bg-[#F3F1ED] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="px-2.5 text-xs font-semibold tabular-nums text-[#171614]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.maxAvailable}
                        onClick={() => onUpdateQuantity(item.variantId, 1)}
                        aria-label={`Increase quantity of ${item.product.name}`}
                        className="w-8 h-8 inline-flex items-center justify-center text-[#171614] hover:bg-[#F3F1ED] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.variantId)}
                      aria-label={`Remove ${item.product.name} from bag`}
                      className="inline-flex items-center gap-1 text-xs text-[#5C5852] hover:text-[#881337] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Totals */}
        {enrichedItems.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E5E2DC] bg-white space-y-3">
            {quote ? (
              <dl className="space-y-1.5 text-sm tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-[#5C5852]">Goods</dt>
                  <dd>{formatPrice(quote.goodsFull + quote.goodsSale, region)}</dd>
                </div>
                {quote.bundle > 0 && (
                  <div className="flex justify-between text-[#166534]">
                    <dt>Bundle offer</dt>
                    <dd>−{formatPrice(quote.bundle, region)}</dd>
                  </div>
                )}
                {quote.loyalty > 0 && (
                  <div className="flex justify-between text-[#166534]">
                    <dt>Loyalty discount</dt>
                    <dd>−{formatPrice(quote.loyalty, region)}</dd>
                  </div>
                )}
                {quote.promo > 0 && (
                  <div className="flex justify-between text-[#166534]">
                    <dt>Promo code</dt>
                    <dd>−{formatPrice(quote.promo, region)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-[#5C5852]">Delivery</dt>
                  <dd>{quote.delivery === 0 ? 'Free' : formatPrice(quote.delivery, region)}</dd>
                </div>
                <div className="flex justify-between text-lg font-semibold border-t border-[#E5E2DC] pt-2">
                  <dt>Total ({quote.currency})</dt>
                  <dd>{formatPrice(quote.total, region)}</dd>
                </div>
                <p className="text-xs text-[#5C5852]">
                  Includes {region === 'PK' ? 'sales tax' : 'VAT'} of {formatPrice(quote.taxIncluded, region)}
                </p>
                {quote.errors.map((e) => (
                  <p key={e} role="alert" className="text-xs text-[#881337]">{e}</p>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-[#5C5852]">Calculating your total…</p>
            )}
            <button
              type="button"
              onClick={onCheckout}
              disabled={!quote || quote.errors.length > 0}
              className="w-full py-3 bg-[#171614] text-[#FAF9F7] text-sm font-semibold rounded-md hover:bg-[#7D2036] transition-colors min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Checkout
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 text-sm underline text-[#171614] cursor-pointer"
            >
              Continue Browsing
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
