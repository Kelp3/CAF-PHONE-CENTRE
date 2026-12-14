import React, { useState } from 'react';
import { Eye, MessageCircle, ShoppingBag, Smartphone, Zap } from 'lucide-react';
import { Product } from '../types';
import { formatKes } from '../data/iphoneCatalog';

interface ProductCardProps {
  product: Product;
  onViewDetails: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onWhatsAppOrder: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onViewDetails,
  onAddToCart,
  onBuyNow,
  onWhatsAppOrder,
}) => {
  const [imgError, setImgError] = useState(false);

  const isDisabled = product.isComingSoon || product.isSoldOut || product.stockQuantity <= 0;

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0C1018] overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:border-white/20">
      {/* Product Photograph */}
      <button
        type="button"
        onClick={() => onViewDetails(product)}
        className="relative aspect-[4/3] w-full bg-[#080B12] overflow-hidden text-left cursor-pointer"
      >
        {!imgError && product.images?.[0] ? (
          <img
            src={product.images[0]}
            alt={`${product.modelName} in ${product.selectedColor}`}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0E1420] to-[#07090E] p-6 text-center">
            <Smartphone className="w-10 h-10 text-slate-500 mb-2" />
            <span className="text-sm font-medium text-slate-300">{product.modelName}</span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0C1018] via-[#0C1018]/40 to-transparent" />
        <div className="absolute top-3 left-3 text-[11px] font-medium text-slate-200 bg-black/75 border border-white/10 rounded-md px-2.5 py-1">
          {product.isComingSoon
            ? 'Coming Soon'
            : product.isSoldOut || product.stockQuantity <= 0
              ? 'Sold Out'
              : product.isHotDeal
                ? 'Hot Deal'
                : product.series}
        </div>
      </button>

      {/* Card Content */}
      <div className="p-5 flex flex-col flex-1 justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h3
              onClick={() => onViewDetails(product)}
              className="text-base font-semibold text-white hover:text-[#60A5FA] transition-colors cursor-pointer"
            >
              {product.modelName}
            </h3>
            <span className="text-xs font-mono-tabular text-slate-400 shrink-0">
              {product.releaseYear}
            </span>
          </div>

          {/* Zero-pill metadata separated by middle dots */}
          <p className="text-xs text-slate-400 leading-relaxed">
            <span>{product.selectedStorage}</span>
            <span aria-hidden="true"> · </span>
            <span>{product.selectedColor}</span>
            <span aria-hidden="true"> · </span>
            <span>{product.condition}</span>
            {!product.isComingSoon && product.batteryHealth > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{product.batteryHealth}% Battery</span>
              </>
            )}
          </p>
        </div>

        <div className="space-y-3 pt-2 border-t border-white/8">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              {product.isComingSoon ? (
                <p className="text-sm font-medium text-slate-300">Price Pending Release</p>
              ) : (
                <div className="flex items-baseline gap-2">
                  <p className="text-lg font-semibold text-white font-mono-tabular">
                    {formatKes(product.priceKes)}
                  </p>
                  {product.originalPriceKes && product.originalPriceKes > product.priceKes && (
                    <span className="text-xs text-slate-500 line-through font-mono-tabular">
                      {formatKes(product.originalPriceKes)}
                    </span>
                  )}
                </div>
              )}
              {!product.isComingSoon && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {product.isPlaceholderPrice
                    ? 'Illustrative guide price · Editable in Admin'
                    : `${product.stockQuantity} in stock · Confirmed store price`}
                </p>
              )}
            </div>
          </div>

          {/* Primary Actions */}
          {product.isComingSoon ? (
            <button
              type="button"
              onClick={() => onViewDetails(product)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-sm font-medium text-white transition-colors cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>View Release Status</span>
            </button>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onAddToCart(product)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>{isDisabled ? 'Sold Out' : 'Add to Cart'}</span>
                </button>
                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onBuyNow(product)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-white text-[#06080D] hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Buy Now</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onViewDetails(product)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 hover:bg-white/5 text-slate-300 hover:text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>View Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => onWhatsAppOrder(product)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 hover:bg-white/5 text-slate-300 hover:text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
