import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthModal, type AuthMode } from './components/AuthModal';
import { BagDrawer } from './components/BagDrawer';
import { StaffConsole } from './components/StaffConsole';
import { CheckoutModal } from './components/CheckoutModal';
import { MyOrdersModal } from './components/MyOrdersModal';
import { CategoryListingPage } from './components/CategoryListingPage';
import { Footer } from './components/Footer';
import { type ActivePage, Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { ProductDetailModal } from './components/ProductDetailModal';
import type {
  CartItem,
  CategorySlug,
  FilterState,
  OrderSummary,
  Product,
  ProductVariant,
  RegionCode,
  SortOption,
} from './types/store';
import { INITIAL_FILTER_STATE } from './utils/catalog';
import { type AuthUser, apiRequest, getToken, setToken } from './utils/auth';
import { logClientError } from './utils/errorLog';
import { getAvailableStock, getRegionConfig } from './utils/pricing';

const BAG_KEY = 'ms_bag';
const BAG_DAYS = 30; // A3: a saved bag is kept for 30 days

function loadSavedBag(): CartItem[] {
  try {
    const saved = JSON.parse(localStorage.getItem(BAG_KEY) ?? 'null');
    if (saved && Date.now() - saved.savedAt < BAG_DAYS * 86400000 && Array.isArray(saved.items)) {
      return saved.items;
    }
  } catch {
    /* unreadable saved bag: start with an empty one */
  }
  return [];
}

function saveBag(items: CartItem[]): void {
  try {
    localStorage.setItem(BAG_KEY, JSON.stringify({ savedAt: Date.now(), items }));
  } catch {
    /* storage unavailable: the bag simply is not remembered */
  }
}

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadProducts = useCallback(() => {
    return fetch('/api/products/')
      .then((r) => {
        if (!r.ok) throw new Error(`Server returned ${r.status}`);
        return r.json();
      })
      .then((data) => {
        setProducts(data);
        setLoadError('');
      })
      .catch((e) => {
        logClientError('Catalogue failed to load', String(e));
        setLoadError('We could not load the catalogue. Please try again shortly.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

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

  const [bagItems, setBagItems] = useState<CartItem[]>(() => loadSavedBag());
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<OrderSummary | null>(null);

  useEffect(() => {
    saveBag(bagItems);
  }, [bagItems]);

  useEffect(() => {
    // A3: stock is checked again, so remove or trim items that are no longer available
    if (products.length === 0) return;
    setBagItems((prev) => {
      const next = prev
        .map((item) => {
          const variant = products.find((p) => p.id === item.productId)?.variants.find((v) => v.id === item.variantId);
          if (!variant) return null;
          const max = Math.min(getAvailableStock(variant), 5);
          return max <= 0 ? null : { ...item, quantity: Math.min(item.quantity, max) };
        })
        .filter((i): i is CartItem => i !== null);
      const same = next.length === prev.length && next.every((n, i) => n.quantity === prev[i].quantity);
      if (!same) setLiveAnnouncement('Some items in your bag changed because stock levels changed.');
      return same ? prev : next;
    });
  }, [products]);

  const closeCheckout = useCallback(() => setCheckoutOpen(false), []);
  const closeOrders = useCallback(() => setOrdersOpen(false), []);
  const [staffOpen, setStaffOpen] = useState(false);
  const closeStaff = useCallback(() => setStaffOpen(false), []);
  const isStaff = !!user && user.role !== 'customer';

  const handleCheckout = () => {
    setBagOpen(false);
    if (!user) {
      openAuth('login');
      return;
    }
    setCheckoutOpen(true);
  };

  const handleOrderPlaced = (order: OrderSummary) => {
    setCheckoutOpen(false);
    setBagItems([]);
    setPlacedOrder(order);
    setLiveAnnouncement(`Order ${order.number} placed.`);
    loadProducts();
  };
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
        onOpenOrders={() => setOrdersOpen(true)}
        isStaff={isStaff}
        onOpenStaff={() => setStaffOpen(true)}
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
        onCheckout={handleCheckout}
      />

      <CheckoutModal
        isOpen={checkoutOpen}
        user={user}
        items={bagItems}
        onClose={closeCheckout}
        onUserRefresh={setUser}
        onOrderPlaced={handleOrderPlaced}
      />

      {user && isStaff && (
        <StaffConsole isOpen={staffOpen} user={user} onClose={closeStaff} onStockChanged={loadProducts} />
      )}

      <MyOrdersModal
        isOpen={ordersOpen}
        highlight={placedOrder?.number ?? null}
        onClose={closeOrders}
        onChanged={loadProducts}
      />

      {placedOrder && !ordersOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Order placed">
          <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
          <div className="relative z-10 w-full max-w-md bg-[#FAF9F7] rounded-lg border border-[#E5E2DC] shadow-2xl p-6 space-y-4 text-center">
            <h2 className="font-display text-2xl font-semibold">Thank you, order received</h2>
            <p className="font-mono text-lg font-semibold">{placedOrder.number}</p>
            <p className="text-sm text-[#5C5852]">
              Status: {placedOrder.statusLabel}. We will confirm your order shortly and email and text you at every step.
            </p>
            <div className="flex gap-3 justify-center">
              <button type="button" onClick={() => setOrdersOpen(true)} className="px-4 py-2 bg-[#171614] text-[#FAF9F7] text-sm rounded-md cursor-pointer">View my orders</button>
              <button type="button" onClick={() => setPlacedOrder(null)} className="px-4 py-2 border border-[#171614] text-sm rounded-md cursor-pointer">Keep shopping</button>
            </div>
          </div>
        </div>
      )}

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
