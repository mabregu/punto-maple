'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createCoupon, fetchAdmin, fetchCoupons, patchAdmin, toggleCoupon, type Coupon } from '@/lib/api';
import type { Product } from '@/lib/types';

interface OrderItem {
  name: string;
  quantity: number;
}

interface Order {
  code: string;
  customer_name: string;
  phone: string | null;
  zone: string;
  street: string;
  between_street: string | null;
  delivery_notes: string | null;
  pay_method: string;
  subtotal_ars: number;
  discount_ars: number;
  total_ars: number;
  total_maples: number;
  status: string;
  payment_status: string | null;
  payment_id: string | null;
  is_test: boolean;
  created_at: string;
  items: OrderItem[];
}

interface PendingReview {
  id: string;
  order_code: string;
  rating: number;
  tags: string[];
  comment: string | null;
  photo_url: string | null;
  reward_coupon_code: string | null;
  created_at: string;
}

const STATUSES = ['confirmado', 'preparando', 'en camino', 'entregado', 'cancelado'];
const STATUS_LABEL: Record<string, string> = {
  confirmado: 'Confirmado',
  preparando: 'Preparando',
  'en camino': 'En camino',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};
const NEXT_STATUS: Record<string, string> = {
  confirmado: 'preparando',
  preparando: 'en camino',
  'en camino': 'entregado',
};
const KIND_LABEL: Record<string, string> = {
  referral: 'Referido',
  manual: 'Manual',
  review: 'Reseña',
};

type ProductDraft = { priceArs: string; maplesEquivalent: string; active: boolean };

function whatsappLink(phone: string | null): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `https://wa.me/549${digits}`;
  if (digits.length === 12 && digits.startsWith('54')) return `https://wa.me/${digits}`;
  return `https://wa.me/54${digits}`;
}

function isToday(iso: string): boolean {
  return new Date(iso).toLocaleDateString('es-AR') === new Date().toLocaleDateString('es-AR');
}

export default function AdminPanel() {
  const [token, setToken] = useState('');
  const [savedToken, setSavedToken] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [reviews, setReviews] = useState<PendingReview[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [draft, setDraft] = useState<Record<string, ProductDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [couponDraft, setCouponDraft] = useState({
    code: '', description: '', kind: 'referral', discountType: 'percent', value: '10', maxUses: '100',
  });
  const [couponError, setCouponError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const load = useCallback(async (activeToken: string): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      const [o, r, p, c] = await Promise.all([
        fetchAdmin<Order[]>('/api/orders', activeToken),
        fetchAdmin<PendingReview[]>('/api/reviews/pending', activeToken),
        fetchAdmin<Product[]>('/api/products/admin', activeToken),
        fetchCoupons(activeToken),
      ]);
      setOrders(o);
      setReviews(r);
      setProducts(p);
      setCoupons(c);
      setDraft(
        Object.fromEntries(
          p.map((product) => [
            product.id,
            {
              priceArs: String(product.priceArs),
              maplesEquivalent: String(product.maplesEquivalent),
              active: product.active !== false,
            },
          ]),
        ),
      );
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const stored = sessionStorage.getItem('pm_admin_token') || '';
    if (!stored) return;
    setToken(stored);
    load(stored).then((ok) => {
      if (ok) setSavedToken(stored);
      else sessionStorage.removeItem('pm_admin_token');
    });
  }, [load]);

  const login = async () => {
    const ok = await load(token);
    if (ok) {
      sessionStorage.setItem('pm_admin_token', token);
      setSavedToken(token);
    } else {
      setError('Ese token no es válido. Probá de nuevo.');
    }
  };

  const logout = () => {
    sessionStorage.removeItem('pm_admin_token');
    setSavedToken('');
    setToken('');
    setNotice('Sesión cerrada');
  };

  const changeStatus = async (code: string, status: string) => {
    try {
      await patchAdmin(`/api/orders/${code}/status`, savedToken, { status });
      setNotice(`Pedido ${code}: ${STATUS_LABEL[status] || status}`);
      await load(savedToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar el estado');
    }
  };

  const moderate = async (id: string, status: string) => {
    try {
      const result = await patchAdmin<{ couponCode?: string }>(`/api/reviews/${id}/${status}`, savedToken, {});
      setNotice(
        status === 'approved'
          ? `Reseña aprobada. Cupón generado: ${result?.couponCode || '—'}`
          : 'Reseña rechazada',
      );
      await load(savedToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo moderar la reseña');
    }
  };

  const handleCreateCoupon = async () => {
    setCouponError(null);
    try {
      const created = await createCoupon(savedToken, {
        code: couponDraft.code.trim() || undefined,
        description: couponDraft.description.trim() || undefined,
        kind: couponDraft.kind as 'manual' | 'review' | 'referral',
        discountType: couponDraft.discountType as 'percent' | 'fixed',
        value: Number(couponDraft.value),
        maxUses: Number(couponDraft.maxUses),
      });
      setCouponDraft({ code: '', description: '', kind: 'referral', discountType: 'percent', value: '10', maxUses: '100' });
      setNotice(`Listo, el cupón ${created.code} ya está activo. Copialo y compartilo.`);
      await load(savedToken);
    } catch (e) {
      setCouponError(e instanceof Error ? e.message : 'No se pudo crear el cupón');
    }
  };

  const handleToggleCoupon = async (code: string, active: boolean) => {
    try {
      await toggleCoupon(savedToken, code, active);
      setNotice(`Cupón ${code} ${active ? 'activado' : 'pausado'}`);
      await load(savedToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar el cupón');
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setNotice(`Código ${code} copiado`);
    } catch {
      setNotice('No se pudo copiar. Seleccioná el texto a mano.');
    }
  };

  const saveProduct = async (id: string) => {
    const values = draft[id];
    if (!values) return;
    setSavingId(id);
    setError(null);
    try {
      await patchAdmin(`/api/products/${id}`, savedToken, {
        priceArs: Number(values.priceArs),
        maplesEquivalent: Number(values.maplesEquivalent),
        active: values.active,
      });
      setNotice('Precio guardado');
      await load(savedToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el producto');
    } finally {
      setSavingId(null);
    }
  };

  const changedIds = useMemo(
    () =>
      products
        .filter((p) => {
          const d = draft[p.id];
          if (!d) return false;
          return (
            Number(d.priceArs) !== p.priceArs ||
            Number(d.maplesEquivalent) !== p.maplesEquivalent ||
            d.active !== (p.active !== false)
          );
        })
        .map((p) => p.id),
    [products, draft],
  );

  const saveAllProducts = async () => {
    setSavingAll(true);
    setError(null);
    try {
      for (const id of changedIds) {
        const values = draft[id];
        await patchAdmin(`/api/products/${id}`, savedToken, {
          priceArs: Number(values.priceArs),
          maplesEquivalent: Number(values.maplesEquivalent),
          active: values.active,
        });
      }
      setNotice(`${changedIds.length} producto(s) actualizado(s)`);
      await load(savedToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron guardar los cambios');
    } finally {
      setSavingAll(false);
    }
  };

  const activeOrders = orders.filter((o) => !o.is_test && o.status !== 'entregado' && o.status !== 'cancelado');
  const toPrepare = activeOrders.filter((o) => o.status === 'confirmado' || o.status === 'preparando').length;
  const onWay = activeOrders.filter((o) => o.status === 'en camino').length;
  const deliveredToday = orders.filter((o) => !o.is_test && o.status === 'entregado' && isToday(o.created_at)).length;
  const cobrado = orders
    .filter((o) => !o.is_test && o.status !== 'cancelado' && o.payment_status !== 'refunded' && o.payment_status !== 'charged_back')
    .reduce((sum, o) => sum + Number(o.total_ars), 0);

  if (!savedToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-amber-50 px-4">
        <div className="bg-white rounded-2xl shadow-md border border-amber-100 p-8 w-full max-w-sm">
          <div className="text-4xl text-center mb-3">🥚</div>
          <h1 className="text-xl font-black text-center text-gray-900 mb-1">Panel Punto Maple</h1>
          <p className="text-xs text-gray-500 text-center mb-6">Ingresá el token de administrador</p>
          {error && <p className="mb-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{error}</p>}
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && login()}
            placeholder="Token de administrador"
            className="w-full text-sm p-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none"
          />
          <button
            onClick={login}
            className="mt-3 w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 rounded-xl"
          >
            Ingresar
          </button>
          <p className="text-center mt-4">
            <a href="/" className="text-xs text-gray-500 hover:text-amber-600 underline">Volver a la tienda</a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-amber-50 py-8 px-4">
      <div className="max-w-5xl mx-auto">
        {notice && (
          <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800">
            ✓ {notice}
          </div>
        )}
        {error && <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">{error}</div>}
        {loading && <p className="text-xs text-gray-500 mb-4">Cargando…</p>}

        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-black text-gray-900">🥚 Panel de operaciones</h1>
            <p className="text-xs text-gray-500">Punto Maple · Punta Lara</p>
            <p className="text-[10px] text-gray-400 mt-1">
              El badge de pago es independiente del estado de entrega.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => load(savedToken)}
              className="text-xs font-bold bg-white border border-gray-200 px-3 py-2 rounded-lg hover:bg-gray-50"
            >
              Actualizar
            </button>
            <button
              onClick={logout}
              className="text-xs font-bold bg-white border border-gray-200 px-3 py-2 rounded-lg hover:bg-gray-50"
            >
              Cerrar sesión
            </button>
            <a href="/" className="text-xs font-bold bg-gray-900 text-white px-3 py-2 rounded-lg">
              Ver tienda
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-xl border border-amber-100 p-4">
            <p className="text-xs text-gray-500">A preparar</p>
            <p className="text-2xl font-black text-gray-900">{toPrepare}</p>
          </div>
          <div className="bg-white rounded-xl border border-amber-100 p-4">
            <p className="text-xs text-gray-500">En camino</p>
            <p className="text-2xl font-black text-gray-900">{onWay}</p>
          </div>
          <div className="bg-white rounded-xl border border-amber-100 p-4">
            <p className="text-xs text-gray-500">Entregados hoy</p>
            <p className="text-2xl font-black text-gray-900">{deliveredToday}</p>
          </div>
          <div className="bg-white rounded-xl border border-amber-100 p-4">
            <p className="text-xs text-gray-500">Cobrado (últimos 100)</p>
            <p className="text-xl sm:text-2xl font-black text-gray-900">${cobrado.toLocaleString('es-AR')}</p>
          </div>
        </div>

        <h2 className="text-lg font-bold text-gray-900 mb-1">Pedidos</h2>
        <p className="text-xs text-gray-500 mb-3">Lo que tenés que preparar y despachar.</p>
        <div className="bg-white rounded-2xl border border-amber-100 overflow-hidden mb-8">
          {orders.length === 0 ? (
            <p className="p-6 text-sm text-gray-400">Todavía no hay pedidos.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {orders.map((o) => {
                const next = NEXT_STATUS[o.status];
                const wa = whatsappLink(o.phone);
                return (
                  <div key={o.code} className="p-4 grid grid-cols-1 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <div className="flex flex-wrap items-center gap-1">
                        <p className="font-black text-gray-900">{o.code}</p>
                        {o.payment_status === 'approved' && (
                          <span className="bg-emerald-100 text-emerald-800 text-[9px] font-black px-1.5 py-0.5 rounded">PAGO APROBADO</span>
                        )}
                        {o.payment_status === 'pending' && (
                          <span className="bg-yellow-100 text-yellow-800 text-[9px] font-black px-1.5 py-0.5 rounded">PAGO PENDIENTE</span>
                        )}
                        {(o.payment_status === 'refunded' || o.payment_status === 'charged_back') && (
                          <span className="bg-red-100 text-red-800 text-[9px] font-black px-1.5 py-0.5 rounded">REEMBOLSADO</span>
                        )}
                        {o.is_test && (
                          <span className="bg-amber-100 text-amber-800 text-[9px] font-black px-1.5 py-0.5 rounded">PRUEBA</span>
                        )}
                      </div>
                      <p className="text-gray-500">{new Date(o.created_at).toLocaleString('es-AR')}</p>
                      <p className="text-gray-600 mt-1 font-bold">{STATUS_LABEL[o.status] || o.status}</p>
                    </div>

                    <div>
                      <p className="font-bold text-gray-800">{o.customer_name}</p>
                      <p className="text-gray-500">{o.zone} · {o.street}</p>
                      <p className="text-gray-500">{o.phone || '—'}</p>
                      {wa && (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-emerald-700 font-bold underline">
                          Escribir por WhatsApp ↗
                        </a>
                      )}
                      {o.delivery_notes && <p className="text-amber-700 mt-1">Ref: {o.delivery_notes}</p>}
                    </div>

                    <div>
                      <p className="text-gray-500 mb-1">Productos del pedido:</p>
                      {o.items?.length ? (
                        <ul className="space-y-0.5">
                          {o.items.map((item, index) => (
                            <li key={index} className="text-gray-800 font-semibold">
                              {item.quantity}× {item.name}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-gray-400">Sin detalle</p>
                      )}
                      <p className="mt-2 font-black text-gray-900">${Number(o.total_ars).toLocaleString('es-AR')}</p>
                      <p className="text-gray-500">{o.pay_method}</p>
                      {Number(o.discount_ars) > 0 && (
                        <p className="text-emerald-700">- ${Number(o.discount_ars).toLocaleString('es-AR')} dto. efectivo</p>
                      )}
                    </div>

                    <div className="flex flex-col items-start lg:items-end gap-2">
                      {next && (
                        <button
                          onClick={() => changeStatus(o.code, next)}
                          className="bg-amber-500 hover:bg-amber-600 text-white font-bold px-3 py-2 rounded-lg w-full lg:w-auto"
                        >
                          Avanzar a: {STATUS_LABEL[next]} →
                        </button>
                      )}
                      <details className="w-full lg:w-auto">
                        <summary className="cursor-pointer text-gray-500 underline text-[11px]">Otros estados</summary>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {STATUSES.map((s) => (
                            <button
                              key={s}
                              onClick={() => changeStatus(o.code, s)}
                              className={`px-2 py-1 rounded-full text-[10px] font-bold border ${
                                o.status === s
                                  ? 'bg-amber-500 text-white border-amber-500'
                                  : 'bg-white text-gray-500 border-gray-200 hover:border-amber-400'
                              }`}
                            >
                              {STATUS_LABEL[s]}
                            </button>
                          ))}
                        </div>
                      </details>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <h2 className="text-lg font-bold text-gray-900">Productos y precios</h2>
          {changedIds.length > 0 && (
            <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2 py-1 rounded-full">
              {changedIds.length} cambio(s) sin guardar
            </span>
          )}
        </div>
        <p className="text-xs text-gray-500 mb-3">
          Los cambios se reflejan al instante en la tienda. Los pedidos anteriores conservan su precio original.
        </p>
        <div className="mb-3">
          <button
            onClick={saveAllProducts}
            disabled={changedIds.length === 0 || savingAll}
            className="bg-gray-900 hover:bg-gray-800 disabled:bg-gray-300 text-white text-xs font-bold px-4 py-2.5 rounded-lg"
          >
            {savingAll ? 'Guardando…' : `Guardar todos los cambios (${changedIds.length})`}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          {products.map((product) => (
            <div key={product.id} className="bg-white rounded-2xl border border-amber-100 p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-2xl">{product.icon}</span>
                <div>
                  <p className="font-bold text-sm text-gray-900">{product.name}</p>
                  <p className="text-[11px] text-gray-500">{product.unitText}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="block">
                  <span className="text-gray-500">Precio ($)</span>
                  <input
                    type="number"
                    min="0"
                    value={draft[product.id]?.priceArs ?? product.priceArs}
                    onChange={(e) => setDraft((prev) => ({ ...prev, [product.id]: { ...prev[product.id], priceArs: e.target.value } }))}
                    className="w-full mt-1 p-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-gray-500">Equivale a (envío gratis)</span>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={draft[product.id]?.maplesEquivalent ?? product.maplesEquivalent}
                    onChange={(e) => setDraft((prev) => ({ ...prev, [product.id]: { ...prev[product.id], maplesEquivalent: e.target.value } }))}
                    className="w-full mt-1 p-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between mt-3">
                <label className="flex items-center gap-2 text-xs text-gray-600">
                  <input
                    type="checkbox"
                    checked={draft[product.id]?.active ?? product.active !== false}
                    onChange={(e) => setDraft((prev) => ({ ...prev, [product.id]: { ...prev[product.id], active: e.target.checked } }))}
                    className="text-amber-500 focus:ring-amber-400"
                  />
                  Visible en la tienda
                </label>
                <button
                  onClick={() => saveProduct(product.id)}
                  disabled={savingId === product.id}
                  className="bg-amber-500 hover:bg-amber-600 disabled:bg-gray-300 text-white text-xs font-bold px-4 py-2 rounded-lg"
                >
                  {savingId === product.id ? 'Guardando…' : 'Guardar'}
                </button>
              </div>
            </div>
          ))}
        </div>

        <h2 className="text-lg font-bold text-gray-900 mb-3">Cupones y referidos</h2>
        <p className="text-xs text-gray-500 mb-3">
          Los cupones de reseña se generan solos al aprobar una opinión. Los de referido podés compartirlos con tus clientes.
        </p>
        <div className="bg-white rounded-2xl border border-amber-100 p-4 mb-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <input value={couponDraft.code} onChange={(e) => setCouponDraft({ ...couponDraft, code: e.target.value.toUpperCase() })} placeholder="CÓDIGO (auto si vacío)" className="p-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none" />
            <input value={couponDraft.description} onChange={(e) => setCouponDraft({ ...couponDraft, description: e.target.value })} placeholder="Descripción" className="p-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none" />
            <select value={couponDraft.kind} onChange={(e) => setCouponDraft({ ...couponDraft, kind: e.target.value })} className="p-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none">
              <option value="referral">Referido</option>
              <option value="manual">Manual</option>
            </select>
            <select value={couponDraft.discountType} onChange={(e) => setCouponDraft({ ...couponDraft, discountType: e.target.value })} className="p-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none">
              <option value="percent">% off</option>
              <option value="fixed">$ fijo</option>
            </select>
            <input type="number" value={couponDraft.value} onChange={(e) => setCouponDraft({ ...couponDraft, value: e.target.value })} placeholder="Valor" className="p-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none" />
            <input type="number" value={couponDraft.maxUses} onChange={(e) => setCouponDraft({ ...couponDraft, maxUses: e.target.value })} placeholder="Usos máx." className="p-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none" />
            <button onClick={handleCreateCoupon} className="sm:col-span-2 bg-amber-500 hover:bg-amber-600 text-white font-bold px-4 py-2 rounded-lg">Crear cupón</button>
          </div>
          {couponError && <p className="text-[10px] text-red-600 mt-2">{couponError}</p>}
        </div>
        <div className="bg-white rounded-2xl border border-amber-100 overflow-hidden mb-8">
          {coupons.length === 0 ? (
            <p className="p-6 text-sm text-gray-400">Todavía no hay cupones.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {coupons.map((c) => (
                <div key={c.code} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-black text-gray-900">
                      {c.code} <span className="text-[10px] font-normal text-gray-400">({KIND_LABEL[c.kind] || c.kind})</span>
                    </p>
                    <p className="text-gray-500">{c.description} · {c.discountType === 'percent' ? `${c.value}%` : `$${c.value}`} · {c.uses}/{c.maxUses} usos</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => copyCode(c.code)} className="bg-gray-900 text-white px-3 py-1 rounded-full text-[10px] font-bold">Copiar código</button>
                    <button
                      onClick={() => handleToggleCoupon(c.code, !c.active)}
                      className={`px-3 py-1 rounded-full text-[10px] font-bold ${c.active ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-600'}`}
                    >
                      {c.active ? 'Activo' : 'Pausado'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <h2 className="text-lg font-bold text-gray-900 mb-3">Reseñas por moderar</h2>
        <div className="bg-white rounded-2xl border border-amber-100 overflow-hidden">
          {reviews.length === 0 ? (
            <p className="p-6 text-sm text-gray-400">No hay reseñas pendientes.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {reviews.map((r) => (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row gap-3 justify-between items-start text-xs">
                  <div className="flex gap-3">
                    {r.photo_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.photo_url} alt="Foto de la reseña" className="h-16 w-16 rounded-lg object-cover border border-amber-100 shrink-0" />
                    )}
                    <div>
                      <p className="font-black text-amber-600">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</p>
                      <p className="text-gray-700">{r.comment || '(sin comentario)'}</p>
                      <p className="text-gray-400">{r.order_code} · {(r.tags || []).join(', ')}</p>
                      {r.reward_coupon_code && <p className="text-emerald-700 font-bold">Cupón: {r.reward_coupon_code}</p>}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => moderate(r.id, 'approved')} className="bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-bold">Aprobar</button>
                    <button onClick={() => moderate(r.id, 'rejected')} className="bg-gray-200 text-gray-700 px-3 py-1.5 rounded-lg font-bold">Rechazar</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
