import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { StaffOrder, StockRow } from '../types/store';
import { type AuthUser, apiRequest } from '../utils/auth';
import { formatPrice } from '../utils/pricing';

interface StaffConsoleProps {
  isOpen: boolean;
  user: AuthUser;
  onClose: () => void;
  onStockChanged: () => void;
}

type Tab = 'dashboard' | 'orders' | 'stock';

const LABELS: Record<string, string> = {
  awaiting_confirmation: 'Awaiting confirmation', confirmed: 'Confirmed', picking_packing: 'Picking / Packing',
  dispatched: 'Dispatched', out_for_delivery: 'Out for delivery', not_delivered: 'Not delivered',
  delivered: 'Delivered', cancelled: 'Cancelled', return_to_sender: 'Return to sender',
  return_requested: 'Return requested', return_received: 'Return received', refunded: 'Refunded',
};

const inputClass = 'border border-[#E5E2DC] rounded-md px-2.5 py-2 text-sm bg-white text-[#171614]';
const btn = 'px-3 py-2 text-sm rounded-md cursor-pointer disabled:opacity-50';

function countdown(seconds: number): string {
  if (seconds <= 0) return 'Overdue';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${String(m).padStart(2, '0')}m left`;
}

export function StaffConsole({ isOpen, user, onClose, onStockChanged }: StaffConsoleProps) {
  const [tab, setTab] = useState<Tab>('orders');
  const [dash, setDash] = useState<any>(null);
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [filter, setFilter] = useState('awaiting_confirmation');
  const [selected, setSelected] = useState<string | null>(null);
  const [stock, setStock] = useState<StockRow[]>([]);
  const [threshold, setThreshold] = useState(5);
  const [history, setHistory] = useState<{ sku: string; rows: any[] } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [newOrderBanner, setNewOrderBanner] = useState('');
  const [known, setKnown] = useState<Set<string> | null>(null);

  // form state for the selected order
  const [contact, setContact] = useState({ method: 'phone', outcome: 'confirmed', notes: '' });
  const [courier, setCourier] = useState('');
  const [tracking, setTracking] = useState('');
  const [reason, setReason] = useState('');
  const [adjust, setAdjust] = useState<Record<number, { delta: string; reason: string }>>({});

  const loadOrders = useCallback(async () => {
    const q = filter ? `?status=${filter}` : '';
    const r = await apiRequest(`/api/staff/orders/${q}`);
    if (r.ok) setOrders(r.data);
  }, [filter]);

  const loadDash = useCallback(async () => {
    const r = await apiRequest('/api/staff/dashboard/');
    if (r.ok) setDash(r.data);
  }, []);

  const loadStock = useCallback(async () => {
    const r = await apiRequest('/api/staff/stock/');
    if (r.ok) {
      setStock(r.data.rows);
      setThreshold(r.data.threshold);
    }
  }, []);

  // New-order notification: poll the queue every 15 seconds (A10)
  useEffect(() => {
    if (!isOpen) return;
    const poll = async () => {
      const r = await apiRequest('/api/staff/orders/?status=awaiting_confirmation');
      if (!r.ok) return;
      const numbers = new Set<string>(r.data.map((o: StaffOrder) => o.number));
      setKnown((prev) => {
        if (prev) {
          const fresh = [...numbers].filter((n) => !prev.has(n));
          if (fresh.length) setNewOrderBanner(`New order received: ${fresh.join(', ')}`);
        }
        return numbers;
      });
      if (tab === 'orders') loadOrders();
      if (tab === 'dashboard') loadDash();
    };
    poll();
    const t = setInterval(poll, 15000);
    return () => clearInterval(t);
  }, [isOpen, tab, loadOrders, loadDash]);

  useEffect(() => {
    if (!isOpen) return;
    if (tab === 'orders') loadOrders();
    if (tab === 'dashboard') loadDash();
    if (tab === 'stock') loadStock();
  }, [isOpen, tab, filter, loadOrders, loadDash, loadStock]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const current = orders.find((o) => o.number === selected) ?? null;

  const act = async (path: string, body: unknown, done: string) => {
    setError('');
    setMessage('');
    const r = await apiRequest(path, 'POST', body);
    if (r.ok) {
      setMessage(done);
      await loadOrders();
      loadDash();
      onStockChanged();
      return r.data;
    }
    setError(r.data?.error ?? 'That did not work. Please try again.');
    return null;
  };

  const base = current ? `/api/staff/orders/${current.number}` : '';

  const adjustStock = async (row: StockRow) => {
    const a = adjust[row.variantId] ?? { delta: '', reason: '' };
    setError('');
    setMessage('');
    const r = await apiRequest(`/api/staff/stock/${row.variantId}/adjust/`, 'POST', { delta: a.delta, reason: a.reason });
    if (r.ok) {
      setMessage(`Stock updated for ${row.sku}.`);
      setAdjust((p) => ({ ...p, [row.variantId]: { delta: '', reason: '' } }));
      loadStock();
      onStockChanged();
    } else {
      setError(r.data?.error ?? 'Could not adjust stock.');
    }
  };

  const showHistory = async (row: StockRow) => {
    const r = await apiRequest(`/api/staff/stock/${row.variantId}/history/`);
    if (r.ok) setHistory({ sku: row.sku, rows: r.data });
  };

  const roleLabel = { handler: 'Order Handler', warehouse: 'Warehouse / Dispatch', admin: 'Administrator', customer: '' }[user.role];

  return (
    <div className="fixed inset-0 z-[70] bg-[#FAF9F7] overflow-y-auto" role="dialog" aria-modal="true" aria-label="Staff console">
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold">Metro Shoes staff console</h2>
            <p className="text-xs text-[#5C5852]">{user.fullName} · {roleLabel}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close staff console" className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-[#E5E2DC] cursor-pointer">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {newOrderBanner && (
          <div role="alert" className="flex justify-between rounded-md bg-[#FBF5E6] border border-[#D8C5A0] p-3 text-sm">
            <span>{newOrderBanner}</span>
            <button type="button" className="underline cursor-pointer" onClick={() => { setNewOrderBanner(''); setFilter('awaiting_confirmation'); setTab('orders'); }}>View queue</button>
          </div>
        )}

        <nav className="flex gap-2" aria-label="Staff sections">
          {(['dashboard', 'orders', 'stock'] as Tab[]).map((t) => (
            <button key={t} type="button" onClick={() => { setTab(t); setMessage(''); setError(''); }} aria-current={tab === t ? 'page' : undefined}
              className={`${btn} border ${tab === t ? 'bg-[#171614] text-white border-[#171614]' : 'border-[#E5E2DC] bg-white'}`}>
              {t === 'dashboard' ? 'Dashboard' : t === 'orders' ? 'Orders' : 'Stock'}
            </button>
          ))}
        </nav>

        {message && <p role="status" className="text-sm text-[#166534]">{message}</p>}
        {error && <p role="alert" className="text-sm text-[#881337]">{error}</p>}

        {tab === 'dashboard' && dash && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ['Awaiting confirmation', dash.awaitingConfirmation],
                ['Orders today', dash.ordersToday],
                ['Sales today (PKR)', formatPrice(dash.salesToday.PKR, 'PK')],
                ['Sales today (GBP)', formatPrice(dash.salesToday.GBP, 'UK')],
                ['Low stock variants', dash.lowStock],
              ].map(([k, v]) => (
                <div key={String(k)} className="bg-white border border-[#E5E2DC] rounded-md p-4">
                  <p className="text-xs text-[#5C5852]">{k}</p>
                  <p className="text-2xl font-semibold tabular-nums">{v}</p>
                </div>
              ))}
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-white border border-[#E5E2DC] rounded-md p-4">
                <h3 className="font-semibold text-sm mb-2">Orders by stage</h3>
                {Object.entries(LABELS).map(([k, label]) => {
                  const n = dash.byStatus[k] ?? 0;
                  const max = Math.max(1, ...Object.values<number>(dash.byStatus));
                  return (
                    <div key={k} className="flex items-center gap-2 text-xs py-0.5">
                      <span className="w-36 shrink-0">{label}</span>
                      <div className="flex-1 bg-[#F3F1ED] rounded h-3"><div className="bg-[#7D2036] h-3 rounded" style={{ width: `${(n / max) * 100}%` }} /></div>
                      <span className="w-6 text-right tabular-nums">{n}</span>
                    </div>
                  );
                })}
              </div>
              <div className="bg-white border border-[#E5E2DC] rounded-md p-4">
                <h3 className="font-semibold text-sm mb-2">Best sellers</h3>
                {dash.bestSellers.length === 0 ? <p className="text-sm text-[#5C5852]">No sales yet.</p> : (
                  <ol className="text-sm space-y-1">
                    {dash.bestSellers.map((b: any) => <li key={b.name} className="flex justify-between"><span>{b.name}</span><span className="tabular-nums">{b.quantity}</span></li>)}
                  </ol>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="grid md:grid-cols-[320px_1fr] gap-4">
            <div className="space-y-3">
              <label className="text-xs font-medium block" htmlFor="stage-filter">Show orders</label>
              <select id="stage-filter" className={`${inputClass} w-full`} value={filter} onChange={(e) => { setFilter(e.target.value); setSelected(null); }}>
                <option value="">All stages</option>
                {Object.entries(LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              {orders.length === 0 && <p className="text-sm text-[#5C5852]">No orders at this stage.</p>}
              {orders.map((o) => (
                <button key={o.number} type="button" onClick={() => { setSelected(o.number); setMessage(''); setError(''); }}
                  className={`w-full text-left bg-white border rounded-md p-3 text-sm cursor-pointer ${selected === o.number ? 'border-[#7D2036]' : 'border-[#E5E2DC]'}`}>
                  <span className="font-mono font-semibold">{o.number}</span>
                  <span className="block text-xs text-[#5C5852]">{o.customer.name} · {formatPrice(o.total, o.region)}</span>
                  <span className="block text-xs">{LABELS[o.status]}{o.status === 'awaiting_confirmation' ? ` · ${countdown(o.secondsToDeadline)}` : ''}</span>
                </button>
              ))}
            </div>

            <div>
              {!current ? <p className="text-sm text-[#5C5852]">Select an order to see its details.</p> : (
                <div className="bg-white border border-[#E5E2DC] rounded-md p-4 space-y-4 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <p className="font-mono font-semibold text-base">{current.number}</p>
                      <p className="text-xs text-[#5C5852]">Placed {new Date(current.placedAt).toLocaleString()}</p>
                    </div>
                    <span className="self-start text-xs font-semibold px-2.5 py-1 rounded-full bg-[#F3F1ED]">{LABELS[current.status]}</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <p className="font-semibold">Customer</p>
                      <p>{current.customer.name}<br />{current.customer.email}<br />{current.customer.mobile}</p>
                    </div>
                    <div>
                      <p className="font-semibold">Deliver to</p>
                      <p>{current.address.fullName} · {current.address.phone}<br />{current.address.line1}{current.address.line2 ? `, ${current.address.line2}` : ''}<br />
                        {current.address.country === 'PK' ? `${current.address.city}, ${current.address.province}` : current.address.postcode}</p>
                    </div>
                  </div>
                  <ul className="space-y-1">
                    {current.items.map((i) => (
                      <li key={i.sku} className="flex justify-between"><span>{i.quantity} × {i.name} ({i.colour}, {i.size}) <span className="font-mono text-xs">{i.sku}</span></span><span className="tabular-nums">{formatPrice(i.lineTotal, current.region)}</span></li>
                    ))}
                  </ul>
                  <p className="flex justify-between font-semibold border-t border-[#E5E2DC] pt-2"><span>Total ({current.currency}) · {current.paymentMethod === 'card' ? `card …${current.cardLast4}` : current.paymentMethod === 'cod' ? 'cash on delivery' : 'bank transfer'}</span><span className="tabular-nums">{formatPrice(current.total, current.region)}</span></p>

                  {current.status === 'awaiting_confirmation' && (
                    <div className="space-y-3 border-t border-[#E5E2DC] pt-3">
                      <p className="font-semibold">Confirm with the customer ({current.contactsLeft} contact attempts left) · {countdown(current.secondsToDeadline)}</p>
                      {current.contacts.map((c, idx) => (
                        <p key={idx} className="text-xs text-[#5C5852]">{new Date(c.at).toLocaleString()} · {c.method} · {c.outcome.replace('_', ' ')}{c.notes ? ` · ${c.notes}` : ''} · {c.by}</p>
                      ))}
                      {current.contactsLeft > 0 && (
                        <div className="flex flex-wrap gap-2 items-end">
                          <select aria-label="Contact method" className={inputClass} value={contact.method} onChange={(e) => setContact({ ...contact, method: e.target.value })}>
                            <option value="phone">Phone</option><option value="sms">SMS</option><option value="email">Email</option>
                          </select>
                          <select aria-label="Outcome" className={inputClass} value={contact.outcome} onChange={(e) => setContact({ ...contact, outcome: e.target.value })}>
                            <option value="confirmed">Customer confirmed</option><option value="amended">Customer amended</option>
                            <option value="cancelled">Customer cancelled</option><option value="no_response">No response</option>
                          </select>
                          <input aria-label="Notes" className={`${inputClass} flex-1 min-w-[140px]`} placeholder="Notes" value={contact.notes} onChange={(e) => setContact({ ...contact, notes: e.target.value })} />
                          <button type="button" className={`${btn} border border-[#171614]`} onClick={() => act(`${base}/contact/`, contact, 'Contact attempt recorded.')}>Record attempt</button>
                        </div>
                      )}
                      {current.canConfirm && <button type="button" className={`${btn} bg-[#171614] text-white`} onClick={() => act(`${base}/confirm/`, {}, 'Order confirmed. Stock has been moved from reserved to sold.')}>Confirm order</button>}
                    </div>
                  )}

                  {current.nextStatuses.length > 0 && (
                    <div className="space-y-2 border-t border-[#E5E2DC] pt-3">
                      <p className="font-semibold">Move to the next stage</p>
                      {current.nextStatuses.includes('dispatched') && (
                        <div className="flex gap-2">
                          <input aria-label="Courier" className={inputClass} placeholder="Courier" value={courier} onChange={(e) => setCourier(e.target.value)} />
                          <input aria-label="Tracking number" className={inputClass} placeholder="Tracking number" value={tracking} onChange={(e) => setTracking(e.target.value)} />
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {current.nextStatuses.map((s) => (
                          <button key={s} type="button" className={`${btn} border border-[#171614]`}
                            onClick={() => act(`${base}/status/`, { status: s, courier, trackingNumber: tracking }, `Order moved to ${LABELS[s]}. The customer was notified by email and SMS.`)}>
                            {LABELS[s]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {current.status === 'return_requested' && user.role !== 'handler' && (
                    <div className="space-y-2 border-t border-[#E5E2DC] pt-3">
                      <p className="font-semibold">Receive the return</p>
                      <p className="text-xs text-[#5C5852]">Only resellable items go back into stock. Refund: {current.refundMethod}.</p>
                      <div className="flex gap-2">
                        <button type="button" className={`${btn} border border-[#171614]`} onClick={() => act(`${base}/receive-return/`, { resellable: true }, 'Return received and restocked.')}>Received, resellable</button>
                        <button type="button" className={`${btn} border border-[#171614]`} onClick={() => act(`${base}/receive-return/`, { resellable: false }, 'Return received, not restocked.')}>Received, not resellable</button>
                      </div>
                    </div>
                  )}
                  {current.status === 'return_received' && current.nextStatuses.includes('refunded') && (
                    <p className="text-xs text-[#5C5852]">Refund to: {current.refundMethod}.</p>
                  )}

                  {current.canCancel && (
                    <div className="flex flex-wrap gap-2 items-end border-t border-[#E5E2DC] pt-3">
                      <input aria-label="Cancellation reason" className={`${inputClass} flex-1 min-w-[180px]`} placeholder="Reason for cancelling" value={reason} onChange={(e) => setReason(e.target.value)} />
                      <button type="button" className={`${btn} bg-[#881337] text-white`} onClick={async () => { if (await act(`${base}/cancel/`, { reason }, 'Order cancelled and stock released.')) setReason(''); }}>Cancel order</button>
                    </div>
                  )}

                  <ol className="text-xs text-[#5C5852] space-y-0.5 border-t border-[#E5E2DC] pt-3">
                    {current.timeline.map((t, i) => <li key={i}>{new Date(t.at).toLocaleString()} · {LABELS[t.status] ?? t.status}{t.note ? ` (${t.note})` : ''}</li>)}
                  </ol>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'stock' && (
          <div className="space-y-3">
            <p className="text-xs text-[#5C5852]">Variants with {threshold} or fewer on hand are flagged for reorder. {stock.filter((r) => r.low).length} flagged.</p>
            <div className="overflow-x-auto bg-white border border-[#E5E2DC] rounded-md">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-[#5C5852]"><th className="p-2">SKU</th><th className="p-2">Product</th><th className="p-2 text-right">On hand</th><th className="p-2 text-right">Reserved</th><th className="p-2 text-right">Available</th><th className="p-2">Adjust (+/−)</th><th className="p-2" /></tr></thead>
                <tbody>
                  {stock.map((r) => (
                    <tr key={r.variantId} className={`border-t border-[#E5E2DC] ${r.low ? 'bg-[#FBF5E6]' : ''}`}>
                      <td className="p-2 font-mono text-xs">{r.sku}{r.low && <span className="ml-1 font-sans font-semibold text-[#881337]">LOW</span>}</td>
                      <td className="p-2">{r.name} <span className="text-xs text-[#5C5852]">({r.colour}, {r.size})</span></td>
                      <td className="p-2 text-right tabular-nums">{r.onHand}</td>
                      <td className="p-2 text-right tabular-nums">{r.reserved}</td>
                      <td className="p-2 text-right tabular-nums">{r.available}</td>
                      <td className="p-2">
                        {user.role !== 'handler' ? (
                          <div className="flex gap-1">
                            <input aria-label={`Change for ${r.sku}`} className={`${inputClass} w-16`} placeholder="+10" value={adjust[r.variantId]?.delta ?? ''} onChange={(e) => setAdjust((p) => ({ ...p, [r.variantId]: { delta: e.target.value, reason: p[r.variantId]?.reason ?? '' } }))} />
                            <input aria-label={`Reason for ${r.sku}`} className={`${inputClass} w-28`} placeholder="Reason" value={adjust[r.variantId]?.reason ?? ''} onChange={(e) => setAdjust((p) => ({ ...p, [r.variantId]: { delta: p[r.variantId]?.delta ?? '', reason: e.target.value } }))} />
                            <button type="button" className={`${btn} border border-[#171614] py-1`} onClick={() => adjustStock(r)}>Save</button>
                          </div>
                        ) : <span className="text-xs text-[#5C5852]">View only</span>}
                      </td>
                      <td className="p-2"><button type="button" className="text-xs underline cursor-pointer" onClick={() => showHistory(r)}>History</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {history && (
              <div className="bg-white border border-[#E5E2DC] rounded-md p-3 text-sm">
                <div className="flex justify-between"><h3 className="font-semibold">Stock history: {history.sku}</h3><button type="button" className="underline text-xs cursor-pointer" onClick={() => setHistory(null)}>Close</button></div>
                <ul className="mt-2 space-y-0.5 text-xs">
                  {history.rows.map((h, i) => <li key={i}>{new Date(h.at).toLocaleString()} · {h.quantity > 0 ? '+' : ''}{h.quantity} · {h.reason}{h.order ? ` · ${h.order}` : ''} · {h.by}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
