import type { CategorySlug, RegionCode } from '../types/store';

interface FooterProps {
  region: RegionCode;
  onNavigateHome: () => void;
  onNavigateCategory: (category: CategorySlug) => void;
  onRegionChange: (region: RegionCode) => void;
}

export function Footer({
  region,
  onNavigateHome,
  onNavigateCategory,
  onRegionChange,
}: FooterProps) {
  return (
    <footer className="bg-[#171614] text-[#FAF9F7] border-t border-[#2C2A26]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-3">
            <button
              type="button"
              onClick={onNavigateHome}
              className="font-display text-2xl font-semibold text-white tracking-tight cursor-pointer hover:text-[#D8C5A0] transition-colors"
            >
              Metro Shoes
            </button>
            <p className="text-sm text-[#C7C2B8] leading-relaxed">
              Ladies&rsquo; footwear, handbags, and refined leather accessories crafted for everyday poise across Pakistan and the United Kingdom.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#D8C5A0] mb-4">
              Departments
            </h2>
            <ul className="space-y-2.5 text-sm text-[#E5E2DC]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateCategory('shoes')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Ladies&rsquo; Shoes
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateCategory('handbags')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Handbags
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateCategory('accessories')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Accessories
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateCategory('new-in')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  New Arrivals
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#D8C5A0] mb-4">
              Regional Dispatch
            </h2>
            <ul className="space-y-2.5 text-sm text-[#C7C2B8]">
              <li>Pakistan Studio: Gulberg III, Lahore</li>
              <li>UK Studio: Marylebone High St, London</li>
              <li>14-Day Complimentary Exchanges</li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#D8C5A0] mb-4">
              Region &amp; Currency
            </h2>
            <div className="flex flex-col gap-2" role="group" aria-label="Footer region switcher">
              <button
                type="button"
                onClick={() => onRegionChange('PK')}
                aria-pressed={region === 'PK'}
                className={`px-3.5 py-2 text-left text-xs font-semibold rounded border transition-colors cursor-pointer ${
                  region === 'PK'
                    ? 'bg-[#FAF9F7] text-[#171614] border-[#FAF9F7]'
                    : 'bg-transparent text-[#E5E2DC] border-[#3B3832] hover:border-[#FAF9F7]'
                }`}
              >
                Pakistan — PKR (Rs)
              </button>
              <button
                type="button"
                onClick={() => onRegionChange('UK')}
                aria-pressed={region === 'UK'}
                className={`px-3.5 py-2 text-left text-xs font-semibold rounded border transition-colors cursor-pointer ${
                  region === 'UK'
                    ? 'bg-[#FAF9F7] text-[#171614] border-[#FAF9F7]'
                    : 'bg-transparent text-[#E5E2DC] border-[#3B3832] hover:border-[#FAF9F7]'
                }`}
              >
                United Kingdom — GBP (£)
              </button>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#2C2A26] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#9E9990]">
          <p>&copy; 2026 Metro Shoes. All rights reserved.</p>
          <p>Prototype storefront using local catalog data.</p>
        </div>
      </div>
    </footer>
  );
}
