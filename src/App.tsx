import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthModal, type AuthMode } from './components/AuthModal';
import { BagDrawer } from './components/BagDrawer';
import { CategoryListingPage } from './components/CategoryListingPage';
import { Footer } from './components/Footer';
import { type ActivePage, Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { ProductDetailModal } from './components/ProductDetailModal';
import type {
  CartItem,
  CategorySlug,
  FilterState,
  Product,
  ProductVariant,
  RegionCode,
  SortOption,
} from './types/store';
import { INITIAL_FILTER_STATE } from './utils/catalog';
import { type AuthUser, apiRequest, getToken, setToken } from './utils/auth';
import { getAvailableStock, getRegionConfig } from './utils/pricing';

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    fetch('/api/products/')
      .then((r) => {
        if (!r.ok) throw new Error(`Server returned ${r.status}`);
        return r.json();
      })
      .then(setProducts)
      .catch(() => setLoadError('We could not load the catalogue. Please try again shortly.'))
      .finally(() => setLoading(false));
  }, []);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [resetToken, setResetToken] = useState<string | null>(null);

  useEffect(() => {
    if (getToken()) {
      apiRequest('/api/auth/me/').then((r) => {
        if (r.ok) setUser(r.data.user);
        else if (r.status === 401) setToken(null);
      }).catch(() => {});
    }
    const reset = new URLSearchParams(window.location.search).get('reset');
    if (reset) {
      setResetToken(reset);
      setAuthMode('reset');
      setAuthOpen(true);
    }
  }, []);

  const openAuth = (mode: AuthMode = 'login') => {
    setAuthMode(mode);
    setAuthOpen(true);
  };

  const handleAuthenticated = (u: AuthUser, token: string) => {
    setToken(token);
    setUser(u);
    setRegion(u.region);
    setLiveAnnouncement(`Signed in as ${u.fullName}.`);
  };

  const handleSignOut = () => {
    setToken(null);
    setUser(null);
    setLiveAnnouncement('Signed out.');
  };

  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [activeCategory, setActiveCategory] = useState<CategorySlug>('all');
  const [region, setRegion] = useState<RegionCode>('PK');
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTER_STATE);
  const [sort, setSort] = useState<SortOption>('featured');

  const [selectedModal, setSelectedModal] = useState<{
    product: Product;
    variantId?: string;
  } | null>(null);

  const [bagItems, setBagItems] = useState<CartItem[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const bagCount = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.quantity, 0),
    [bagItems]
  );

  const handleNavigateHome = useCallback(() => {
    setActivePage('home');
    window.scrollTo({ top: 0 });
  }, []);

  const handleNavigateCategory = useCallback((category: CategorySlug) => {
    setActiveCategory(category);
    setActivePage('category');
    setFilters(INITIAL_FILTER_STATE);
    window.scrollTo({ top: 0 });
  }, []);

  const handleRegionChange = useCallback((nextRegion: RegionCode) => {
    setRegion(nextRegion);
    setFilters((prev) => ({
      ...prev,
      minPrice: null,
      maxPrice: null,
    }));
    const config = getRegionConfig(nextRegion);
    setLiveAnnouncement(`Switched store region to ${config.shortLabel}`);
  }, []);

  const handleAddToBag = useCallback((product: Product, variant: ProductVariant) => {
    const maxAvail = Math.min(getAvailableStock(variant), 5);
    if (maxAvail <= 0) return;

    setBagItems((prev) => {
      const existing = prev.find((item) => item.variantId === variant.id);
      if (existing) {
        const nextQty = Math.min(maxAvail, existing.quantity + 1);
        return prev.map((item) =>
          item.variantId === variant.id ? { ...item, quantity: nextQty } : item
        );
      }
      return [...prev, { productId: product.id, variantId: variant.id, quantity: 1 }];
    });

    setLiveAnnouncement(`Added ${product.name} (${variant.colour}, size ${variant.size}) to bag.`);
    setBagOpen(true);
  }, []);

  const handleUpdateBagQuantity = useCallback((variantId: string, delta: number) => {
    setBagItems((prev) =>
      prev
        .map((item) => {
          if (item.variantId !== variantId) return item;
          const product = products.find((p) => p.id === item.productId);
          const variant = product?.variants.find((v) => v.id === variantId);
          const maxAvail = variant ? Math.min(getAvailableStock(variant), 5) : 5;
          const nextQty = Math.min(maxAvail, item.quantity + delta);
          return nextQty <= 0 ? null : { ...item, quantity: nextQty };
        })
        .filter((item): item is CartItem => item !== null)
    );
  }, [products]);

  const handleRemoveBagItem = useCallback((variantId: string) => {
    setBagItems((prev) => prev.filter((item) => item.variantId !== variantId));
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTER_STATE);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#171614]">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <Header
        activePage={activePage}
        activeCategory={activeCategory}
        region={region}
        bagCount={bagCount}
        onNavigateHome={handleNavigateHome}
        onNavigateCategory={handleNavigateCategory}
        onRegionChange={handleRegionChange}
        onOpenBag={() => setBagOpen(true)}
        userName={user?.fullName ?? null}
        onSignIn={() => openAuth('login')}
        onSignOut={handleSignOut}
      />

      <main id="main-content" className="flex-1">
        {loading ? (
          <p className="p-12 text-center">Loading the collection…</p>
        ) : loadError ? (
          <p className="p-12 text-center text-red-700" role="alert">{loadError}</p>
        ) : activePage === 'home' ? (
          <HomePage
            products={products}
            region={region}
            onNavigateCategory={handleNavigateCategory}
            onSelectProduct={(product, variantId) =>
              setSelectedModal({ product, variantId })
            }
            onQuickAdd={handleAddToBag}
          />
        ) : (
          <CategoryListingPage
            products={products}
            activeCategory={activeCategory}
            region={region}
            filters={filters}
            sort={sort}
            onNavigateHome={handleNavigateHome}
            onNavigateCategory={handleNavigateCategory}
            onUpdateFilters={setFilters}
            onResetFilters={handleResetFilters}
            onSortChange={setSort}
            onSelectProduct={(product, variantId) =>
              setSelectedModal({ product, variantId })
            }
            onQuickAdd={handleAddToBag}
          />
        )}
      </main>

      <Footer
        region={region}
        onNavigateHome={handleNavigateHome}
        onNavigateCategory={handleNavigateCategory}
        onRegionChange={handleRegionChange}
      />

      <ProductDetailModal
        product={selectedModal?.product ?? null}
        initialVariantId={selectedModal?.variantId}
        region={region}
        onClose={() => setSelectedModal(null)}
        onAddToBag={handleAddToBag}
      />

      <BagDrawer
        isOpen={bagOpen}
        items={bagItems}
        products={products}
        region={region}
        onClose={() => setBagOpen(false)}
        onUpdateQuantity={handleUpdateBagQuantity}
        onRemoveItem={handleRemoveBagItem}
        onBrowseCatalog={() => handleNavigateCategory('all')}
      />

      <AuthModal
        isOpen={authOpen}
        initialMode={authMode}
        resetToken={resetToken}
        defaultRegion={region}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
