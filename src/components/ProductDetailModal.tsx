import React, { useState } from 'react';
import {
  BatteryCharging,
  Box,
  Camera,
  Check,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  X,
  Zap,
} from 'lucide-react';
import { Product } from '../types';
import { COLOR_HEX_MAP, formatKes } from '../data/iphoneCatalog';
import { ThreeIphoneViewer } from './ThreeIphoneViewer';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, storage: string, color: string) => void;
  onBuyNow: (product: Product, storage: string, color: string) => void;
  onWhatsAppOrder: (product: Product, storage: string, color: string) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onAddToCart,
  onBuyNow,
  onWhatsAppOrder,
}) => {
  const [selectedStorage, setSelectedStorage] = useState(product?.selectedStorage || '');
  const [selectedColor, setSelectedColor] = useState(product?.selectedColor || '');
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'gallery' | '3d'>('gallery');

  if (!product) return null;

  const activeStorage =
    selectedStorage && product.storageOptions.includes(selectedStorage)
      ? selectedStorage
      : product.selectedStorage;
  const activeColor =
    selectedColor && product.colors.includes(selectedColor)
      ? selectedColor
      : product.selectedColor;
  const finishHex = COLOR_HEX_MAP[activeColor] || product.specs.finishHex;
  const isDisabled = product.isComingSoon || product.isSoldOut || product.stockQuantity <= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={product.modelName}
    >
      <div className="relative w-full max-w-5xl rounded-2xl border border-white/12 bg-[#090D16] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-lg sm:text-xl font-semibold text-white truncate">
              {product.modelName}
            </h2>
            <span className="text-xs text-slate-400 whitespace-nowrap">
              {product.series} · {product.releaseYear}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Gallery & 3D 360° Toggle */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2 p-1 rounded-lg bg-[#0E1420] border border-white/10 w-fit">
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === 'gallery'
                    ? 'bg-[#2F7DFF] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Photos
              </button>
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === '3d'
                    ? 'bg-[#2F7DFF] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>360° Interactive 3D</span>
              </button>
            </div>

            {viewMode === '3d' ? (
              <ThreeIphoneViewer
                modelName={product.modelName}
                finishHex={finishHex}
                cameraLayout={product.specs.cameraLayout}
                frameMaterial={product.specs.frameMaterial}
                notchStyle={product.specs.notchStyle}
                compact
                fallbackImage={product.images[0]}
              />
            ) : (
              <div className="space-y-3">
                <div className="aspect-[4/3] w-full rounded-xl overflow-hidden border border-white/10 bg-[#06080D]">
                  <img
                    src={product.images[activeMediaIndex] || product.images[0]}
                    alt={`${product.modelName} view ${activeMediaIndex + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                {product.images.length > 1 && (
                  <div className="grid grid-cols-4 gap-2">
                    {product.images.map((imgUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveMediaIndex(idx)}
                        className={`aspect-[4/3] rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                          activeMediaIndex === idx
                            ? 'border-[#2F7DFF]'
                            : 'border-white/10 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt={`${product.modelName} thumbnail ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module & Technical Specs */}
          <div className="lg:col-span-6 space-y-6">
            <div>
              <div className="flex items-baseline justify-between gap-4">
                {product.isComingSoon ? (
                  <p className="text-2xl font-semibold text-white">Coming Soon — Spring 2027</p>
                ) : (
                  <div>
                    <p className="text-3xl font-semibold text-white font-mono-tabular">
                      {formatKes(product.priceKes)}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {product.isPlaceholderPrice
                        ? 'Illustrative reference price — store admin sets final KES price'
                        : `${product.stockQuantity} units available at Mithoo Business Center`}
                    </p>
                  </div>
                )}
              </div>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">{product.description}</p>
            </div>

            {/* Storage Options */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-slate-400">Storage Capacity</span>
              <div className="flex flex-wrap gap-2">
                {product.storageOptions.map((storage) => (
                  <button
                    key={storage}
                    type="button"
                    onClick={() => setSelectedStorage(storage)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      activeStorage === storage
                        ? 'border-[#2F7DFF] bg-[#2F7DFF]/15 text-white'
                        : 'border-white/12 bg-white/5 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {storage}
                  </button>
                ))}
              </div>
            </div>

            {/* Color Finishes */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-slate-400">
                Finish: <strong className="text-white font-medium">{activeColor}</strong>
              </span>
              <div className="flex flex-wrap gap-2.5">
                {product.colors.map((color) => {
                  const hex = COLOR_HEX_MAP[color] || '#64748B';
                  const isActive = activeColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSelectedColor(color)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#2F7DFF] bg-[#2F7DFF]/15 text-white'
                          : 'border-white/12 bg-white/5 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                        style={{ backgroundColor: hex }}
                      />
                      <span>{color}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Condition / Battery / Warranty */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-white/10 bg-[#0D131F] p-3">
                <div className="text-[11px] text-slate-400">Condition</div>
                <div className="text-sm font-medium text-white mt-0.5 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#2F7DFF]" />
                  <span>{product.condition}</span>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0D131F] p-3">
                <div className="text-[11px] text-slate-400">Battery Health</div>
                <div className="text-sm font-medium text-white mt-0.5 flex items-center gap-1.5 font-mono-tabular">
                  <BatteryCharging className="w-3.5 h-3.5 text-[#2F7DFF]" />
                  <span>{product.isComingSoon ? 'TBA' : `${product.batteryHealth}%`}</span>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0D131F] p-3">
                <div className="text-[11px] text-slate-400">Warranty</div>
                <div className="text-xs font-medium text-white mt-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2F7DFF] shrink-0" />
                  <span className="truncate">{product.warranty}</span>
                </div>
              </div>
            </div>

            {/* Purchase CTAs */}
            {!product.isComingSoon && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onAddToCart(product, activeStorage, activeColor)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] disabled:opacity-40 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Add to Cart</span>
                </button>
                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onBuyNow(product, activeStorage, activeColor)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-white hover:bg-slate-200 disabled:opacity-40 text-[#06080D] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>Buy Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => onWhatsAppOrder(product, activeStorage, activeColor)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/15 hover:bg-white/5 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>
              </div>
            )}

            {/* Full Technical & Camera Specifications */}
            <div className="border-t border-white/10 pt-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Camera className="w-4 h-4 text-[#2F7DFF]" />
                <span>Verified Technical & Camera Specifications</span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                <div>
                  <dt className="text-slate-500">Display</dt>
                  <dd className="text-slate-200 mt-0.5">{product.specs.display}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Processor</dt>
                  <dd className="text-slate-200 mt-0.5">{product.specs.chip}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Main Camera</dt>
                  <dd className="text-slate-200 mt-0.5">{product.specs.mainCamera}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Ultra Wide</dt>
                  <dd className="text-slate-200 mt-0.5">{product.specs.ultraWideCamera}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Telephoto & Zoom</dt>
                  <dd className="text-slate-200 mt-0.5">
                    {product.specs.telephotoCamera} · {product.specs.opticalZoom}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Front Camera</dt>
                  <dd className="text-slate-200 mt-0.5">{product.specs.frontCamera}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Video Recording</dt>
                  <dd className="text-slate-200 mt-0.5">{product.specs.videoRecording}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Charging & Durability</dt>
                  <dd className="text-slate-200 mt-0.5">
                    {product.specs.chargingPort} · {product.specs.waterResistance}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
