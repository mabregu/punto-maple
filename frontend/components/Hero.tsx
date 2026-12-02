export default function Hero() {
  return (
    <section className="max-w-5xl mx-auto px-4 pt-8 pb-6 sm:py-10 text-center">
      <div className="inline-flex items-center gap-2 bg-amber-100 text-amber-800 text-xs sm:text-sm font-semibold px-3 py-1 rounded-full mb-4">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        Huevos de campo de Punta Lara · entrega en tu puerta
      </div>

      <h2 className="text-2xl sm:text-5xl font-black text-gray-900 tracking-tight max-w-2xl mx-auto leading-tight">
        Huevos frescos de verdad, de Punta Lara a tu puerta.
      </h2>
      <p className="mt-3 text-sm sm:text-lg text-gray-600 max-w-xl mx-auto">
        Recolectados en nuestra granja y entregados en 48 h en <strong>Ensenada, Berisso y La Plata</strong>. Sin góndola, sin intermediarios.
      </p>

      <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
        <a
          href="#productos"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-white font-extrabold px-7 py-3.5 rounded-xl shadow-md hover:shadow-lg transition active:scale-95"
        >
          Armá tu pedido
          <span aria-hidden="true">→</span>
        </a>
        <a href="#entregas" className="text-sm font-semibold text-gray-600 hover:text-amber-600 underline underline-offset-4">
          Ver días de entrega
        </a>
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-3 text-xs font-medium text-gray-700">
        <span className="bg-white border border-gray-200 px-3 py-1.5 rounded-lg shadow-sm flex items-center gap-1.5">
          🐔 <span>Gallinas de campo en libertad</span>
        </span>
        <span className="bg-white border border-gray-200 px-3 py-1.5 rounded-lg shadow-sm flex items-center gap-1.5">
          📅 <span>Recolección diaria · llegan en 48 h</span>
        </span>
        <span className="bg-white border border-gray-200 px-3 py-1.5 rounded-lg shadow-sm flex items-center gap-1.5">
          🥚 <span>Si llegan rotos, te los reponemos</span>
        </span>
      </div>

      <p className="mt-5 text-xs text-gray-500 max-w-xl mx-auto">
        Para familias que desayunan huevos todos los días, almacenes de barrio y cafeterías que necesitan frescura constante.
      </p>
    </section>
  );
}
