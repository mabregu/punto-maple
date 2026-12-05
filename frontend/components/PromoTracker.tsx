interface Props {
  totalMaples: number;
  threshold: number;
  subtotal: number;
  minSubtotal: number;
  isFreeShipping: boolean;
}

export default function PromoTracker({ totalMaples, threshold, subtotal, minSubtotal, isFreeShipping }: Props) {
  const remainingMaples = Math.max(0, Math.ceil(threshold - totalMaples));
  const remainingAmount = Math.max(0, minSubtotal - subtotal);
  const percent = Math.min(
    100,
    Math.round(Math.max(totalMaples / threshold, subtotal / minSubtotal) * 100),
  );

  const message = isFreeShipping
    ? <>🎉 <strong>¡Llegaste al ENVÍO GRATIS!</strong></>
    : remainingMaples > 0
      ? <>Agregá <strong>{remainingMaples} {remainingMaples === 1 ? 'maple de 30' : 'maples de 30'}</strong> más para el <strong>ENVÍO GRATIS</strong></>
      : <>Agregá <strong>${remainingAmount.toLocaleString('es-AR')}</strong> más para el <strong>ENVÍO GRATIS</strong></>;

  return (
    <div className="max-w-5xl mx-auto px-4 mb-6">
      <div className="bg-white border border-amber-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-3xl">📦</span>
          <div>
            <p className="text-sm font-bold text-gray-900" id="promo-text">{message}</p>
            <p className="text-xs text-gray-500">
              Envío gratis llevando 3 cajitas de 30 huevos o por compras desde ${minSubtotal.toLocaleString('es-AR')}. Juntate con un vecino y dividimos el flete.
            </p>
          </div>
        </div>
        <div className="w-full sm:w-48 bg-gray-100 rounded-full h-3 overflow-hidden border border-gray-200">
          <div
            id="promo-progress-bar"
            className={`h-3 transition-all duration-300 ${isFreeShipping ? 'bg-emerald-500' : 'bg-amber-500'}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
