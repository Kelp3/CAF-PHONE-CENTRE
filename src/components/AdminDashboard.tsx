import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Inbox,
  LogIn,
  LogOut,
  Package,
  Plus,
  Save,
  Settings,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Enquiry,
  OperationType,
  Order,
  Product,
  ProductCondition,
  ProductSeries,
  ProductVariant,
  StoreSettings,
} from '../types';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  auth,
  clampString,
  db,
  googleProvider,
  handleFirestoreError,
  sanitizeId,
} from '../firebase';
import {
  COLOR_HEX_MAP,
  IMG_18_PROMAX_BOXED,
  IMG_CAMERA_MACRO,
  IMG_CLASSIC_SILVER,
  IMG_PRO_BLACK,
  IMG_PRO_TITANIUM,
  IMG_SHOWROOM,
  IMG_STD_COBALT,
  INITIAL_IPHONE_CATALOG,
  formatKes,
} from '../data/iphoneCatalog';

interface AdminDashboardProps {
  isOpen: boolean;
  products: Product[];
  storeSettings: StoreSettings;
  onClose: () => void;
  onRefreshData: () => void;
}

type AdminTab = 'products' | 'orders' | 'enquiries' | 'settings';

const SERIES_OPTIONS: ProductSeries[] = [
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
  'Coming Soon',
];

const VARIANT_OPTIONS: ProductVariant[] = [
  'Pro Max',
  'Pro',
  'Plus',
  'Standard',
  'Mini',
  'SE',
  'Air',
  'Other',
];

const CONDITION_OPTIONS: ProductCondition[] = [
  'Brand New',
  'Ex-UK',
  'Clean Condition',
  'Refurbished',
  'Pre-Order',
];

const STUDIO_IMAGE_PRESETS = [
  { label: 'Boxed iPhone 18 Pro Max', url: IMG_18_PROMAX_BOXED },
  { label: 'Natural Titanium Pro Max', url: IMG_PRO_TITANIUM },
  { label: 'Obsidian Black Pro', url: IMG_PRO_BLACK },
  { label: 'Cobalt Ultramarine Dual', url: IMG_STD_COBALT },
  { label: 'Silver Stainless Pro', url: IMG_CLASSIC_SILVER },
  { label: 'Macro Camera Array', url: IMG_CAMERA_MACRO },
  { label: 'Showroom Backdrop', url: IMG_SHOWROOM },
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  isOpen,
  products,
  storeSettings,
  onClose,
  onRefreshData,
}) => {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [orders, setOrders] = useState<Order[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [mpesaStatus, setMpesaStatus] = useState<{ configured: boolean; env: string } | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Product Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modelName, setModelName] = useState('');
  const [series, setSeries] = useState<ProductSeries>('16 Series');
  const [variant, setVariant] = useState<ProductVariant>('Pro Max');
  const [releaseYear, setReleaseYear] = useState(2024);
  const [priceKes, setPriceKes] = useState(125000);
  const [originalPriceKes, setOriginalPriceKes] = useState<number>(0);
  const [isPlaceholderPrice, setIsPlaceholderPrice] = useState(false);
  const [storageText, setStorageText] = useState('128GB, 256GB, 512GB');
  const [colorsText, setColorsText] = useState('Natural Titanium, Black Titanium');
  const [condition, setCondition] = useState<ProductCondition>('Brand New');
  const [batteryHealth, setBatteryHealth] = useState(100);
  const [stockQuantity, setStockQuantity] = useState(5);
  const [isSoldOut, setIsSoldOut] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isHotDeal, setIsHotDeal] = useState(false);
  const [isComingSoon, setIsComingSoon] = useState(false);
  const [warranty, setWarranty] = useState('1 Year Apple Official Warranty');
  const [description, setDescription] = useState('');
  const [imageUrlsText, setImageUrlsText] = useState(IMG_PRO_TITANIUM);

  // Store Settings Form State
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(storeSettings);

  useEffect(() => {
    setSettingsDraft(storeSettings);
  }, [storeSettings]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser || !nextUser.emailVerified) {
        setIsAuthorizedAdmin(false);
        setAuthChecking(false);
        return;
      }

      if (nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
        setIsAuthorizedAdmin(true);
        setAuthChecking(false);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAuthorizedAdmin(adminSnap.exists());
      } catch {
        setIsAuthorizedAdmin(false);
      } finally {
        setAuthChecking(false);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isOpen || !isAuthorizedAdmin) return;
    void loadAdminData();
    fetch('/api/mpesa/config-status')
      .then((r) => r.json())
      .then((d) => setMpesaStatus(d))
      .catch(() => setMpesaStatus(null));
  }, [isOpen, isAuthorizedAdmin]);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadAdminData = async () => {
    try {
      const ordersQ = query(
        collection(db, 'orders'),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const ordersSnap = await getDocs(ordersQ);
      setOrders(
        ordersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'orders');
    }

    try {
      const enqQ = query(
        collection(db, 'enquiries'),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const enqSnap = await getDocs(enqQ);
      setEnquiries(
        enqSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Enquiry, 'id'>) }))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'enquiries');
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const resetProductForm = () => {
    setEditingId(null);
    setModelName('');
    setSeries('16 Series');
    setVariant('Pro Max');
    setReleaseYear(2024);
    setPriceKes(125000);
    setOriginalPriceKes(0);
    setIsPlaceholderPrice(false);
    setStorageText('128GB, 256GB, 512GB');
    setColorsText('Natural Titanium, Black Titanium');
    setCondition('Brand New');
    setBatteryHealth(100);
    setStockQuantity(5);
    setIsSoldOut(false);
    setIsFeatured(false);
    setIsBestSeller(false);
    setIsHotDeal(false);
    setIsComingSoon(false);
    setWarranty('1 Year Apple Official Warranty');
    setDescription('');
    setImageUrlsText(IMG_PRO_TITANIUM);
  };

  const startEditProduct = (p: Product) => {
    setEditingId(p.id);
    setModelName(p.modelName);
    setSeries(p.series);
    setVariant(p.variant);
    setReleaseYear(p.releaseYear);
    setPriceKes(p.priceKes);
    setOriginalPriceKes(p.originalPriceKes || 0);
    setIsPlaceholderPrice(p.isPlaceholderPrice);
    setStorageText(p.storageOptions.join(', '));
    setColorsText(p.colors.join(', '));
    setCondition(p.condition);
    setBatteryHealth(p.batteryHealth);
    setStockQuantity(p.stockQuantity);
    setIsSoldOut(p.isSoldOut);
    setIsFeatured(p.isFeatured);
    setIsBestSeller(p.isBestSeller);
    setIsHotDeal(p.isHotDeal);
    setIsComingSoon(p.isComingSoon);
    setWarranty(p.warranty);
    setDescription(p.description);
    setImageUrlsText(p.images.join('\n'));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = clampString(modelName, 120);
    if (cleanName.length < 2) {
      showNotice('Enter a valid iPhone model name.');
      return;
    }

    const id = editingId || sanitizeId(cleanName) || `iphone-${Date.now()}`;
    const storageList = storageText
      .split(',')
      .map((s) => clampString(s, 32))
      .filter(Boolean)
      .slice(0, 8);
    const colorList = colorsText
      .split(',')
      .map((c) => clampString(c, 64))
      .filter(Boolean)
      .slice(0, 10);
    const imageList = imageUrlsText
      .split(/\n|,/)
      .map((u) => u.trim())
      .filter((u) => u.startsWith('https://') || u.startsWith('/src/assets/'))
      .slice(0, 10);

    const existing = products.find((p) => p.id === id);
    const primaryColor = colorList[0] || 'Black';

    const payload: Record<string, unknown> = {
      id,
      modelName: cleanName,
      series,
      variant,
      releaseYear: Number(releaseYear) || 2024,
      isComingSoon,
      priceKes: Math.max(0, Math.round(Number(priceKes) || 0)),
      isPlaceholderPrice,
      storageOptions: storageList.length > 0 ? storageList : ['128GB'],
      selectedStorage: storageList[0] || '128GB',
      colors: colorList.length > 0 ? colorList : ['Black'],
      selectedColor: primaryColor,
      condition,
      batteryHealth: Math.min(100, Math.max(0, Math.round(Number(batteryHealth) || 100))),
      stockQuantity: Math.max(0, Math.round(Number(stockQuantity) || 0)),
      isSoldOut: isSoldOut || Number(stockQuantity) <= 0,
      isFeatured,
      isBestSeller,
      isHotDeal,
      warranty: clampString(warranty, 120),
      description: clampString(description, 2000),
      images: imageList.length > 0 ? imageList : [IMG_PRO_TITANIUM],
      specs: existing?.specs || {
        display: 'Super Retina XDR OLED',
        chip: 'Apple Silicon',
        mainCamera: '48MP / 12MP Fusion Main',
        ultraWideCamera: '12MP Ultra Wide',
        telephotoCamera: variant.includes('Pro') ? 'Optical Telephoto' : 'Digital Zoom',
        frontCamera: '12MP TrueDepth',
        opticalZoom: variant.includes('Pro') ? 'Up to 5x Optical' : '1x / 2x',
        videoRecording: '4K Dolby Vision HDR',
        nightMode: 'Photonic Engine Night Mode',
        portraitMode: 'Portrait Mode with Depth Control',
        chargingPort: 'USB-C / Lightning',
        waterResistance: 'IP68',
        cameraLayout: variant.includes('Pro') ? 'triple-pro' : 'dual-vertical',
        frameMaterial: variant.includes('Pro') ? 'titanium' : 'aluminum',
        notchStyle: 'dynamic-island',
        finishHex: COLOR_HEX_MAP[primaryColor] || '#A8A39B',
      },
      updatedAt: serverTimestamp(),
    };

    if (originalPriceKes > priceKes) {
      payload.originalPriceKes = Math.round(originalPriceKes);
      payload.discountPercent = Math.min(
        95,
        Math.round(((originalPriceKes - priceKes) / originalPriceKes) * 100)
      );
    }

    setBusy(true);
    try {
      await setDoc(doc(db, 'products', id), payload);
      showNotice(`Saved ${cleanName} to Firestore.`);
      resetProductForm();
      onRefreshData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'products', id));
      showNotice('Product deleted from catalog.');
      onRefreshData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSeedCatalogToFirestore = async () => {
    setBusy(true);
    try {
      const batchSize = 20;
      for (let i = 0; i < INITIAL_IPHONE_CATALOG.length; i += batchSize) {
        const batch = writeBatch(db);
        const chunk = INITIAL_IPHONE_CATALOG.slice(i, i + batchSize);
        chunk.forEach((p) => {
          batch.set(doc(db, 'products', p.id), {
            ...p,
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
      showNotice(`Synced all ${INITIAL_IPHONE_CATALOG.length} iPhone models to Firestore.`);
      onRefreshData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateOrderStatus = async (
    order: Order,
    orderStatus: Order['orderStatus'],
    paymentStatus: Order['paymentStatus']
  ) => {
    if (!order.id) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        orderStatus,
        paymentStatus,
        updatedAt: serverTimestamp(),
      });
      showNotice(`Order ${order.orderCode} updated.`);
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleUpdateEnquiryStatus = async (enquiry: Enquiry, status: Enquiry['status']) => {
    if (!enquiry.id) return;
    try {
      await updateDoc(doc(db, 'enquiries', enquiry.id), { status });
      showNotice('Enquiry status updated.');
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `enquiries/${enquiry.id}`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        businessName: clampString(settingsDraft.businessName || 'CAF HUB CENTRE', 120),
        locationText: clampString(
          settingsDraft.locationText || 'Mithoo Business Center, Nairobi, Kenya',
          240
        ),
        phone: clampString(settingsDraft.phone || '', 40),
        whatsappNumber: clampString(settingsDraft.whatsappNumber || '', 40),
        email: clampString(settingsDraft.email || '', 120),
        openingHours: clampString(settingsDraft.openingHours || '', 120),
        instagramUrl: clampString(settingsDraft.instagramUrl || '', 240),
        tiktokUrl: clampString(settingsDraft.tiktokUrl || '', 240),
        xUrl: clampString(settingsDraft.xUrl || '', 240),
        mpesaNotice: clampString(settingsDraft.mpesaNotice || '', 300),
        updatedAt: serverTimestamp(),
      };
      if (
        typeof settingsDraft.mapLat === 'number' &&
        !Number.isNaN(settingsDraft.mapLat) &&
        settingsDraft.mapLat !== 0
      ) {
        payload.mapLat = settingsDraft.mapLat;
      }
      if (
        typeof settingsDraft.mapLng === 'number' &&
        !Number.isNaN(settingsDraft.mapLng) &&
        settingsDraft.mapLng !== 0
      ) {
        payload.mapLng = settingsDraft.mapLng;
      }
      await setDoc(doc(db, 'storeSettings', 'main'), payload);
      showNotice('Store contact & location settings saved.');
      onRefreshData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'storeSettings/main');
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="CAF HUB CENTRE Admin Dashboard"
    >
      <div className="w-full max-w-6xl rounded-2xl border border-white/12 bg-[#080B13] shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-white">CAF HUB CENTRE Admin Dashboard</h2>
            <p className="text-xs text-slate-400">
              Manage iPhone prices (KES), stock, images, orders, enquiries & store details
            </p>
          </div>
          <div className="flex items-center gap-3">
            {user && (
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin"
              className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {toast && (
          <div className="bg-[#2F7DFF]/20 border-b border-[#2F7DFF]/40 px-6 py-2.5 text-xs text-blue-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#60A5FA]" />
            <span>{toast}</span>
          </div>
        )}

        {/* Auth Gate */}
        {authChecking ? (
          <div className="p-12 text-center text-sm text-slate-400">Verifying admin session...</div>
        ) : !user || !isAuthorizedAdmin ? (
          <div className="p-10 sm:p-16 text-center max-w-md mx-auto space-y-4">
            <h3 className="text-xl font-semibold text-white">Administrator Sign-In Required</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Sign in with the verified store owner Google account ({BOOTSTRAPPED_ADMIN_EMAIL}) to
              manage CAF HUB CENTRE inventory, KES prices, orders, and store contacts.
            </p>
            {user && !isAuthorizedAdmin && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                Signed in as {user.email}, which is not listed as an authorized store admin.
              </div>
            )}
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] text-white text-sm font-semibold cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In with Google</span>
            </button>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-3 border-b border-white/10 bg-[#0B101B] shrink-0">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'products', label: 'Products & Pricing', icon: Package },
                    { id: 'orders', label: `Orders (${orders.length})`, icon: ShoppingBag },
                    { id: 'enquiries', label: `Enquiries (${enquiries.length})`, icon: Inbox },
                    { id: 'settings', label: 'Store Contact & M-Pesa', icon: Settings },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        activeTab === tab.id
                          ? 'bg-[#2F7DFF] text-white'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleSeedCatalogToFirestore}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-[#60A5FA]" />
                <span>Sync Default X–18 Catalog to DB</span>
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {activeTab === 'products' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Editor Form */}
                  <form
                    onSubmit={handleSaveProduct}
                    className="lg:col-span-5 space-y-4 rounded-xl border border-white/10 bg-[#0D131F] p-5 h-fit"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-semibold text-white">
                        {editingId ? `Edit: ${modelName}` : 'Add New iPhone Model'}
                      </h3>
                      {editingId && (
                        <button
                          type="button"
                          onClick={resetProductForm}
                          className="text-xs text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          + New Model
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-xs text-slate-400">Model Name</span>
                        <input
                          type="text"
                          required
                          value={modelName}
                          onChange={(e) => setModelName(e.target.value)}
                          placeholder="e.g. iPhone 15 Pro Max"
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Generation Series</span>
                        <select
                          value={series}
                          onChange={(e) => setSeries(e.target.value as ProductSeries)}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                        >
                          {SERIES_OPTIONS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Variant</span>
                        <select
                          value={variant}
                          onChange={(e) => setVariant(e.target.value as ProductVariant)}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                        >
                          {VARIANT_OPTIONS.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Selling Price (KES)</span>
                        <input
                          type="number"
                          min={0}
                          required
                          value={priceKes}
                          onChange={(e) => setPriceKes(Number(e.target.value))}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white font-mono-tabular"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Original Price (Optional KES)</span>
                        <input
                          type="number"
                          min={0}
                          value={originalPriceKes}
                          onChange={(e) => setOriginalPriceKes(Number(e.target.value))}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white font-mono-tabular"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Condition</span>
                        <select
                          value={condition}
                          onChange={(e) => setCondition(e.target.value as ProductCondition)}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                        >
                          {CONDITION_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Battery Health (%)</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={batteryHealth}
                          onChange={(e) => setBatteryHealth(Number(e.target.value))}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white font-mono-tabular"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Stock Quantity</span>
                        <input
                          type="number"
                          min={0}
                          value={stockQuantity}
                          onChange={(e) => setStockQuantity(Number(e.target.value))}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white font-mono-tabular"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Release Year</span>
                        <input
                          type="number"
                          min={2017}
                          max={2030}
                          value={releaseYear}
                          onChange={(e) => setReleaseYear(Number(e.target.value))}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white font-mono-tabular"
                        />
                      </label>

                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-xs text-slate-400">
                          Storage Capacities (comma-separated)
                        </span>
                        <input
                          type="text"
                          value={storageText}
                          onChange={(e) => setStorageText(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                        />
                      </label>

                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-xs text-slate-400">
                          Color Variations (comma-separated)
                        </span>
                        <input
                          type="text"
                          value={colorsText}
                          onChange={(e) => setColorsText(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                        />
                      </label>

                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-xs text-slate-400">Warranty Label</span>
                        <input
                          type="text"
                          value={warranty}
                          onChange={(e) => setWarranty(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                        />
                      </label>

                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-xs text-slate-400">
                          Product Image URLs (one per line)
                        </span>
                        <textarea
                          rows={2}
                          value={imageUrlsText}
                          onChange={(e) => setImageUrlsText(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-xs text-white font-mono-tabular"
                        />
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {STUDIO_IMAGE_PRESETS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setImageUrlsText(preset.url)}
                              className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-[10px] text-slate-300 cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </label>

                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-xs text-slate-400">Description</span>
                        <textarea
                          rows={3}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!isPlaceholderPrice}
                          onChange={(e) => setIsPlaceholderPrice(!e.target.checked)}
                        />
                        <span>Confirmed Store Price</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSoldOut}
                          onChange={(e) => setIsSoldOut(e.target.checked)}
                        />
                        <span>Mark Sold Out</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isFeatured}
                          onChange={(e) => setIsFeatured(e.target.checked)}
                        />
                        <span>Featured</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isBestSeller}
                          onChange={(e) => setIsBestSeller(e.target.checked)}
                        />
                        <span>Best Seller</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isHotDeal}
                          onChange={(e) => setIsHotDeal(e.target.checked)}
                        />
                        <span>Hot Deal</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isComingSoon}
                          onChange={(e) => setIsComingSoon(e.target.checked)}
                        />
                        <span>Coming Soon</span>
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] text-white text-sm font-semibold cursor-pointer"
                    >
                      {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      <span>{editingId ? 'Save Changes' : 'Add iPhone to Store'}</span>
                    </button>
                  </form>

                  {/* Product List */}
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-semibold text-white">
                        Catalog Inventory ({products.length} models)
                      </h3>
                    </div>
                    <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
                      {products.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0D131F] p-3.5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={p.images[0]}
                              alt={p.modelName}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-lg object-cover bg-black shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-white truncate">
                                {p.modelName}
                              </div>
                              <div className="text-xs text-slate-400">
                                {p.series} · {p.condition} · Stock: {p.stockQuantity} ·{' '}
                                <span className="font-mono-tabular text-slate-200">
                                  {p.isComingSoon ? 'Coming Soon' : formatKes(p.priceKes)}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditProduct(p)}
                              className="px-3 py-1.5 rounded-lg border border-white/12 hover:bg-white/5 text-xs text-white cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p.id)}
                              aria-label={`Delete ${p.modelName}`}
                              className="p-1.5 rounded-lg border border-white/10 text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'orders' && (
                <div className="space-y-4">
                  <h3 className="text-base font-semibold text-white">Customer Orders</h3>
                  {orders.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-[#0D131F] p-8 text-center text-sm text-slate-400">
                      No orders recorded yet. Orders placed via M-Pesa or WhatsApp appear here.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {orders.map((order) => (
                        <div
                          key={order.id}
                          className="rounded-xl border border-white/10 bg-[#0D131F] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-sm font-semibold text-white">
                              <span className="font-mono-tabular">{order.orderCode}</span>
                              <span className="text-slate-500">·</span>
                              <span>{order.customerName}</span>
                              <span className="text-slate-500">·</span>
                              <span className="font-mono-tabular text-slate-300">
                                {order.customerPhone}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">
                              {order.items
                                .map((i) => `${i.quantity}x ${i.modelName} (${i.storage})`)
                                .join(', ')}
                            </div>
                            <div className="text-xs text-slate-300 font-mono-tabular">
                              Total: {formatKes(order.totalKes)} · Method: {order.paymentMethod} ·{' '}
                              {order.deliveryMethod}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label="Payment Status"
                              value={order.paymentStatus}
                              onChange={(e) =>
                                void handleUpdateOrderStatus(
                                  order,
                                  order.orderStatus,
                                  e.target.value as Order['paymentStatus']
                                )
                              }
                              className="rounded-lg border border-white/15 bg-[#06080D] px-2.5 py-1.5 text-xs text-white"
                            >
                              <option value="pending">Payment Pending</option>
                              <option value="stk_sent">STK Sent</option>
                              <option value="whatsapp_initiated">WhatsApp Sent</option>
                              <option value="paid">Paid</option>
                              <option value="failed">Failed</option>
                            </select>

                            <select
                              aria-label="Order Status"
                              value={order.orderStatus}
                              onChange={(e) =>
                                void handleUpdateOrderStatus(
                                  order,
                                  e.target.value as Order['orderStatus'],
                                  order.paymentStatus
                                )
                              }
                              className="rounded-lg border border-white/15 bg-[#06080D] px-2.5 py-1.5 text-xs text-white"
                            >
                              <option value="pending">Pending</option>
                              <option value="confirmed">Confirmed</option>
                              <option value="dispatched">Dispatched</option>
                              <option value="completed">Completed</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'enquiries' && (
                <div className="space-y-4">
                  <h3 className="text-base font-semibold text-white">Customer Enquiries</h3>
                  {enquiries.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-[#0D131F] p-8 text-center text-sm text-slate-400">
                      No enquiries submitted yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {enquiries.map((enq) => (
                        <div
                          key={enq.id}
                          className="rounded-xl border border-white/10 bg-[#0D131F] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="text-sm font-semibold text-white">
                              {enq.subject} · <span className="text-slate-300">{enq.name}</span>
                            </div>
                            <div className="text-xs text-[#60A5FA]">{enq.contact}</div>
                            <p className="text-xs text-slate-300">{enq.message}</p>
                          </div>
                          <select
                            aria-label="Enquiry Status"
                            value={enq.status}
                            onChange={(e) =>
                              void handleUpdateEnquiryStatus(
                                enq,
                                e.target.value as Enquiry['status']
                              )
                            }
                            className="rounded-lg border border-white/15 bg-[#06080D] px-3 py-1.5 text-xs text-white shrink-0"
                          >
                            <option value="new">New</option>
                            <option value="replied">Replied</option>
                            <option value="resolved">Resolved</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'settings' && (
                <form onSubmit={handleSaveSettings} className="max-w-2xl space-y-5">
                  <div className="rounded-xl border border-white/10 bg-[#0D131F] p-4 text-xs text-slate-300 space-y-1">
                    <div className="font-semibold text-white">Safaricom Daraja M-Pesa Status</div>
                    <p>
                      {mpesaStatus?.configured
                        ? `Active (${mpesaStatus.env} environment). STK Push is ready.`
                        : 'Not active yet. Add MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_SHORTCODE, MPESA_PASSKEY, and MPESA_CALLBACK_URL in server Secrets to enable live STK Push.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Store Phone Number</span>
                      <input
                        type="text"
                        value={settingsDraft.phone}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, phone: e.target.value })
                        }
                        placeholder="e.g. +254 7XX XXX XXX"
                        className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">
                        WhatsApp Number (international digits)
                      </span>
                      <input
                        type="text"
                        value={settingsDraft.whatsappNumber}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, whatsappNumber: e.target.value })
                        }
                        placeholder="e.g. 2547XXXXXXXX"
                        className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Business Email</span>
                      <input
                        type="email"
                        value={settingsDraft.email}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, email: e.target.value })
                        }
                        placeholder="e.g. sales@cafhubcentre.co.ke"
                        className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Opening Hours</span>
                      <input
                        type="text"
                        value={settingsDraft.openingHours}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, openingHours: e.target.value })
                        }
                        className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Verified Map Latitude</span>
                      <input
                        type="number"
                        step="any"
                        value={settingsDraft.mapLat ?? ''}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            mapLat: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        placeholder="Optional exact Mithoo latitude"
                        className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white font-mono-tabular"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-slate-400">Verified Map Longitude</span>
                      <input
                        type="number"
                        step="any"
                        value={settingsDraft.mapLng ?? ''}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            mapLng: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        placeholder="Optional exact Mithoo longitude"
                        className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white font-mono-tabular"
                      />
                    </label>

                    <label className="block space-y-1 sm:col-span-2">
                      <span className="text-xs text-slate-400">Instagram URL</span>
                      <input
                        type="url"
                        value={settingsDraft.instagramUrl}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, instagramUrl: e.target.value })
                        }
                        placeholder="https://instagram.com/..."
                        className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                      />
                    </label>

                    <label className="block space-y-1 sm:col-span-2">
                      <span className="text-xs text-slate-400">TikTok URL</span>
                      <input
                        type="url"
                        value={settingsDraft.tiktokUrl}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, tiktokUrl: e.target.value })
                        }
                        placeholder="https://tiktok.com/@..."
                        className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3 py-2 text-sm text-white"
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] text-white text-sm font-semibold cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Store Settings</span>
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
