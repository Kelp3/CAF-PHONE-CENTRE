import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Box,
  CheckCircle2,
  Clock,
  Filter,
  Flame,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Truck,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import {
  CartItem,
  OperationType,
  Product,
  ProductCondition,
  ProductSeries,
  StoreSettings,
} from './types';
import {
  COLOR_HEX_MAP,
  DEFAULT_STORE_SETTINGS,
  IMG_18_PROMAX_BOXED,
  IMG_SHOWROOM,
  INITIAL_IPHONE_CATALOG,
  formatKes,
} from './data/iphoneCatalog';
import { clampString, db, handleFirestoreError } from './firebase';
import { Navbar } from './components/Navbar';
import { ThreeIphoneViewer } from './components/ThreeIphoneViewer';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CameraShowcase } from './components/CameraShowcase';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal, buildWhatsAppOrderText } from './components/CheckoutModal';
import { StoreLocationMap } from './components/StoreLocationMap';
import { AdminDashboard } from './components/AdminDashboard';

type CategoryFilter =
  | 'All'
  | 'Latest iPhones'
  | 'Pro Max Collection'
  | 'Pro Collection'
  | 'Standard iPhones'
  | 'Budget iPhones'
  | 'Best Deals'
  | 'Ex-UK iPhones'
  | 'Brand New iPhones'
  | 'Coming Soon';

const CATEGORY_TABS: CategoryFilter[] = [
  'All',
  'Latest iPhones',
  'Pro Max Collection',
  'Pro Collection',
  'Standard iPhones',
  'Budget iPhones',
  'Best Deals',
  'Ex-UK iPhones',
  'Brand New iPhones',
  'Coming Soon',
];

const SERIES_FILTERS: Array<'All' | ProductSeries> = [
  'All',
  '18 Series',
  '17 Series',
  '16 Series',
  '15 Series',
  '14 Series',
  '13 Series',
  '12 Series',
  '11 Series',
  'SE Series',
  'X Series',
];

const STORAGE_FILTERS = ['All', '64GB', '128GB', '256GB', '512GB', '1TB', '2TB'];
const CONDITION_FILTERS: Array<'All' | ProductCondition> = [
  'All',
  'Brand New',
  'Ex-UK',
  'Clean Condition',
  'Refurbished',
];

const CART_STORAGE_KEY = 'caf_hub_cart_v1';

export default function App() {
  const [products, setProducts] = useState<Product[]>(INITIAL_IPHONE_CATALOG);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Hero flagship showcase selector (boxed photo & interactive 3D stage)
  const [heroModelId, setHeroModelId] = useState('iphone-18-pro-max');
  const [heroColorOverride, setHeroColorOverride] = useState<string | null>(null);
  const [heroMediaMode, setHeroMediaMode] = useState<'boxed' | '3d'>('boxed');

  // Catalog search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [seriesFilter, setSeriesFilter] = useState<'All' | ProductSeries>('All');
  const [storageFilter, setStorageFilter] = useState('All');
  const [conditionFilter, setConditionFilter] = useState<'All' | ProductCondition>('All');
  const [maxPriceKes, setMaxPriceKes] = useState<number>(0);
  const [minBattery, setMinBattery] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState(false);

  // Modals & Drawers
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Cart state persisted locally
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  // Contact enquiry form state
  const [enqName, setEnqName] = useState('');
  const [enqContact, setEnqContact] = useState('');
  const [enqSubject, setEnqSubject] = useState('General iPhone Availability Enquiry');
  const [enqMessage, setEnqMessage] = useState('');
  const [enqSending, setEnqSending] = useState(false);
  const [enqFeedback, setEnqFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage write errors in restricted browsing modes
    }
  }, [cartItems]);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  const fetchStoreData = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const prodSnap = await getDocs(query(collection(db, 'products'), limit(100)));
      if (!prodSnap.empty) {
        const remoteProducts = prodSnap.docs.map((d) => d.data() as Product);
        remoteProducts.sort((a, b) => {
          if (a.isComingSoon !== b.isComingSoon) return a.isComingSoon ? 1 : -1;
          if (b.releaseYear !== a.releaseYear) return b.releaseYear - a.releaseYear;
          return b.priceKes - a.priceKes;
        });
        setProducts(remoteProducts);
      } else {
        setProducts(INITIAL_IPHONE_CATALOG);
      }
    } catch {
      // Fall back smoothly to curated initial catalog if Firestore read is unavailable
      setProducts(INITIAL_IPHONE_CATALOG);
    }

    try {
      const settingsSnap = await getDoc(doc(db, 'storeSettings', 'main'));
      if (settingsSnap.exists()) {
        setStoreSettings({
          ...DEFAULT_STORE_SETTINGS,
          ...(settingsSnap.data() as Partial<StoreSettings>),
        });
      }
    } catch {
      // Use default store settings
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void fetchStoreData();
  }, [fetchStoreData]);

  // Hero 3D model candidates
  const heroFlagships = useMemo(() => {
    const ids = ['iphone-18-pro-max', 'iphone-17-pro-max', 'iphone-16-pro-max', 'iphone-15-pro-max'];
    const found = ids
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    return found.length > 0 ? found : products.slice(0, 4);
  }, [products]);

  const activeHeroModel =
    heroFlagships.find((p) => p.id === heroModelId) || heroFlagships[0] || products[0];

  const activeHeroColor =
    heroColorOverride && activeHeroModel?.colors.includes(heroColorOverride)
      ? heroColorOverride
      : activeHeroModel?.selectedColor || 'Natural Titanium';

  const activeHeroHex =
    COLOR_HEX_MAP[activeHeroColor] || activeHeroModel?.specs.finishHex || '#A8A39B';

  // Featured & Hot Deal strips
  const featuredModels = useMemo(
    () =>
      products
        .filter((p) => !p.isComingSoon && (p.isFeatured || p.isBestSeller))
        .slice(0, 4),
    [products]
  );

  const hotDeals = useMemo(
    () => products.filter((p) => !p.isComingSoon && p.isHotDeal).slice(0, 4),
    [products]
  );

  // Filtered catalog logic
  const { releasedFiltered, comingSoonFiltered } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matches = products.filter((p) => {
      if (q) {
        const haystack = [
          p.modelName,
          p.series,
          p.variant,
          p.condition,
          p.colors.join(' '),
          p.storageOptions.join(' '),
          p.specs.chip,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (categoryFilter === 'Coming Soon') {
        return p.isComingSoon;
      }

      if (p.isComingSoon) return false;

      if (categoryFilter === 'Latest iPhones' && p.releaseYear < 2025) return false;
      if (categoryFilter === 'Pro Max Collection' && p.variant !== 'Pro Max') return false;
      if (categoryFilter === 'Pro Collection' && p.variant !== 'Pro') return false;
      if (
        categoryFilter === 'Standard iPhones' &&
        !['Standard', 'Plus', 'Mini'].includes(p.variant)
      ) {
        return false;
      }
      if (categoryFilter === 'Budget iPhones' && p.priceKes > 45000) return false;
      if (
        categoryFilter === 'Best Deals' &&
        !p.isHotDeal &&
        !(p.originalPriceKes && p.originalPriceKes > p.priceKes)
      ) {
        return false;
      }
      if (categoryFilter === 'Ex-UK iPhones' && p.condition !== 'Ex-UK') return false;
      if (categoryFilter === 'Brand New iPhones' && p.condition !== 'Brand New') return false;

      if (seriesFilter !== 'All' && p.series !== seriesFilter) return false;
      if (storageFilter !== 'All' && !p.storageOptions.includes(storageFilter)) return false;
      if (conditionFilter !== 'All' && p.condition !== conditionFilter) return false;
      if (maxPriceKes > 0 && p.priceKes > maxPriceKes) return false;
      if (minBattery > 0 && p.batteryHealth < minBattery) return false;
      if (inStockOnly && (p.isSoldOut || p.stockQuantity <= 0)) return false;

      return true;
    });

    return {
      releasedFiltered: matches.filter((p) => !p.isComingSoon),
      comingSoonFiltered:
        categoryFilter === 'Coming Soon'
          ? matches.filter((p) => p.isComingSoon)
          : products.filter((p) => p.isComingSoon),
    };
  }, [
    products,
    searchQuery,
    categoryFilter,
    seriesFilter,
    storageFilter,
    conditionFilter,
    maxPriceKes,
    minBattery,
    inStockOnly,
  ]);

  const resetAllFilters = () => {
    setSearchQuery('');
    setCategoryFilter('All');
    setSeriesFilter('All');
    setStorageFilter('All');
    setConditionFilter('All');
    setMaxPriceKes(0);
    setMinBattery(0);
    setInStockOnly(false);
  };

  // Cart Actions
  const addToCart = (product: Product, storage?: string, color?: string) => {
    if (product.isComingSoon || product.isSoldOut || product.stockQuantity <= 0) return;
    const chosenStorage = storage || product.selectedStorage;
    const chosenColor = color || product.selectedColor;

    setCartItems((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.productId === product.id &&
          item.storage === chosenStorage &&
          item.color === chosenColor
      );
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          modelName: product.modelName,
          storage: chosenStorage,
          color: chosenColor,
          condition: product.condition,
          priceKes: product.priceKes,
          isPlaceholderPrice: product.isPlaceholderPrice,
          quantity: 1,
          image: product.images[0] || IMG_SHOWROOM,
        },
      ];
    });
    showToast(`Added ${product.modelName} (${chosenStorage}) to your bag.`);
  };

  const handleBuyNow = (product: Product, storage?: string, color?: string) => {
    addToCart(product, storage, color);
    setSelectedProduct(null);
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  const handleWhatsAppProductOrder = (product: Product, storage?: string, color?: string) => {
    const chosenStorage = storage || product.selectedStorage;
    const chosenColor = color || product.selectedColor;
    const cleanWa = storeSettings.whatsappNumber.replace(/[^0-9]/g, '');

    if (cleanWa.length >= 9) {
      const msg = buildWhatsAppOrderText(
        `INQ-${Date.now().toString(36).toUpperCase()}`,
        [
          {
            productId: product.id,
            modelName: product.modelName,
            storage: chosenStorage,
            color: chosenColor,
            condition: product.condition,
            priceKes: product.priceKes,
            isPlaceholderPrice: product.isPlaceholderPrice,
            quantity: 1,
            image: product.images[0] || '',
          },
        ],
        '',
        '',
        'Mithoo Business Center Pickup',
        ''
      );
      window.open(
        `https://wa.me/${cleanWa}?text=${encodeURIComponent(msg)}`,
        '_blank',
        'noopener,noreferrer'
      );
    } else {
      addToCart(product, chosenStorage, chosenColor);
      setSelectedProduct(null);
      setCheckoutOpen(true);
      showToast('WhatsApp number pending in Admin — use Checkout to copy order summary.');
    }
  };

  const handleUpdateCartQty = (
    productId: string,
    storage: string,
    color: string,
    delta: number
  ) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.storage === storage && item.color === color
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (productId: string, storage: string, color: string) => {
    setCartItems((prev) =>
      prev.filter(
        (item) =>
          !(item.productId === productId && item.storage === storage && item.color === color)
      )
    );
  };

  const totalBagCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  // Contact Enquiry Submit
  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnqFeedback(null);

    if (enqName.trim().length < 2) {
      setEnqFeedback({ type: 'err', text: 'Please enter your name.' });
      return;
    }
    if (enqContact.trim().length < 5) {
      setEnqFeedback({ type: 'err', text: 'Please enter your phone number or email.' });
      return;
    }
    if (enqMessage.trim().length < 4) {
      setEnqFeedback({ type: 'err', text: 'Please enter a short message or model request.' });
      return;
    }

    setEnqSending(true);
    try {
      await addDoc(collection(db, 'enquiries'), {
        name: clampString(enqName, 120),
        contact: clampString(enqContact, 120),
        subject: clampString(enqSubject, 160),
        message: clampString(enqMessage, 2000),
        status: 'new',
        createdAt: serverTimestamp(),
      });
      setEnqFeedback({
        type: 'ok',
        text: 'Enquiry received by CAF HUB CENTRE. Our Mithoo Business Center team will respond shortly.',
      });
      setEnqName('');
      setEnqContact('');
      setEnqMessage('');
    } catch (err) {
      setEnqFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit enquiry right now.',
      });
      try {
        handleFirestoreError(err, OperationType.CREATE, 'enquiries');
      } catch {
        // Error already displayed cleanly in inline feedback
      }
    } finally {
      setEnqSending(false);
    }
  };

  const scrollToSection = (id: string, nextCategory?: CategoryFilter) => {
    if (nextCategory) setCategoryFilter(nextCategory);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div id="top" className="min-h-screen bg-[#06080D] text-[#F4F6FA] flex flex-col">
      {/* Google Maps Quota Fallback Banner */}
      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-[#2F7DFF]/40 bg-[#0B1220] px-4 py-3 text-xs sm:text-sm text-white shadow-2xl flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-[#60A5FA] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <Navbar
        cartCount={totalBagCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
        activeSection="top"
      />

      <main className="flex-1">
        {/* ========================
            HERO SECTION — CINEMATIC 3D SHOWROOM
        ======================== */}
        <section className="relative overflow-hidden border-b border-white/10">
          {/* Electric blue studio ambient radial gradient */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-40 right-0 w-[680px] h-[680px] rounded-full opacity-25 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(47,125,255,0.55) 0%, rgba(16,32,74,0.2) 55%, transparent 75%)',
            }}
          />

          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Copy & CTAs */}
            <div className="lg:col-span-6 space-y-7 relative z-10">
              <div className="space-y-4">
                <p className="text-xs sm:text-sm font-medium tracking-wide text-[#60A5FA] uppercase">
                  {storeSettings.businessName} · {storeSettings.locationText}
                </p>

                <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight leading-[1.06] text-white">
                  DISCOVER YOUR NEXT iPHONE EXPERIENCE.
                </h1>

                <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                  Premium iPhones. Incredible choices. Exceptional value. Welcome to CAF HUB
                  CENTRE.
                </p>
              </div>

              {/* Prominent Action Buttons */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => scrollToSection('catalog', 'All')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>SHOP ALL IPHONES</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('catalog', 'Latest iPhones')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white text-[#06080D] hover:bg-slate-200 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>EXPLORE COLLECTION</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('catalog', 'Best Deals')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  <Flame className="w-4 h-4 text-[#60A5FA]" />
                  <span>VIEW HOT DEALS</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('contact')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-white/15 hover:bg-white/5 text-slate-200 text-sm font-medium transition-colors cursor-pointer"
                >
                  <span>CONTACT US</span>
                </button>
              </div>

              {/* Hero 3D Model & Finish Switcher */}
              {activeHeroModel && (
                <div className="rounded-2xl border border-white/10 bg-[#0B0F18]/90 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-400">
                      Interactive 3D Stage:{' '}
                      <strong className="text-white font-medium">
                        {activeHeroModel.modelName}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(activeHeroModel)}
                      className="text-xs font-medium text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      Inspect Full Specs · {formatKes(activeHeroModel.priceKes)}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {heroFlagships.map((flagship) => (
                      <button
                        key={flagship.id}
                        type="button"
                        onClick={() => {
                          setHeroModelId(flagship.id);
                          setHeroColorOverride(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          activeHeroModel.id === flagship.id
                            ? 'border-[#2F7DFF] bg-[#2F7DFF]/15 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                        }`}
                      >
                        {flagship.modelName}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] text-slate-500">Finish:</span>
                    {activeHeroModel.colors.map((c) => {
                      const hex = COLOR_HEX_MAP[c] || '#94A3B8';
                      const active = activeHeroColor === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setHeroColorOverride(c)}
                          title={c}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
                            active
                              ? 'border-[#2F7DFF] bg-[#2F7DFF]/15 text-white'
                              : 'border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/25"
                            style={{ backgroundColor: hex }}
                          />
                          <span>{c}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right Flagship Showcase (Boxed Photo + Interactive 3D Stage) */}
            <div className="lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B0F18] border border-white/10">
                  <button
                    type="button"
                    onClick={() => setHeroMediaMode('boxed')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      heroMediaMode === 'boxed'
                        ? 'bg-[#2F7DFF] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Boxed Showcase</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroMediaMode('3d')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      heroMediaMode === '3d'
                        ? 'bg-[#2F7DFF] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span>360° Interactive 3D</span>
                  </button>
                </div>

                {activeHeroModel && (
                  <span className="text-xs text-slate-400 whitespace-nowrap truncate">
                    {activeHeroModel.condition} · {activeHeroModel.selectedStorage}
                  </span>
                )}
              </div>

              {activeHeroModel && heroMediaMode === 'boxed' ? (
                <div className="relative w-full h-[460px] lg:h-[580px] rounded-2xl overflow-hidden border border-white/10 bg-[#06080D]">
                  <img
                    src={
                      activeHeroModel.id === 'iphone-18-pro-max'
                        ? IMG_18_PROMAX_BOXED
                        : activeHeroModel.images[0] || IMG_18_PROMAX_BOXED
                    }
                    alt={`${activeHeroModel.modelName} brand new boxed retail presentation`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#06080D] via-[#06080D]/20 to-transparent" />
                  <div className="absolute top-4 left-4 rounded-lg bg-black/75 border border-white/10 px-3 py-1.5 text-xs text-slate-200">
                    <span className="font-medium text-white">{activeHeroModel.modelName}</span>
                    <span aria-hidden="true" className="text-slate-500"> · </span>
                    <span className="text-slate-300">
                      {activeHeroModel.id === 'iphone-18-pro-max'
                        ? 'Boxed Edition'
                        : activeHeroModel.condition}
                    </span>
                  </div>
                  <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#60A5FA] font-medium">
                        {activeHeroModel.series} · {activeHeroColor}
                      </div>
                      <div className="text-xl font-semibold text-white font-mono-tabular mt-0.5">
                        {formatKes(activeHeroModel.priceKes)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setHeroMediaMode('3d')}
                        className="px-3.5 py-2 rounded-lg border border-white/15 bg-black/65 hover:bg-black/85 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Spin in 360° 3D
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(activeHeroModel)}
                        className="px-4 py-2 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Shop Now
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                activeHeroModel && (
                  <ThreeIphoneViewer
                    modelName={activeHeroModel.modelName}
                    finishHex={activeHeroHex}
                    cameraLayout={activeHeroModel.specs.cameraLayout}
                    frameMaterial={activeHeroModel.specs.frameMaterial}
                    notchStyle={activeHeroModel.specs.notchStyle}
                    fallbackImage={activeHeroModel.images[0]}
                  />
                )
              )}
            </div>
          </div>
        </section>

        {/* ========================
            FEATURED PRO MAX & BEST SELLERS
        ======================== */}
        <section id="featured" className="py-16 border-b border-white/10 bg-[#080B12]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-12">
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#60A5FA] uppercase tracking-wider">
                    Flagship Selection
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-semibold text-white mt-1">
                    Best-Selling & Featured iPhones
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => scrollToSection('catalog', 'Pro Max Collection')}
                  className="text-sm font-medium text-[#60A5FA] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>View Pro Max Collection</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {featuredModels.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onViewDetails={setSelectedProduct}
                    onAddToCart={(p) => addToCart(p)}
                    onBuyNow={(p) => handleBuyNow(p)}
                    onWhatsAppOrder={(p) => handleWhatsAppProductOrder(p)}
                  />
                ))}
              </div>
            </div>

            {hotDeals.length > 0 && (
              <div className="space-y-6 pt-4 border-t border-white/10">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-[#60A5FA] uppercase tracking-wider">
                      Special Nairobi Offers
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-semibold text-white mt-1">
                      Hot Deals & Value Picks
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => scrollToSection('catalog', 'Best Deals')}
                    className="text-sm font-medium text-[#60A5FA] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Browse All Hot Deals</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {hotDeals.map((product) => (
                    <ProductCard
                      key={`deal-${product.id}`}
                      product={product}
                      onViewDetails={setSelectedProduct}
                      onAddToCart={(p) => addToCart(p)}
                      onBuyNow={(p) => handleBuyNow(p)}
                      onWhatsAppOrder={(p) => handleWhatsAppProductOrder(p)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ========================
            COMPLETE CATALOG & ADVANCED FILTERING
        ======================== */}
        <section id="catalog" className="py-20">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#60A5FA] uppercase tracking-wider">
                  Complete Lineup · iPhone X through iPhone 18 Pro Max
                </p>
                <h2 className="text-3xl font-semibold text-white">
                  Explore the iPhone Collection
                </h2>
                <p className="text-sm text-slate-400 max-w-2xl">
                  Filter by generation, storage, condition, battery health, or budget in Kenyan
                  Shillings (KES). Listed guide prices are editable directly by CAF HUB CENTRE
                  management.
                </p>
              </div>
              <div className="text-xs text-slate-400 font-mono-tabular">
                {loadingCatalog
                  ? 'Syncing catalog...'
                  : `${releasedFiltered.length} released models shown`}
              </div>
            </div>

            {/* Category Quick Filter Strip */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {CATEGORY_TABS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#2F7DFF] border-[#2F7DFF] text-white'
                      : 'bg-[#0C1018] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Search & Multi-Facet Filter Bar */}
            <div className="rounded-2xl border border-white/10 bg-[#0B0F18] p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-5 relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search iPhone model, chip, color, or capacity..."
                    aria-label="Search iPhones"
                    className="w-full rounded-lg border border-white/15 bg-[#06080D] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2F7DFF]"
                  />
                </div>

                <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <select
                    aria-label="Filter by generation"
                    value={seriesFilter}
                    onChange={(e) => setSeriesFilter(e.target.value as 'All' | ProductSeries)}
                    className="rounded-lg border border-white/15 bg-[#06080D] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#2F7DFF]"
                  >
                    {SERIES_FILTERS.map((s) => (
                      <option key={s} value={s}>
                        {s === 'All' ? 'All Generations' : s}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by storage"
                    value={storageFilter}
                    onChange={(e) => setStorageFilter(e.target.value)}
                    className="rounded-lg border border-white/15 bg-[#06080D] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#2F7DFF]"
                  >
                    {STORAGE_FILTERS.map((st) => (
                      <option key={st} value={st}>
                        {st === 'All' ? 'All Storage' : st}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by condition"
                    value={conditionFilter}
                    onChange={(e) => setConditionFilter(e.target.value as 'All' | ProductCondition)}
                    className="rounded-lg border border-white/15 bg-[#06080D] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#2F7DFF]"
                  >
                    {CONDITION_FILTERS.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond === 'All' ? 'All Conditions' : cond}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by max price"
                    value={maxPriceKes}
                    onChange={(e) => setMaxPriceKes(Number(e.target.value))}
                    className="rounded-lg border border-white/15 bg-[#06080D] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#2F7DFF]"
                  >
                    <option value={0}>Any KES Price</option>
                    <option value={40000}>Up to KES 40,000</option>
                    <option value={70000}>Up to KES 70,000</option>
                    <option value={110000}>Up to KES 110,000</option>
                    <option value={160000}>Up to KES 160,000</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/8 text-xs">
                <div className="flex flex-wrap items-center gap-4 text-slate-300">
                  <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span>Min Battery Health:</span>
                    <select
                      aria-label="Filter by battery health"
                      value={minBattery}
                      onChange={(e) => setMinBattery(Number(e.target.value))}
                      className="rounded-md border border-white/15 bg-[#06080D] px-2.5 py-1 text-xs text-white"
                    >
                      <option value={0}>Any</option>
                      <option value={85}>85%+</option>
                      <option value={90}>90%+</option>
                      <option value={100}>100% Brand New</option>
                    </select>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                    />
                    <span>In Stock Only</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              </div>
            </div>

            {/* Product Grid */}
            {categoryFilter !== 'Coming Soon' && (
              <>
                {releasedFiltered.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-[#0B0F18] p-12 text-center space-y-3">
                    <Smartphone className="w-10 h-10 text-slate-600 mx-auto" />
                    <h3 className="text-lg font-semibold text-white">No matching iPhones found</h3>
                    <p className="text-sm text-slate-400 max-w-md mx-auto">
                      Try clearing a storage, condition, or KES price limit to view more models.
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="px-4 py-2 rounded-lg bg-[#2F7DFF] text-white text-xs font-medium cursor-pointer"
                    >
                      Show All iPhones
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                    {releasedFiltered.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onViewDetails={setSelectedProduct}
                        onAddToCart={(p) => addToCart(p)}
                        onBuyNow={(p) => handleBuyNow(p)}
                        onWhatsAppOrder={(p) => handleWhatsAppProductOrder(p)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Clearly Labelled Coming Soon Section */}
            {comingSoonFiltered.length > 0 && (
              <div className="pt-10 border-t border-white/10 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-[#60A5FA]">
                      <Sparkles className="w-4 h-4" />
                      <span>Anticipated Releases · Unreleased Hardware</span>
                    </div>
                    <h3 className="text-2xl font-semibold text-white mt-1">
                      Coming Soon to CAF HUB CENTRE
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                      Models below have not been officially released yet. Specifications and Kenyan
                      pricing are marked Pending Official Release until Apple announces them.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {comingSoonFiltered.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onViewDetails={setSelectedProduct}
                      onAddToCart={(p) => addToCart(p)}
                      onBuyNow={(p) => handleBuyNow(p)}
                      onWhatsAppOrder={(p) => handleWhatsAppProductOrder(p)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ========================
            CAMERA SHOWCASE & COMPARATOR
        ======================== */}
        <CameraShowcase products={products} />

        {/* ========================
            ABOUT CAF HUB CENTRE
        ======================== */}
        <section id="about" className="py-20 border-t border-white/10 bg-[#080B12]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/10 aspect-[4/3]">
              <img
                src={IMG_SHOWROOM}
                alt="CAF HUB CENTRE futuristic iPhone showroom in Nairobi"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#06080D]/90 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5">
                <div className="text-xs font-medium text-[#60A5FA]">Nairobi Flagship Store</div>
                <div className="text-lg font-semibold text-white mt-0.5">
                  {storeSettings.locationText}
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#60A5FA] uppercase tracking-wider">
                  About Us
                </p>
                <h2 className="text-3xl font-semibold text-white">
                  Your Trusted Nairobi Destination for Authentic iPhones
                </h2>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Located at Mithoo Business Center in the heart of Nairobi, CAF HUB CENTRE pairs
                  transparent grading and verified Apple diagnostics with seamless Kenyan Shilling
                  checkout, M-Pesa readiness, and personal in-store inspection.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-white/10 bg-[#0C1018] p-4 space-y-1.5">
                  <ShieldCheck className="w-5 h-5 text-[#2F7DFF]" />
                  <h3 className="text-sm font-semibold text-white">Verified Diagnostics</h3>
                  <p className="text-xs text-slate-400">
                    Every Brand New, Clean Condition, and Ex-UK device passes Face ID, True Tone,
                    camera, and battery health checks.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0C1018] p-4 space-y-1.5">
                  <Award className="w-5 h-5 text-[#2F7DFF]" />
                  <h3 className="text-sm font-semibold text-white">Clear Warranty Terms</h3>
                  <p className="text-xs text-slate-400">
                    Every listing states exact storage, finish, battery health %, and warranty
                    duration upfront before you buy.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0C1018] p-4 space-y-1.5">
                  <Truck className="w-5 h-5 text-[#2F7DFF]" />
                  <h3 className="text-sm font-semibold text-white">Pickup or Nairobi Delivery</h3>
                  <p className="text-xs text-slate-400">
                    Inspect in person at Mithoo Business Center or arrange swift rider dispatch
                    across Nairobi estates.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0C1018] p-4 space-y-1.5">
                  <MessageCircle className="w-5 h-5 text-[#2F7DFF]" />
                  <h3 className="text-sm font-semibold text-white">M-Pesa & WhatsApp Support</h3>
                  <p className="text-xs text-slate-400">
                    Instant WhatsApp order summaries and Safaricom M-Pesa STK Push integration ready
                    for verified store accounts.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================
            STORE LOCATION MAP & CONTACT FORM
        ======================== */}
        <section id="contact" className="py-20 border-t border-white/10">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#60A5FA] uppercase tracking-wider">
                Visit Us in Nairobi
              </p>
              <h2 className="text-3xl font-semibold text-white">
                Mithoo Business Center · Location & Enquiries
              </h2>
              <p className="text-sm text-slate-400 max-w-2xl">
                Locate CAF HUB CENTRE on the interactive map, view store hours, or send an instant
                stock or trade-in enquiry directly to our team.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Map + Direct Contact Details */}
              <div className="lg:col-span-6 space-y-5">
                <StoreLocationMap storeSettings={storeSettings} />

                <div className="rounded-2xl border border-white/10 bg-[#0B0F18] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="text-slate-400 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#2F7DFF]" />
                      <span>Store Address</span>
                    </div>
                    <div className="text-sm font-medium text-white">
                      {storeSettings.locationText}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#2F7DFF]" />
                      <span>Opening Hours</span>
                    </div>
                    <div className="text-sm font-medium text-white">
                      {storeSettings.openingHours || 'Mon – Sat · 8:30 AM – 7:00 PM EAT'}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-slate-400 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#2F7DFF]" />
                      <span>Phone / WhatsApp</span>
                    </div>
                    {storeSettings.phone || storeSettings.whatsappNumber ? (
                      <div className="flex flex-wrap items-center gap-3 text-sm font-medium text-white">
                        {storeSettings.phone && (
                          <a
                            href={`tel:${storeSettings.phone}`}
                            className="hover:text-[#60A5FA] transition-colors"
                          >
                            {storeSettings.phone}
                          </a>
                        )}
                        {storeSettings.whatsappNumber && (
                          <a
                            href={`https://wa.me/${storeSettings.whatsappNumber.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#60A5FA] hover:underline"
                          >
                            Chat on WhatsApp
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="text-slate-500">Set store phone & WhatsApp in Admin</div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="text-slate-400 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#2F7DFF]" />
                      <span>Email & Socials</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-white">
                      {storeSettings.email ? (
                        <a
                          href={`mailto:${storeSettings.email}`}
                          className="hover:text-[#60A5FA] transition-colors"
                        >
                          {storeSettings.email}
                        </a>
                      ) : (
                        <span className="text-xs text-slate-500">Set store email in Admin</span>
                      )}
                      {storeSettings.instagramUrl && (
                        <a
                          href={storeSettings.instagramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#60A5FA] hover:underline"
                        >
                          Instagram
                        </a>
                      )}
                      {storeSettings.tiktokUrl && (
                        <a
                          href={storeSettings.tiktokUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#60A5FA] hover:underline"
                        >
                          TikTok
                        </a>
                      )}
                      {storeSettings.xUrl && (
                        <a
                          href={storeSettings.xUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#60A5FA] hover:underline"
                        >
                          X
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Enquiry Form */}
              <form
                onSubmit={handleEnquirySubmit}
                className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#0B0F18] p-6 sm:p-8 space-y-5"
              >
                <div>
                  <h3 className="text-xl font-semibold text-white">Send an Enquiry</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Ask about real-time stock, storage availability, or priority alerts for upcoming
                    releases.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Your Name</span>
                    <input
                      type="text"
                      required
                      value={enqName}
                      onChange={(e) => setEnqName(e.target.value)}
                      placeholder="e.g. Faith Wanjiku"
                      className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#2F7DFF]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">
                      Phone or Email
                    </span>
                    <input
                      type="text"
                      required
                      value={enqContact}
                      onChange={(e) => setEnqContact(e.target.value)}
                      placeholder="e.g. 07XX XXX XXX"
                      className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#2F7DFF]"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Subject</span>
                  <input
                    type="text"
                    required
                    value={enqSubject}
                    onChange={(e) => setEnqSubject(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#2F7DFF]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Message</span>
                  <textarea
                    rows={4}
                    required
                    value={enqMessage}
                    onChange={(e) => setEnqMessage(e.target.value)}
                    placeholder="Let us know which iPhone model, storage, or color you are looking for..."
                    className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#2F7DFF]"
                  />
                </label>

                {enqFeedback && (
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      enqFeedback.type === 'ok'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                        : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    {enqFeedback.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={enqSending}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{enqSending ? 'Sending Enquiry...' : 'Submit Enquiry'}</span>
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#05070B] py-10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-slate-400">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-white">CAF HUB CENTRE</div>
            <div>Mithoo Business Center, Nairobi, Kenya · Currency: Kenyan Shillings (KES)</div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <a href="#catalog" className="hover:text-white transition-colors">
              Collection
            </a>
            <a href="#cameras" className="hover:text-white transition-colors">
              Cameras
            </a>
            <a href="#about" className="hover:text-white transition-colors">
              About
            </a>
            <a href="#contact" className="hover:text-white transition-colors">
              Location
            </a>
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Admin Dashboard
            </button>
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={(p, storage, color) => {
          addToCart(p, storage, color);
        }}
        onBuyNow={(p, storage, color) => handleBuyNow(p, storage, color)}
        onWhatsAppOrder={(p, storage, color) => handleWhatsAppProductOrder(p, storage, color)}
      />

      <CartDrawer
        isOpen={cartOpen}
        items={cartItems}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        isOpen={checkoutOpen}
        items={cartItems}
        storeSettings={storeSettings}
        onClose={() => setCheckoutOpen(false)}
        onOrderComplete={() => {
          setCartItems([]);
          showToast('Order recorded! Thank you for shopping with CAF HUB CENTRE.');
        }}
      />

      <AdminDashboard
        isOpen={adminOpen}
        products={products}
        storeSettings={storeSettings}
        onClose={() => setAdminOpen(false)}
        onRefreshData={() => {
          void fetchStoreData();
        }}
      />
    </div>
  );
}
