import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Address, CartItem, OrderSummary, PaymentMethod, Quote, RegionCode } from '../types/store';
import { type AuthUser, apiRequest } from '../utils/auth';
import { logClientError } from '../utils/errorLog';
import { formatPrice } from '../utils/pricing';

interface CheckoutModalProps {
  isOpen: boolean;
  user: AuthUser | null;
  items: CartItem[];
  onClose: () => void;
  onUserRefresh: (user: AuthUser) => void;
  onOrderPlaced: (order: OrderSummary) => void;
}

const inputClass =
  'w-full border border-[#E5E2DC] rounded-md px-3 py-2.5 text-sm bg-white text-[#171614] focus:outline-none focus:border-[#7D2036]';

const EMPTY_ADDRESS = {
  country: 'PK' as RegionCode, fullName: '', phone: '', line1: '', line2: '',
  city: '', province: '', postcode: '',
};

export function CheckoutModal({ isOpen, user, items, onClose, onUserRefresh, onOrderPlaced }: CheckoutModalProps) {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [newAddress, setNewAddress] = useState(EMPTY_ADDRESS);
  const [addrErrors, setAddrErrors] = useState<Record<string, string>>({});
  const [payment, setPayment] = useState<PaymentMethod>('card');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '' });
  const [promoInput, setPromoInput] = useState('');
  const [promoApplied, setPromoApplied] = useState('');
  const [rateLock, setRateLock] = useState<string | null>(null);
  const [lockExpiry, setLockExpiry] = useState<number>(0);
  const [now, setNow] = useState(Date.now());
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const selected = addresses.find((a) => a.id === addressId) ?? null;
  const region: RegionCode = selected?.country ?? user?.region ?? 'PK';

  const startLock = useCallback(async () => {
    const r = await apiRequest('/api/checkout/start/', 'POST', {});
    if (r.ok) {
      setRateLock(r.data.rateLock);
      setLockExpiry(new Date(r.data.expiresAt).getTime());
    }
  }, []);

  const loadAddresses = useCallback(async () => {
    const r = await apiRequest('/api/addresses/');
    if (r.ok) {
      setAddresses(r.data);
      setAddressId((cur) => cur ?? r.data[0]?.id ?? null);
      if (r.data.length === 0) setAdding(true);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || !user) return;
    setError('');
    setNotice('');
    setPromoInput('');
    setPromoApplied('');
    setCard({ number: '', expiry: '', cvv: '' });
    loadAddresses().catch(() => setError('We could not load your addresses.'));
    startLock().catch(() => {});
  }, [isOpen, user?.id, loadAddresses, startLock]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      clearInterval(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  // COD and bank transfer are Pakistan only
  useEffect(() => {
    if (region === 'UK' && payment !== 'card') setPayment('card');
  }, [region, payment]);

  useEffect(() => {
    if (!isOpen || !user || items.length === 0) return;
    const controller = new AbortController();
    apiRequest('/api/quote/', 'POST', {
      region,
      items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      paymentMethod: payment,
      promoCode: promoApplied,
      rateLock,
    })
      .then((r) => {
        if (controller.signal.aborted) return;
        if (r.status === 409) {
          setNotice('Your 30 minute price lock ended. Prices have been refreshed.');
          setRateLock(null);
          startLock();
          return;
        }
        setQuote(r.data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isOpen, user, items, region, payment, promoApplied, rateLock, startLock]);

  if (!isOpen) return null;

  const secondsLeft = Math.max(0, Math.floor((lockExpiry - now) / 1000));
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const saveAddress = async () => {
    setAddrErrors({});
    const r = await apiRequest('/api/addresses/', 'POST', newAddress);
    if (r.ok) {
      setAddresses((prev) => [...prev, r.data]);
      setAddressId(r.data.id);
      setAdding(false);
      setNewAddress(EMPTY_ADDRESS);
    } else {
      setAddrErrors(r.data?.errors ?? { form: 'Could not save the address.' });
    }
  };

  const resend = async () => {
    await apiRequest('/api/auth/resend-verification/', 'POST', {});
    setNotice('Verification email sent. Open the link in the Django terminal, then press "I have verified".');
  };

  const recheckVerified = async () => {
    const r = await apiRequest('/api/auth/me/');
    if (r.ok) {
      onUserRefresh(r.data.user);
      setNotice(r.data.user.emailVerified ? 'Email verified. You can place your order.' : 'Not verified yet.');
    }
  };

  const placeOrder = async () => {
    if (!selected) {
      setError('Choose or add a delivery address.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await apiRequest('/api/orders/', 'POST', {
        addressId: selected.id,
        paymentMethod: payment,
        card: payment === 'card' ? card : undefined,
        promoCode: promoApplied,
        rateLock,
        items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      });
      if (r.ok) {
        onOrderPlaced(r.data);
      } else {
        setError(r.data?.error ?? 'We could not place your order. Please try again.');
        if (r.status === 409) {
          setRateLock(null);
          startLock();
        }
      }
    } catch (e) {
      logClientError('Order could not be sent', String(e));
      setError('We could not reach the server. Your bag has been kept, please try again.');
    } finally {
      setBusy(false);
    }
  };

  const fieldErr = (k: string) =>
    addrErrors[k] ? <p role="alert" className="text-xs text-[#881337] mt-1">{addrErrors[k]}</p> : null;

  const paymentOptions: Array<{ id: PaymentMethod; label: string; note: string; pkOnly: boolean }> = [
    { id: 'card', label: 'Card (sandbox)', note: 'Test card 4242 4242 4242 4242', pkOnly: false },
    { id: 'cod', label: 'Cash on delivery', note: 'Rs 100 fee, orders up to Rs 50,000', pkOnly: true },
    { id: 'bank', label: 'Bank transfer', note: 'Confirm within 48 hours', pkOnly: true },
  ];

  const verified = user?.emailVerified ?? false;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Checkout">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-[#FAF9F7] rounded-lg border border-[#E5E2DC] shadow-2xl p-6 space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#171614]">Checkout</h2>
            {rateLock && region === 'UK' && secondsLeft > 0 && (
              <p className="text-xs text-[#5C5852]">Exchange rate held for {mm}:{ss}</p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Close checkout" className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-[#E5E2DC] cursor-pointer">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {!user ? (
          <p className="text-sm">Please sign in to check out.</p>
        ) : (
          <>
            {!verified && (
              <div className="rounded-md border border-[#D8C5A0] bg-[#FBF5E6] p-3 text-sm space-y-2" role="alert">
                <p>Please verify your email address before placing an order.</p>
                <div className="flex gap-3">
                  <button type="button" onClick={resend} className="underline cursor-pointer">Resend verification email</button>
                  <button type="button" onClick={recheckVerified} className="underline cursor-pointer">I have verified</button>
                </div>
              </div>
            )}
            {notice && <p className="text-sm text-[#166534]" role="status">{notice}</p>}

            <section aria-labelledby="co-address" className="space-y-3">
              <h3 id="co-address" className="font-semibold text-sm">1. Delivery address</h3>
              <p className="text-xs text-[#5C5852]">Your delivery country decides the currency you pay in.</p>
              {addresses.map((a) => (
                <label key={a.id} className="flex gap-3 border border-[#E5E2DC] rounded-md p-3 bg-white text-sm cursor-pointer">
                  <input type="radio" name="address" checked={addressId === a.id} onChange={() => setAddressId(a.id)} />
                  <span>
                    <strong>{a.fullName}</strong> · {a.phone}<br />
                    {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.country === 'PK' ? `${a.city}, ${a.province}` : a.postcode}
                    <span className="ml-2 text-xs text-[#5C5852]">({a.country === 'PK' ? 'Pakistan · PKR' : 'United Kingdom · GBP'})</span>
                  </span>
                </label>
              ))}
              {adding ? (
                <div className="border border-[#E5E2DC] rounded-md p-3 bg-white space-y-3">
                  {addrErrors.form && <p role="alert" className="text-sm text-[#881337]">{addrErrors.form}</p>}
                  <div className="flex gap-4 text-sm">
                    {(['PK', 'UK'] as RegionCode[]).map((c) => (
                      <label key={c} className="inline-flex items-center gap-2">
                        <input type="radio" name="addr-country" checked={newAddress.country === c} onChange={() => setNewAddress({ ...newAddress, country: c })} />
                        {c === 'PK' ? 'Pakistan' : 'United Kingdom'}
                      </label>
                    ))}
                  </div>
                  <div>
                    <label htmlFor="a-name" className="text-xs font-medium">Recipient name</label>
                    <input id="a-name" className={inputClass} value={newAddress.fullName} onChange={(e) => setNewAddress({ ...newAddress, fullName: e.target.value })} />
                    {fieldErr('fullName')}
                  </div>
                  <div>
                    <label htmlFor="a-phone" className="text-xs font-medium">Phone</label>
                    <input id="a-phone" className={inputClass} value={newAddress.phone} onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value })} placeholder={newAddress.country === 'PK' ? '+923001234567' : '+447911123456'} />
                    {fieldErr('phone')}
                  </div>
                  <div>
                    <label htmlFor="a-l1" className="text-xs font-medium">Address line 1</label>
                    <input id="a-l1" className={inputClass} value={newAddress.line1} onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })} />
                    {fieldErr('line1')}
                  </div>
                  <div>
                    <label htmlFor="a-l2" className="text-xs font-medium">Address line 2 (optional)</label>
                    <input id="a-l2" className={inputClass} value={newAddress.line2} onChange={(e) => setNewAddress({ ...newAddress, line2: e.target.value })} />
                  </div>
                  {newAddress.country === 'PK' ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="a-city" className="text-xs font-medium">City</label>
                        <input id="a-city" className={inputClass} value={newAddress.city} onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })} />
                        {fieldErr('city')}
                      </div>
                      <div>
                        <label htmlFor="a-prov" className="text-xs font-medium">Province</label>
                        <input id="a-prov" className={inputClass} value={newAddress.province} onChange={(e) => setNewAddress({ ...newAddress, province: e.target.value })} />
                        {fieldErr('province')}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="a-post" className="text-xs font-medium">Postcode</label>
                      <input id="a-post" className={inputClass} value={newAddress.postcode} onChange={(e) => setNewAddress({ ...newAddress, postcode: e.target.value })} />
                      {fieldErr('postcode')}
                    </div>
                  )}
                  <div className="flex gap-3">
                    <button type="button" onClick={saveAddress} className="px-4 py-2 bg-[#171614] text-[#FAF9F7] text-sm rounded-md cursor-pointer">Save address</button>
                    {addresses.length > 0 && (
                      <button type="button" onClick={() => setAdding(false)} className="text-sm underline cursor-pointer">Cancel</button>
                    )}
                  </div>
                </div>
              ) : (
                addresses.length < 5 && (
                  <button type="button" onClick={() => setAdding(true)} className="text-sm underline cursor-pointer">Add a new address</button>
                )
              )}
            </section>

            <section aria-labelledby="co-pay" className="space-y-3">
              <h3 id="co-pay" className="font-semibold text-sm">2. Payment</h3>
              {paymentOptions.map((o) => {
                const disabled = o.pkOnly && region !== 'PK';
                return (
                  <label key={o.id} className={`flex gap-3 border border-[#E5E2DC] rounded-md p-3 bg-white text-sm ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
                    <input type="radio" name="payment" disabled={disabled} checked={payment === o.id} onChange={() => setPayment(o.id)} />
                    <span>{o.label} <span className="text-xs text-[#5C5852]">· {disabled ? 'Pakistan only' : o.note}</span></span>
                  </label>
                );
              })}
              {payment === 'card' && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-3">
                    <label htmlFor="c-num" className="text-xs font-medium">Card number</label>
                    <input id="c-num" className={inputClass} inputMode="numeric" autoComplete="cc-number" value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} />
                  </div>
                  <div>
                    <label htmlFor="c-exp" className="text-xs font-medium">Expiry (MM/YY)</label>
                    <input id="c-exp" className={inputClass} autoComplete="cc-exp" value={card.expiry} onChange={(e) => setCard({ ...card, expiry: e.target.value })} />
                  </div>
                  <div>
                    <label htmlFor="c-cvv" className="text-xs font-medium">Security code</label>
                    <input id="c-cvv" className={inputClass} inputMode="numeric" autoComplete="cc-csc" value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value })} />
                  </div>
                </div>
              )}
              {(payment === 'cod' || payment === 'bank') && (
                <p className="text-xs text-[#5C5852]">
                  We will phone you to confirm this order. It is cancelled automatically if we cannot reach you within {payment === 'bank' ? '48' : '24'} hours.
                </p>
              )}
            </section>

            <section aria-labelledby="co-promo" className="space-y-2">
              <h3 id="co-promo" className="font-semibold text-sm">3. Promo code</h3>
              <div className="flex gap-2">
                <input aria-label="Promo code" className={inputClass} value={promoInput} onChange={(e) => setPromoInput(e.target.value)} placeholder="e.g. WELCOME10" />
                <button type="button" onClick={() => setPromoApplied(promoInput.trim())} className="px-4 py-2 border border-[#171614] text-sm rounded-md cursor-pointer">Apply</button>
              </div>
            </section>

            <section aria-labelledby="co-sum" className="space-y-2">
              <h3 id="co-sum" className="font-semibold text-sm">4. Order summary</h3>
              {quote ? (
                <dl className="space-y-1.5 text-sm tabular-nums bg-white border border-[#E5E2DC] rounded-md p-3">
                  <div className="flex justify-between"><dt className="text-[#5C5852]">Goods</dt><dd>{formatPrice(quote.goodsFull + quote.goodsSale, region)}</dd></div>
                  {quote.bundle > 0 && <div className="flex justify-between text-[#166534]"><dt>Bundle offer</dt><dd>−{formatPrice(quote.bundle, region)}</dd></div>}
                  {quote.loyalty > 0 && <div className="flex justify-between text-[#166534]"><dt>Loyalty discount</dt><dd>−{formatPrice(quote.loyalty, region)}</dd></div>}
                  {quote.promo > 0 && <div className="flex justify-between text-[#166534]"><dt>Promo code</dt><dd>−{formatPrice(quote.promo, region)}</dd></div>}
                  <div className="flex justify-between"><dt className="text-[#5C5852]">Delivery</dt><dd>{quote.delivery === 0 ? 'Free' : formatPrice(quote.delivery, region)}</dd></div>
                  {quote.codFee > 0 && <div className="flex justify-between"><dt className="text-[#5C5852]">Cash on delivery fee</dt><dd>{formatPrice(quote.codFee, region)}</dd></div>}
                  <div className="flex justify-between text-lg font-semibold border-t border-[#E5E2DC] pt-2"><dt>Total ({quote.currency})</dt><dd>{formatPrice(quote.total, region)}</dd></div>
                  <p className="text-xs text-[#5C5852]">Includes {region === 'PK' ? 'sales tax' : 'VAT'} of {formatPrice(quote.taxIncluded, region)}</p>
                  {quote.errors.map((e) => <p key={e} role="alert" className="text-xs text-[#881337]">{e}</p>)}
                </dl>
              ) : (
                <p className="text-sm text-[#5C5852]">Calculating your total…</p>
              )}
            </section>

            {error && <p role="alert" className="text-sm text-[#881337]">{error}</p>}
            <button
              type="button"
              onClick={placeOrder}
              disabled={busy || !verified || !quote || quote.errors.length > 0}
              className="w-full py-3 bg-[#171614] text-[#FAF9F7] text-sm font-semibold rounded-md hover:bg-[#7D2036] transition-colors min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {busy ? 'Placing your order…' : 'Place order'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
