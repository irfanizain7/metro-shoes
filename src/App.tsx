import { useCallback, useMemo, useState } from 'react';
import { BagDrawer } from './components/BagDrawer';
import { CategoryListingPage } from './components/CategoryListingPage';
import { Footer } from './components/Footer';
import { type ActivePage, Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { ProductDetailModal } from './components/ProductDetailModal';
import { PRODUCTS } from './data/products';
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
import { getAvailableStock, getRegionConfig } from './utils/pricing';

export default function App() {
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
    const maxAvail = getAvailableStock(variant);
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
          const product = PRODUCTS.find((p) => p.id === item.productId);
          const variant = product?.variants.find((v) => v.id === variantId);
          const maxAvail = variant ? getAvailableStock(variant) : 99;
          const nextQty = Math.min(maxAvail, item.quantity + delta);
          return nextQty <= 0 ? null : { ...item, quantity: nextQty };
        })
        .filter((item): item is CartItem => item !== null)
    );
  }, []);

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
      />

      <main id="main-content" className="flex-1">
        {activePage === 'home' ? (
          <HomePage
            products={PRODUCTS}
            region={region}
            onNavigateCategory={handleNavigateCategory}
            onSelectProduct={(product, variantId) =>
              setSelectedModal({ product, variantId })
            }
            onQuickAdd={handleAddToBag}
          />
        ) : (
          <CategoryListingPage
            products={PRODUCTS}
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
        products={PRODUCTS}
        region={region}
        onClose={() => setBagOpen(false)}
        onUpdateQuantity={handleUpdateBagQuantity}
        onRemoveItem={handleRemoveBagItem}
        onBrowseCatalog={() => handleNavigateCategory('all')}
      />
    </div>
  );
}
