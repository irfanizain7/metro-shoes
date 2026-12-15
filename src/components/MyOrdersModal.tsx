import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { OrderSummary } from '../types/store';
import { apiRequest } from '../utils/auth';
import { formatPrice } from '../utils/pricing';

interface MyOrdersModalProps {
  isOpen: boolean;
  highlight: string | null;
  onClose: () => void;
  onChanged: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  awaiting_confirmation: 'Awaiting confirmation',
  confirmed: 'Confirmed',
  picking_packing: 'Picking / Packing',
  dispatched: 'Dispatched',
  out_for_delivery: 'Out for delivery',
  not_delivered: 'Not delivered',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  return_to_sender: 'Return to sender',
  return_requested: 'Return requested',
  return_received: 'Return received',
  refunded: 'Refunded',
};

export function MyOrdersModal({ isOpen, highlight, onClose, onChanged }: MyOrdersModalProps) {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    apiRequest('/api/orders/')
      .then((r) => {
        if (r.ok) setOrders(r.data);
        else setError('We could not load your orders.');
      })
      .catch(() => setError('We could not reach the server.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setConfirming(null);
    load();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const requestReturn = async (number: string) => {
    const r = await apiRequest(`/api/orders/${number}/return/`, 'POST', {});
    if (r.ok) {
      load();
    } else {
      setError(r.data?.error ?? 'We could not request this return.');
    }
  };

  const cancel = async (number: string) => {
    const r = await apiRequest(`/api/orders/${number}/cancel/`, 'POST', {});
    if (r.ok) {
      setConfirming(null);
      load();
      onChanged();
    } else {
      setError(r.data?.error ?? 'We could not cancel this order.');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="My orders">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-[#FAF9F7] rounded-lg border border-[#E5E2DC] shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between">
          <h2 className="font-display text-2xl font-semibold text-[#171614]">My orders</h2>
          <button type="button" onClick={onClose} aria-label="Close my orders" className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-[#E5E2DC] cursor-pointer">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {error && <p role="alert" className="text-sm text-[#881337]">{error}</p>}
        {loading ? (
          <p className="text-sm">Loading…</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-[#5C5852]">You have not placed any orders yet.</p>
        ) : (
          orders.map((o) => (
            <article key={o.number} className={`border rounded-md bg-white p-4 space-y-3 ${highlight === o.number ? 'border-[#7D2036]' : 'border-[#E5E2DC]'}`}>
              <header className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-semibold">{o.number}</p>
                  <p className="text-xs text-[#5C5852]">{new Date(o.placedAt).toLocaleString()}</p>
                </div>
                <span className="self-start text-xs font-semibold px-2.5 py-1 rounded-full bg-[#F3F1ED]">{STATUS_LABELS[o.status] ?? o.status}</span>
              </header>
              <ul className="text-sm space-y-1">
                {o.items.map((i) => (
                  <li key={i.sku} className="flex justify-between gap-3">
                    <span>{i.quantity} × {i.name} <span className="text-xs text-[#5C5852]">({i.colour}, size {i.size})</span></span>
                    <span className="tabular-nums">{formatPrice(i.lineTotal, o.region)}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm font-semibold flex justify-between border-t border-[#E5E2DC] pt-2">
                <span>Total ({o.currency}){o.promoCode ? ` · code ${o.promoCode}` : ''}</span>
                <span className="tabular-nums">{formatPrice(o.total, o.region)}</span>
              </p>
              <p className="text-xs text-[#5C5852]">
                Payment: {o.paymentMethod === 'card' ? `card ending ${o.cardLast4}` : o.paymentMethod === 'cod' ? 'cash on delivery' : 'bank transfer'}
                {o.trackingNumber ? ` · ${o.courier} ${o.trackingNumber}` : ''}
              </p>
              <ol className="text-xs text-[#5C5852] space-y-0.5">
                {o.timeline.map((t, idx) => (
                  <li key={idx}>{new Date(t.at).toLocaleString()} · {STATUS_LABELS[t.status] ?? t.status}{t.note ? ` (${t.note})` : ''}</li>
                ))}
              </ol>
              {o.canReturn && (
                <div className="text-sm space-y-1">
                  <button type="button" onClick={() => requestReturn(o.number)} className="underline cursor-pointer">Request a return</button>
                  <p className="text-xs text-[#5C5852]">Returns are accepted for 14 days after delivery. Jewellery cannot be returned and sale items are refunded as store credit.</p>
                </div>
              )}
              {o.canCancel && (
                confirming === o.number ? (
                  <div className="flex items-center gap-3 text-sm" role="alertdialog" aria-label="Confirm cancellation">
                    <span>Cancel this order?</span>
                    <button type="button" onClick={() => cancel(o.number)} className="px-3 py-1.5 bg-[#881337] text-white rounded-md cursor-pointer">Yes, cancel it</button>
                    <button type="button" onClick={() => setConfirming(null)} className="underline cursor-pointer">Keep order</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirming(o.number)} className="text-sm underline text-[#881337] cursor-pointer">Cancel order</button>
                )
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
