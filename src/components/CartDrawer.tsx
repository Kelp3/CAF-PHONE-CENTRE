import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { CartItem } from '../types';
import { formatKes } from '../data/iphoneCatalog';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (productId: string, storage: string, color: string, delta: number) => void;
  onRemoveItem: (productId: string, storage: string, color: string) => void;
  onProceedToCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onProceedToCheckout,
}) => {
  if (!isOpen) return null;

  const subtotal = items.reduce((sum, item) => sum + item.priceKes * item.quantity, 0);
  const hasPlaceholder = items.some((item) => item.isPlaceholderPrice);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70" role="dialog" aria-modal="true">
      <div className="w-full max-w-md bg-[#090D16] border-l border-white/12 h-full flex flex-col justify-between shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#2F7DFF]" />
            <h2 className="text-lg font-semibold text-white">Your Shopping Bag</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-3">
              <ShoppingBag className="w-10 h-10 text-slate-600" />
              <p className="text-base font-medium text-white">Your bag is empty</p>
              <p className="text-sm text-slate-400 max-w-xs">
                Explore iPhones from iPhone X to iPhone 18 Pro Max and add your favorite model.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.productId}-${item.storage}-${item.color}`}
                className="flex gap-4 rounded-xl border border-white/10 bg-[#0D131F] p-3.5"
              >
                <img
                  src={item.image}
                  alt={item.modelName}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-lg object-cover bg-black shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white truncate">{item.modelName}</h3>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.productId, item.storage, item.color)}
                      aria-label={`Remove ${item.modelName}`}
                      className="text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-400">
                    {item.storage} · {item.color} · {item.condition}
                  </p>
                  <div className="flex items-center justify-between pt-2">
                    <div className="inline-flex items-center rounded-lg border border-white/12 bg-[#06080D]">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.productId, item.storage, item.color, -1)}
                        aria-label="Decrease quantity"
                        className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-mono-tabular text-white">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.productId, item.storage, item.color, 1)}
                        aria-label="Increase quantity"
                        className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-semibold text-white font-mono-tabular">
                      {formatKes(item.priceKes * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="p-6 border-t border-white/10 bg-[#080B12] space-y-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-400">Subtotal</span>
                <span className="text-xl font-semibold text-white font-mono-tabular">
                  {formatKes(subtotal)}
                </span>
              </div>
              {hasPlaceholder && (
                <p className="text-[11px] text-amber-300/90">
                  Includes illustrative guide pricing — final KES total confirmed by CAF HUB
                  CENTRE before payment.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full py-3 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Proceed to Checkout (M-Pesa / WhatsApp)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
