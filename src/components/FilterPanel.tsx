import { useId } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import type { FilterState, RegionCode } from '../types/store';
import type { FacetItem } from '../utils/catalog';
import { REGION_PRICE_BRACKETS, getRegionConfig } from '../utils/pricing';

interface FilterPanelProps {
  region: RegionCode;
  filters: FilterState;
  subCategories: FacetItem[];
  sizes: FacetItem[];
  colours: FacetItem[];
  activeFilterCount: number;
  onToggleSubCategory: (subCategory: string) => void;
  onToggleSize: (size: string) => void;
  onToggleColour: (colour: string) => void;
  onPriceRangeChange: (min: number | null, max: number | null) => void;
  onToggleInStockOnly: () => void;
  onResetFilters: () => void;
}

export function FilterPanel({
  region,
  filters,
  subCategories,
  sizes,
  colours,
  activeFilterCount,
  onToggleSubCategory,
  onToggleSize,
  onToggleColour,
  onPriceRangeChange,
  onToggleInStockOnly,
  onResetFilters,
}: FilterPanelProps) {
  const minPriceId = useId();
  const maxPriceId = useId();
  const inStockId = useId();

  const regionConfig = getRegionConfig(region);
  const priceBrackets = REGION_PRICE_BRACKETS[region];

  const handleMinInput = (value: string) => {
    const parsed = value.trim() === '' ? null : Number(value);
    if (parsed !== null && Number.isNaN(parsed)) return;
    onPriceRangeChange(parsed, filters.maxPrice);
  };

  const handleMaxInput = (value: string) => {
    const parsed = value.trim() === '' ? null : Number(value);
    if (parsed !== null && Number.isNaN(parsed)) return;
    onPriceRangeChange(filters.minPrice, parsed);
  };

  return (
    <div className="space-y-7">
      <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#171614]">
          Filters
          {activeFilterCount > 0 && (
            <span className="ml-2 text-xs font-medium normal-case tracking-normal text-[#7D2036] tabular-nums">
              ({activeFilterCount} active)
            </span>
          )}
        </h2>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#7D2036] hover:text-[#171614] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* In-Stock Only Toggle */}
      <div className="pb-5 border-b border-[#E5E2DC]">
        <label
          htmlFor={inStockId}
          className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]"
        >
          <div>
            <span className="text-sm font-semibold text-[#171614] block">In-stock only</span>
            <span className="text-xs text-[#5C5852]">Hide sold-out styles</span>
          </div>
          <button
            id={inStockId}
            type="button"
            role="switch"
            aria-checked={filters.inStockOnly}
            onClick={onToggleInStockOnly}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
              filters.inStockOnly
                ? 'bg-[#7D2036] border-[#7D2036]'
                : 'bg-[#E5E2DC] border-[#D6D2CA]'
            }`}
          >
            <span className="sr-only">Filter in-stock products only</span>
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                filters.inStockOnly ? 'translate-x-5' : 'translate-x-1'
              }`}
            />
          </button>
        </label>
      </div>

      {/* Sub-category Filter */}
      {subCategories.length > 0 && (
        <fieldset className="pb-5 border-b border-[#E5E2DC]">
          <legend className="text-sm font-semibold text-[#171614] mb-3">Sub-category</legend>
          <div className="space-y-2">
            {subCategories.map((sub) => {
              const checked = filters.subCategories.includes(sub.value);
              return (
                <label
                  key={sub.value}
                  className="flex items-center justify-between gap-2 text-sm text-[#171614] cursor-pointer py-1 hover:text-[#7D2036]"
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleSubCategory(sub.value)}
                      className="w-4 h-4 rounded border-[#D6D2CA] text-[#7D2036] accent-[#7D2036] cursor-pointer"
                    />
                    <span>{sub.value}</span>
                  </span>
                  <span className="text-xs text-[#5C5852] tabular-nums">{sub.count}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Size Filter */}
      {sizes.length > 0 && (
        <fieldset className="pb-5 border-b border-[#E5E2DC]">
          <legend className="text-sm font-semibold text-[#171614] mb-3">Size</legend>
          <div className="grid grid-cols-3 gap-2">
            {sizes.map((size) => {
              const active = filters.sizes.includes(size.value);
              return (
                <button
                  key={size.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleSize(size.value)}
                  className={`px-2.5 py-2 text-xs font-medium rounded-md border transition-colors min-h-[40px] whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#171614] text-[#FAF9F7] border-[#171614]'
                      : 'bg-white text-[#171614] border-[#E5E2DC] hover:border-[#171614]'
                  }`}
                >
                  {size.value}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Colour Filter */}
      {colours.length > 0 && (
        <fieldset className="pb-5 border-b border-[#E5E2DC]">
          <legend className="text-sm font-semibold text-[#171614] mb-3">Colour</legend>
          <div className="grid grid-cols-2 gap-2">
            {colours.map((col) => {
              const active = filters.colours.includes(col.value);
              return (
                <button
                  key={col.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleColour(col.value)}
                  className={`flex items-center gap-2 px-2.5 py-2 text-xs font-medium rounded-md border text-left transition-colors min-h-[40px] cursor-pointer ${
                    active
                      ? 'bg-[#171614] text-[#FAF9F7] border-[#171614]'
                      : 'bg-white text-[#171614] border-[#E5E2DC] hover:border-[#171614]'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: col.hex }}
                    aria-hidden="true"
                  >
                    {active && <Check className="w-2.5 h-2.5 text-white drop-shadow" />}
                  </span>
                  <span className="truncate">{col.value}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Price Filter */}
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-[#171614]">
          Price ({regionConfig.currency})
        </legend>

        <div className="space-y-1.5">
          {priceBrackets.map((bracket) => {
            const isActive =
              filters.minPrice === bracket.min && filters.maxPrice === bracket.max;
            return (
              <button
                key={bracket.id}
                type="button"
                aria-pressed={isActive}
                onClick={() =>
                  isActive
                    ? onPriceRangeChange(null, null)
                    : onPriceRangeChange(bracket.min, bracket.max)
                }
                className={`w-full text-left px-3 py-2 text-xs rounded-md border transition-colors tabular-nums cursor-pointer ${
                  isActive
                    ? 'bg-[#171614] text-[#FAF9F7] border-[#171614] font-semibold'
                    : 'bg-white text-[#171614] border-[#E5E2DC] hover:border-[#171614]'
                }`}
              >
                {bracket.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <div>
            <label htmlFor={minPriceId} className="block text-[11px] font-medium text-[#5C5852] mb-1">
              Min ({regionConfig.symbol})
            </label>
            <input
              id={minPriceId}
              type="number"
              min={0}
              step={region === 'PK' ? 500 : 5}
              placeholder={region === 'PK' ? '4000' : '15'}
              value={filters.minPrice ?? ''}
              onChange={(e) => handleMinInput(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-white border border-[#E5E2DC] rounded-md text-[#171614] tabular-nums focus:border-[#7D2036]"
            />
          </div>
          <div>
            <label htmlFor={maxPriceId} className="block text-[11px] font-medium text-[#5C5852] mb-1">
              Max ({regionConfig.symbol})
            </label>
            <input
              id={maxPriceId}
              type="number"
              min={0}
              step={region === 'PK' ? 500 : 5}
              placeholder={region === 'PK' ? '25000' : '100'}
              value={filters.maxPrice ?? ''}
              onChange={(e) => handleMaxInput(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-white border border-[#E5E2DC] rounded-md text-[#171614] tabular-nums focus:border-[#7D2036]"
            />
          </div>
        </div>
      </fieldset>
    </div>
  );
}
