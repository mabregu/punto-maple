'use client';

import { CASH_DISCOUNT_RATE } from '@/lib/config';
import type { CheckoutForm, OrderResult, Product, Totals } from '@/lib/types';

interface Props {
  open: boolean;
  onClose: () => void;
  products: Product[];
  cart: Record<string, number>;
  onChangeQuantity: (id: string, delta: number) => void;
  totals: Totals;
  form: CheckoutForm;
  onFormChange: (field: keyof CheckoutForm, value: string) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
  result: OrderResult | null;
  appliedCoupon: { code: string; discountType: string; value: number } | null;
  couponInput: string;
  onCouponInput: (value: string) => void;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
  couponError: string | null;
  couponLoading: boolean;
  remember: boolean;
  onRememberChange: (value: boolean) => void;
  hasSaved: boolean;
  onClearSaved: () => void;
  onDetectLocation: () => void;
  locating: boolean;
  locationMsg: string | null;
}

const ZONES = [
  'Ensenada',
  'Berisso',
  'La Plata (Casco)',
  'La Plata (Norte / Gonnet / City Bell)',
  'La Plata (Sur / Los Hornos)',
];

export default function CartDrawer({
  open,
  onClose,
  products,
  cart,
  onChangeQuantity,
  totals,
  form,
  onFormChange,
  onSubmit,
  submitting,
  error,
  result,
  appliedCoupon,
  couponInput,
  onCouponInput,
  onApplyCoupon,
  onRemoveCoupon,
  couponError,
  couponLoading,
  remember,
  onRememberChange,
  hasSaved,
  onClearSaved,
  onDetectLocation,
  locating,
  locationMsg,
}: Props) {
  const items = Object.entries(cart);
  const deliverySchedule = /la plata/i.test(form.zone)
    ? 'martes y viernes, 14 a 19 hs'
    : 'lunes y jueves, 14 a 18 hs';

  return (
    <div
      id="cart-drawer"
      className={`fixed inset-0 z-50 overflow-hidden ${open ? '' : 'hidden'}`}
      aria-labelledby="slide-over-title"
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm transition-opacity" onClick={onClose} />

      <div className="fixed inset-y-0 right-0 flex w-full justify-end pl-0 sm:pl-10">
        <div className="w-full max-w-md bg-white shadow-2xl flex flex-col overflow-y-auto overscroll-contain">
          <div className="sticky top-0 z-10 p-4 border-b border-gray-100 flex items-center justify-between bg-amber-50/95 backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <span className="text-xl">🛒</span>
              <h3 className="text-base font-bold text-gray-900">Tu Carrito de Compra</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              aria-label="Cerrar carrito"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="p-4 space-y-3" id="cart-items-container">
            {items.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <span className="text-4xl block mb-2">🥚</span>
                <p className="text-sm">Tu canasta está vacía.</p>
                <button onClick={onClose} className="mt-3 text-amber-600 font-bold text-xs hover:underline">
                  Explorar productos
                </button>
              </div>
            ) : (
              items.map(([id, qty]) => {
                const product = products.find((p) => p.id === id);
                if (!product) return null;
                return (
                  <div key={id} className="flex items-start justify-between gap-2 p-3 bg-white rounded-xl border border-gray-100 shadow-sm">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <span className="text-2xl shrink-0">{product.icon}</span>
                      <div className="min-w-0">
                        <h5 className="font-bold text-xs text-gray-800 leading-snug break-words">{product.name}</h5>
                        <span className="text-[11px] text-gray-500">${product.priceArs.toLocaleString('es-AR')} c/u</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-xs font-bold text-gray-900">
                        ${(product.priceArs * qty).toLocaleString('es-AR')}
                      </span>
                      <div className="flex items-center border border-gray-200 rounded-lg bg-gray-50">
                        <button
                          onClick={() => onChangeQuantity(id, -1)}
                          className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center font-bold text-gray-700 hover:bg-gray-200 active:bg-gray-300 rounded-l"
                          aria-label="Restar"
                        >
                          −
                        </button>
                        <span className="w-7 text-center text-xs font-bold text-gray-800">{qty}</span>
                        <button
                          onClick={() => onChangeQuantity(id, 1)}
                          className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center font-bold text-gray-700 hover:bg-gray-200 active:bg-gray-300 rounded-r"
                          aria-label="Sumar"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-auto p-4 bg-gray-50 border-t border-gray-200 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {result && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                <strong>✅ Pedido {result.code} registrado.</strong>
                <br />
                Enviá el mensaje que se abrió en WhatsApp para confirmarlo. Si no se abrió,{' '}
                <a
                  href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_PHONE || '5492210000000'}?text=${encodeURIComponent(result.whatsappText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-bold"
                >
                  tocá acá
                </a>
                .
                <br />
                <a href={`/pedido/${result.code}`} className="mt-1 inline-block underline font-bold">
                  Ver estado de mi pedido →
                </a>
              </div>
            )}
            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">{error}</div>
            )}

            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">Datos para la entrega</h4>
              {hasSaved && (
                <button onClick={onClearSaved} className="text-[10px] text-gray-500 underline">
                  Borrar datos guardados
                </button>
              )}
            </div>

            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              🚚 Reparto en {form.zone}: {deliverySchedule}
            </p>

            <button
              type="button"
              onClick={onDetectLocation}
              disabled={locating}
              className="w-full flex items-center justify-center gap-2 border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold py-3 rounded-lg hover:bg-amber-100 disabled:opacity-60"
            >
              <span>📍</span>
              {locating ? 'Detectando ubicación…' : 'Completar con mi ubicación actual'}
            </button>
            {locationMsg && (
              <p className="text-[11px] text-gray-600 bg-white border border-gray-200 rounded-lg p-2">
                {locationMsg}
              </p>
            )}

            <div className="grid grid-cols-1 gap-2">
              <input
                type="text"
                value={form.customerName}
                onChange={(e) => onFormChange('customerName', e.target.value)}
                placeholder="Tu Nombre y Apellido *"
                className="w-full text-base sm:text-xs p-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
              />
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => onFormChange('phone', e.target.value)}
                placeholder="Tu Teléfono de contacto *"
                className="w-full text-base sm:text-xs p-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={form.zone}
                  onChange={(e) => onFormChange('zone', e.target.value)}
                  className="text-base sm:text-xs p-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white font-medium text-gray-700"
                >
                  {ZONES.map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={form.street}
                  onChange={(e) => onFormChange('street', e.target.value)}
                  placeholder="Calle y Altura *"
                  className="w-full text-base sm:text-xs p-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
                />
              </div>
              <input
                type="text"
                value={form.between}
                onChange={(e) => onFormChange('between', e.target.value)}
                placeholder="Entre calles o Depto / Piso"
                className="w-full text-base sm:text-xs p-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
              />
              <input
                type="text"
                value={form.deliveryNotes}
                onChange={(e) => onFormChange('deliveryNotes', e.target.value)}
                placeholder="Referencias: portón negro, casa de dos plantas… (opcional)"
                className="w-full text-base sm:text-xs p-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white"
              />
            </div>

            <label className="flex items-center gap-2 text-[11px] text-gray-600">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => onRememberChange(e.target.checked)}
                className="text-amber-500 focus:ring-amber-400"
              />
              Recordar mis datos en este dispositivo para la próxima compra
            </label>

            <div className="border-t border-gray-200 pt-3">
              <label className="text-xs font-semibold text-gray-600 block mb-1">
                ¿Tenés un código de descuento?
              </label>
              {appliedCoupon ? (
                <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  <span className="text-xs font-bold text-emerald-800">
                    ✓ {appliedCoupon.code} aplicado
                  </span>
                  <button onClick={onRemoveCoupon} className="text-[11px] text-emerald-700 underline">
                    Quitar
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => onCouponInput(e.target.value.toUpperCase())}
                    placeholder="Ej: VECINO10"
                    className="flex-1 text-base sm:text-xs p-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white uppercase"
                  />
                  <button
                    onClick={onApplyCoupon}
                    disabled={couponLoading || !couponInput.trim()}
                    className="bg-gray-900 hover:bg-gray-800 disabled:bg-gray-300 text-white text-xs font-bold px-4 rounded-lg"
                  >
                    {couponLoading ? '…' : 'Aplicar'}
                  </button>
                </div>
              )}
              {couponError && <p className="text-[10px] text-red-600 mt-1">{couponError}</p>}
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 block mb-1">Medio de Pago:</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {['Efectivo al recibir', 'Transferencia (CBU/Alias)', 'Mercado Pago'].map((method) => (
                  <label
                    key={method}
                    className="flex items-center gap-2 p-2 border border-gray-200 rounded-lg bg-white cursor-pointer hover:border-amber-400"
                  >
                    <input
                      type="radio"
                      name="pay_method"
                      value={method}
                      checked={form.payMethod === method}
                      onChange={() => onFormChange('payMethod', method)}
                      className="text-amber-500 focus:ring-amber-400"
                    />
                    <span>
                      {method === 'Efectivo al recibir'
                        ? `💵 Efectivo (-${Math.round(CASH_DISCOUNT_RATE * 100)}%)`
                        : method === 'Mercado Pago'
                          ? '💳 Mercado Pago'
                          : '📱 Transferencia'}
                    </span>
                  </label>
                ))}
              </div>
              {form.payMethod === 'Transferencia (CBU/Alias)' && (
                <p className="text-[10px] text-gray-500 mt-2">
                  Te pasamos el alias y el CBU por WhatsApp apenas confirmes el pedido.
                </p>
              )}
            </div>

            <div className="border-t border-gray-200 pt-2 text-xs space-y-1">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal productos:</span>
                <span className="font-semibold">${totals.subtotal.toLocaleString('es-AR')}</span>
              </div>
              {totals.couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Cupón {form.couponCode}:</span>
                  <span className="font-bold">-${totals.couponDiscount.toLocaleString('es-AR')}</span>
                </div>
              )}
              {totals.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Descuento por pago en efectivo:</span>
                  <span className="font-bold">-${totals.discount.toLocaleString('es-AR')}</span>
                </div>
              )}
              <div className="flex justify-between text-gray-600">
                <span>Costo de envío:</span>
                <span className={totals.isFreeShipping ? 'font-bold text-emerald-600' : 'font-semibold text-gray-800'}>
                  {totals.totalItems === 0
                    ? '$0'
                    : totals.isFreeShipping
                      ? '¡GRATIS!'
                      : `$${totals.shipping.toLocaleString('es-AR')}`}
                </span>
              </div>
              <div className="flex justify-between text-sm font-black text-gray-900 pt-1 border-t border-gray-200">
                <span>Total a pagar:</span>
                <span className="text-amber-600 text-base">${totals.total.toLocaleString('es-AR')}</span>
              </div>
            </div>

            <button
              onClick={onSubmit}
              disabled={submitting || totals.totalItems === 0}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 text-white text-sm sm:text-xs font-extrabold py-3.5 sm:py-3 rounded-xl flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition active:scale-95"
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.771-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.861.173.086.275.072.376-.044.101-.116.433-.506.549-.68.116-.173.231-.144.39-.086s1.011.477 1.184.564.289.13.332.202c.043.073.043.419-.101.824z" />
              </svg>
              <span>
                {submitting
                  ? form.payMethod === 'Mercado Pago'
                    ? 'Preparando el pago…'
                    : 'Registrando pedido…'
                  : form.payMethod === 'Mercado Pago'
                    ? 'Ir a pagar con Mercado Pago →'
                    : 'Enviar pedido por WhatsApp →'}
              </span>
            </button>
            <p className="text-[10px] text-gray-500 text-center">
              {form.payMethod === 'Mercado Pago'
                ? 'Te llevamos al checkout de Mercado Pago para pagar de forma segura.'
                : 'Se abre WhatsApp con el resumen listo. No olvides enviarlo.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
