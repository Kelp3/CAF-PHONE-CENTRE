import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  Smartphone,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CartItem, OperationType, StoreSettings } from '../types';
import { formatKes } from '../data/iphoneCatalog';
import { auth, clampString, db, handleFirestoreError } from '../firebase';

interface CheckoutModalProps {
  isOpen: boolean;
  items: CartItem[];
  storeSettings: StoreSettings;
  onClose: () => void;
  onOrderComplete: () => void;
}

export function buildWhatsAppOrderText(
  orderCode: string,
  items: CartItem[],
  customerName: string,
  customerPhone: string,
  deliveryMethod: string,
  deliveryAddress: string
): string {
  const total = items.reduce((sum, i) => sum + i.priceKes * i.quantity, 0);
  const lines = [
    `Hello CAF HUB CENTRE (Mithoo Business Center, Nairobi),`,
    `I would like to place order *${orderCode}*:`,
    '',
    ...items.map(
      (i) =>
        `• ${i.quantity}x ${i.modelName} (${i.storage}, ${i.color}, ${i.condition}) — ${formatKes(
          i.priceKes * i.quantity
        )}`
    ),
    '',
    `*Estimated Total:* ${formatKes(total)}`,
    `*Customer:* ${customerName || 'Customer'}`,
    `*Phone:* ${customerPhone || 'Not provided'}`,
    `*Fulfillment:* ${deliveryMethod}${deliveryAddress ? ` (${deliveryAddress})` : ''}`,
  ];
  return lines.join('\n');
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  items,
  storeSettings,
  onClose,
  onOrderComplete,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<
    'Mithoo Business Center Pickup' | 'Nairobi Delivery'
  >('Mithoo Business Center Pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'whatsapp'>('mpesa');
  const [mpesaConfigured, setMpesaConfigured] = useState<boolean | null>(null);
  const [mpesaEnv, setMpesaEnv] = useState<'sandbox' | 'production'>('sandbox');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completedOrderCode, setCompletedOrderCode] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setCompletedOrderCode(null);
    fetch('/api/mpesa/config-status')
      .then((res) => res.json())
      .then((data) => {
        setMpesaConfigured(Boolean(data.configured));
        setMpesaEnv(data.env === 'production' ? 'production' : 'sandbox');
      })
      .catch(() => setMpesaConfigured(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const subtotal = items.reduce((sum, i) => sum + i.priceKes * i.quantity, 0);

  const persistOrder = async (
    orderCode: string,
    method: 'mpesa' | 'whatsapp',
    paymentStatus: 'pending' | 'stk_sent' | 'whatsapp_initiated',
    checkoutRequestId?: string
  ) => {
    const orderId = orderCode;
    const uid = auth.currentUser?.uid;
    const payload: Record<string, unknown> = {
      orderCode,
      customerName: clampString(customerName, 120),
      customerPhone: clampString(customerPhone, 24),
      deliveryMethod,
      deliveryAddress: clampString(deliveryAddress || 'Mithoo Business Center, Nairobi', 300),
      paymentMethod: method,
      paymentStatus,
      orderStatus: 'pending',
      totalKes: Math.max(1, Math.round(subtotal)),
      items: items.slice(0, 20).map((i) => ({
        productId: i.productId,
        modelName: clampString(i.modelName, 120),
        storage: clampString(i.storage, 32),
        color: clampString(i.color, 64),
        condition: clampString(i.condition, 40),
        priceKes: Math.round(i.priceKes),
        quantity: i.quantity,
      })),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (uid) {
      payload.userId = uid;
    }
    if (checkoutRequestId) {
      payload.mpesaCheckoutRequestId = clampString(checkoutRequestId, 128);
    }

    try {
      await setDoc(doc(db, 'orders', orderId), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (customerName.trim().length < 2) {
      setErrorMessage('Please enter your full name (at least 2 characters).');
      return;
    }
    if (customerPhone.trim().length < 7) {
      setErrorMessage('Please enter a valid Kenyan phone number (e.g. 07XX XXX XXX).');
      return;
    }
    if (items.length === 0) {
      setErrorMessage('Your bag is empty.');
      return;
    }

    const orderCode = `CAF-${Date.now().toString(36).toUpperCase()}`;
    setSubmitting(true);

    try {
      if (paymentMethod === 'whatsapp') {
        await persistOrder(orderCode, 'whatsapp', 'whatsapp_initiated');
        setCompletedOrderCode(orderCode);
        setStatusMessage(
          'Your order has been logged. Send the pre-filled WhatsApp summary to confirm stock and payment.'
        );
        const cleanWa = storeSettings.whatsappNumber.replace(/[^0-9]/g, '');
        if (cleanWa.length >= 9) {
          const text = encodeURIComponent(
            buildWhatsAppOrderText(
              orderCode,
              items,
              customerName,
              customerPhone,
              deliveryMethod,
              deliveryAddress
            )
          );
          window.open(`https://wa.me/${cleanWa}?text=${text}`, '_blank', 'noopener,noreferrer');
        }
        onOrderComplete();
      } else {
        // M-Pesa STK Push
        if (!mpesaConfigured) {
          setErrorMessage(
            'Live Safaricom M-Pesa STK Push is disabled until Daraja API credentials are configured on the server. Please use WhatsApp Order below or configure credentials in Admin.'
          );
          setSubmitting(false);
          return;
        }

        const res = await fetch('/api/mpesa/stkpush', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: customerPhone,
            amount: Math.round(subtotal),
            orderCode,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMessage(data.error || 'Could not initiate M-Pesa STK Push.');
          setSubmitting(false);
          return;
        }

        await persistOrder(orderCode, 'mpesa', 'stk_sent', data.CheckoutRequestID);
        setCompletedOrderCode(orderCode);
        setStatusMessage(
          `M-Pesa STK Push sent to ${customerPhone}. Enter your M-Pesa PIN on your phone to complete payment.`
        );
        onOrderComplete();
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Checkout failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappPreviewText = buildWhatsAppOrderText(
    completedOrderCode || 'CAF-ORDER',
    items,
    customerName,
    customerPhone,
    deliveryMethod,
    deliveryAddress
  );

  const handleCopyMessage = () => {
    void navigator.clipboard.writeText(whatsappPreviewText);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Checkout"
    >
      <div className="w-full max-w-xl rounded-2xl border border-white/12 bg-[#090D16] shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 className="text-lg font-semibold text-white">Checkout · CAF HUB CENTRE</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleCheckoutSubmit} className="p-6 space-y-5">
          {/* Order Summary */}
          <div className="rounded-xl border border-white/10 bg-[#0D131F] p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">Order Total ({items.length} item types)</div>
              <div className="text-xl font-semibold text-white font-mono-tabular mt-0.5">
                {formatKes(subtotal)}
              </div>
            </div>
            <div className="text-right text-xs text-slate-400">
              <div>Mithoo Business Center</div>
              <div>Nairobi, Kenya</div>
            </div>
          </div>

          {!completedOrderCode ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Full Name</span>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Brian Kamau"
                    className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#2F7DFF]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">
                    M-Pesa / WhatsApp Phone
                  </span>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="07XX XXX XXX or 2547..."
                    className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#2F7DFF]"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-300">Fulfillment Method</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    ['Mithoo Business Center Pickup', 'Nairobi Delivery'] as const
                  ).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setDeliveryMethod(method)}
                      className={`px-3.5 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                        deliveryMethod === method
                          ? 'border-[#2F7DFF] bg-[#2F7DFF]/15 text-white'
                          : 'border-white/12 bg-white/5 text-slate-300'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              {deliveryMethod === 'Nairobi Delivery' && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">
                    Nairobi Delivery Estate / Street
                  </span>
                  <input
                    type="text"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="e.g. Kilimani, Yaya Centre area"
                    className="w-full rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#2F7DFF]"
                  />
                </label>
              )}

              {/* Payment Method */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-300">Payment Method</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('mpesa')}
                    className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'mpesa'
                        ? 'border-[#2F7DFF] bg-[#2F7DFF]/15 text-white'
                        : 'border-white/12 bg-white/5 text-slate-300'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-[#2F7DFF] shrink-0" />
                    <div>
                      <div className="text-xs font-semibold">M-Pesa STK Push</div>
                      <div className="text-[11px] text-slate-400">
                        {mpesaConfigured === null
                          ? 'Checking Daraja...'
                          : mpesaConfigured
                            ? `Daraja ${mpesaEnv} active`
                            : 'Awaiting server credentials'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('whatsapp')}
                    className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'whatsapp'
                        ? 'border-[#2F7DFF] bg-[#2F7DFF]/15 text-white'
                        : 'border-white/12 bg-white/5 text-slate-300'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4 text-[#2F7DFF] shrink-0" />
                    <div>
                      <div className="text-xs font-semibold">WhatsApp Order</div>
                      <div className="text-[11px] text-slate-400">
                        Instant order summary
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {paymentMethod === 'mpesa' && mpesaConfigured === false && (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5 text-xs text-amber-200 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                  <div>
                    <strong>Safaricom Daraja API not active yet:</strong> Live M-Pesa STK Push is
                    safely disabled until `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`,
                    `MPESA_SHORTCODE`, and `MPESA_PASSKEY` are added to server Secrets. Switch to{' '}
                    <strong>WhatsApp Order</strong> to submit your order now.
                  </div>
                </div>
              )}

              {errorMessage && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {paymentMethod === 'mpesa'
                    ? 'Send M-Pesa STK Push'
                    : 'Place Order via WhatsApp'}
                </span>
              </button>
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <div className="font-semibold text-white">
                    Order {completedOrderCode} Recorded
                  </div>
                  <p className="text-slate-300 text-xs">{statusMessage}</p>
                </div>
              </div>

              {!storeSettings.whatsappNumber && paymentMethod === 'whatsapp' && (
                <div className="rounded-xl border border-white/10 bg-[#0D131F] p-4 space-y-2">
                  <div className="text-xs text-slate-300">
                    Store WhatsApp number has not been entered in Admin Settings yet. Copy your
                    formatted order message below:
                  </div>
                  <pre className="text-[11px] text-slate-300 whitespace-pre-wrap font-mono-tabular bg-black/50 p-3 rounded-lg border border-white/10">
                    {whatsappPreviewText}
                  </pre>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedMsg ? 'Copied' : 'Copy Order Message'}</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-lg bg-white text-[#06080D] text-sm font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
