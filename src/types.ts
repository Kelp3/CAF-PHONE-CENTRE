export type ProductSeries =
  | 'X Series'
  | '11 Series'
  | '12 Series'
  | '13 Series'
  | '14 Series'
  | '15 Series'
  | '16 Series'
  | '17 Series'
  | '18 Series'
  | 'SE Series'
  | 'Coming Soon';

export type ProductVariant =
  | 'Standard'
  | 'Mini'
  | 'Plus'
  | 'Pro'
  | 'Pro Max'
  | 'SE'
  | 'Air'
  | 'Other';

export type ProductCondition =
  | 'Brand New'
  | 'Ex-UK'
  | 'Clean Condition'
  | 'Refurbished'
  | 'Pre-Order';

export type CameraLayout = 'triple-pro' | 'dual-vertical' | 'dual-diagonal' | 'single';
export type FrameMaterial = 'titanium' | 'steel' | 'aluminum';
export type NotchStyle = 'dynamic-island' | 'notch';

export interface ProductSpecs {
  display: string;
  chip: string;
  mainCamera: string;
  ultraWideCamera: string;
  telephotoCamera: string;
  frontCamera: string;
  opticalZoom: string;
  videoRecording: string;
  nightMode: string;
  portraitMode: string;
  chargingPort: string;
  waterResistance: string;
  cameraLayout: CameraLayout;
  frameMaterial: FrameMaterial;
  notchStyle: NotchStyle;
  finishHex: string;
}

export interface Product {
  id: string;
  modelName: string;
  series: ProductSeries;
  variant: ProductVariant;
  releaseYear: number;
  isComingSoon: boolean;
  priceKes: number;
  originalPriceKes?: number;
  isPlaceholderPrice: boolean;
  discountPercent?: number;
  storageOptions: string[];
  selectedStorage: string;
  colors: string[];
  selectedColor: string;
  condition: ProductCondition;
  batteryHealth: number;
  stockQuantity: number;
  isSoldOut: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  isHotDeal: boolean;
  warranty: string;
  description: string;
  images: string[];
  specs: ProductSpecs;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  modelName: string;
  storage: string;
  color: string;
  condition: ProductCondition;
  priceKes: number;
  isPlaceholderPrice: boolean;
  quantity: number;
  image: string;
}

export interface OrderItem {
  productId: string;
  modelName: string;
  storage: string;
  color: string;
  condition: string;
  priceKes: number;
  quantity: number;
}

export interface Order {
  id?: string;
  orderCode: string;
  userId?: string;
  customerName: string;
  customerPhone: string;
  deliveryMethod: 'Nairobi Delivery' | 'Mithoo Business Center Pickup';
  deliveryAddress: string;
  paymentMethod: 'mpesa' | 'whatsapp';
  paymentStatus: 'pending' | 'stk_sent' | 'paid' | 'failed' | 'whatsapp_initiated';
  orderStatus: 'pending' | 'confirmed' | 'dispatched' | 'completed' | 'cancelled';
  totalKes: number;
  items: OrderItem[];
  mpesaCheckoutRequestId?: string;
  mpesaReceiptNumber?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Enquiry {
  id?: string;
  name: string;
  contact: string;
  subject: string;
  message: string;
  status: 'new' | 'replied' | 'resolved';
  createdAt?: unknown;
}

export interface StoreSettings {
  businessName: string;
  locationText: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  openingHours: string;
  instagramUrl: string;
  tiktokUrl: string;
  xUrl: string;
  mapLat?: number;
  mapLng?: number;
  mpesaNotice: string;
  updatedAt?: unknown;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}
