import { useState } from 'react';
import { Globe, Menu, ShoppingBag, X } from 'lucide-react';
import type { CategorySlug, RegionCode } from '../types/store';
import { getRegionConfig } from '../utils/pricing';

export type ActivePage = 'home' | 'category';

interface HeaderProps {
  activePage: ActivePage;
  activeCategory: CategorySlug;
  region: RegionCode;
  bagCount: number;
  onNavigateHome: () => void;
  onNavigateCategory: (category: CategorySlug) => void;
  onRegionChange: (region: RegionCode) => void;
  onOpenBag: () => void;
  userName: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenOrders: () => void;
  isStaff: boolean;
  onOpenStaff: () => void;
}

const NAV_ITEMS: Array<{ label: string; slug: CategorySlug }> = [
  { label: 'Shoes', slug: 'shoes' },
  { label: 'Handbags', slug: 'handbags' },
  { label: 'Accessories', slug: 'accessories' },
  { label: 'New In', slug: 'new-in' },
];

export function Header({
  activePage,
  activeCategory,
  region,
  bagCount,
  onNavigateHome,
  onNavigateCategory,
  onRegionChange,
  onOpenBag,
  userName,
  onSignIn,
  onSignOut,
  onOpenOrders,
  isStaff,
  onOpenStaff,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const regionConfig = getRegionConfig(region);

  const handleNavClick = (slug: CategorySlug) => {
    setMobileMenuOpen(false);
    onNavigateCategory(slug);
  };

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#171614] focus:text-white focus:px-4 focus:py-2 focus:rounded-md focus:text-sm focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Slim Regional Utility Bar (non-sticky so mobile sticky cap remains < 9%) */}
      <div className="bg-[#171614] text-[#FAF9F7] text-xs border-b border-[#2C2A26]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between gap-4">
          <p className="truncate text-[#E5E2DC]">
            <span className="hidden sm:inline">{regionConfig.deliveryEstimate} · </span>
            <span>
              Complimentary delivery over{' '}
              <strong className="font-medium text-white tabular-nums">
                {region === 'PK' ? 'Rs 10,000.00' : '£100.00'}
              </strong>
            </span>
          </p>

          <div
            role="group"
            aria-label="Select shipping region and currency"
            className="flex items-center gap-1.5 shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-[#D8C5A0] mr-1 hidden sm:inline" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onRegionChange('PK')}
              aria-pressed={region === 'PK'}
              className={`px-2 py-0.5 rounded text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                region === 'PK'
                  ? 'bg-[#FAF9F7] text-[#171614] font-semibold'
                  : 'text-[#D6D2CA] hover:text-white'
              }`}
            >
              Pakistan (PKR)
            </button>
            <span className="text-[#5C5852]" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => onRegionChange('UK')}
              aria-pressed={region === 'UK'}
              className={`px-2 py-0.5 rounded text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                region === 'UK'
                  ? 'bg-[#FAF9F7] text-[#171614] font-semibold'
                  : 'text-[#D6D2CA] hover:text-white'
              }`}
            >
              UK (GBP)
            </button>
          </div>
        </div>
      </div>

      {/* Main 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#FAF9F7]/95 backdrop-blur-sm border-b border-[#E5E2DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigateHome();
            }}
            className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-[#171614] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#7D2036] transition-colors"
          >
            Metro Shoes
          </button>

          {/* Zone 2: 5 concise single-line text category links (Desktop) */}
          <nav aria-label="Primary categories" className="hidden md:flex items-center gap-7">
            <button
              type="button"
              onClick={onNavigateHome}
              aria-current={activePage === 'home' ? 'page' : undefined}
              className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activePage === 'home'
                  ? 'border-[#7D2036] text-[#171614]'
                  : 'border-transparent text-[#5C5852] hover:text-[#171614] hover:border-[#D6D2CA]'
              }`}
            >
              Home
            </button>
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === 'category' && activeCategory === item.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => handleNavClick(item.slug)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#7D2036] text-[#171614]'
                      : 'border-transparent text-[#5C5852] hover:text-[#171614] hover:border-[#D6D2CA]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action (Shopping Bag) + Mobile Menu Toggle */}
          <div className="flex items-center gap-3 shrink-0">
            {isStaff && (
              <button
                type="button"
                onClick={onOpenStaff}
                className="text-xs font-semibold text-[#7D2036] underline cursor-pointer whitespace-nowrap"
              >
                Staff
              </button>
            )}
            {userName && !isStaff && (
              <button
                type="button"
                onClick={onOpenOrders}
                className="hidden sm:inline text-xs text-[#171614] underline cursor-pointer whitespace-nowrap"
              >
                My orders
              </button>
            )}
            {userName ? (
              <button
                type="button"
                onClick={onSignOut}
                className="hidden sm:inline text-xs text-[#171614] underline cursor-pointer whitespace-nowrap"
              >
                Hi, {userName.split(' ')[0]} · Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="text-xs sm:text-sm font-medium text-[#171614] underline cursor-pointer whitespace-nowrap"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={onOpenBag}
              aria-label={`Open shopping bag with ${bagCount} ${bagCount === 1 ? 'item' : 'items'}`}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium bg-[#171614] text-[#FAF9F7] rounded-md hover:bg-[#7D2036] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>Bag</span>
              <span className="tabular-nums">({bagCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-category-nav"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-md border border-[#E5E2DC] text-[#171614] hover:bg-[#F3F1ED] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Category Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-category-nav"
            aria-label="Mobile category navigation"
            className="md:hidden border-t border-[#E5E2DC] bg-[#FAF9F7] px-4 py-4 space-y-1"
          >
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateHome();
              }}
              aria-current={activePage === 'home' ? 'page' : undefined}
              className={`w-full text-left px-3 py-3 rounded-md text-base font-medium transition-colors cursor-pointer ${
                activePage === 'home'
                  ? 'bg-[#F3F1ED] text-[#7D2036]'
                  : 'text-[#171614] hover:bg-[#F3F1ED]'
              }`}
            >
              Home
            </button>
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === 'category' && activeCategory === item.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => handleNavClick(item.slug)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full text-left px-3 py-3 rounded-md text-base font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#F3F1ED] text-[#7D2036]'
                      : 'text-[#171614] hover:bg-[#F3F1ED]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleNavClick('all')}
              className={`w-full text-left px-3 py-3 rounded-md text-base font-medium transition-colors cursor-pointer ${
                activePage === 'category' && activeCategory === 'all'
                  ? 'bg-[#F3F1ED] text-[#7D2036]'
                  : 'text-[#171614] hover:bg-[#F3F1ED]'
              }`}
            >
              All Collections
            </button>
          </nav>
        )}
      </header>
    </>
  );
}
