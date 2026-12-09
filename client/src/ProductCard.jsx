export const cardProps = (ctx, p) => ({ go: ctx.go, onAdd: ctx.add, onWish: ctx.toggleWish, wished: ctx.wishIds?.has(p.id) });

export default function ProductCard({ p, go, onAdd, wished, onWish }) {
  return (
    <div className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-plum-100 transition duration-300 hover:-translate-y-1.5 hover:shadow-glow">
      <div className="relative aspect-square cursor-pointer overflow-hidden bg-plum-50" onClick={() => go('product', p.id)}>
        <img src={p.image} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
        {p.badge && <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-plum-700 shadow">{p.badge}</span>}
        {onWish && (
          <button onClick={e => { e.stopPropagation(); onWish(p.id); }} aria-label="Save to wishlist"
            className={'absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-lg shadow transition hover:scale-110 ' + (wished ? 'text-rose-500' : 'text-plum-400')}>
            {wished ? '♥' : '♡'}
          </button>
        )}
        {p.stock <= 0 && <div className="absolute inset-0 grid place-items-center bg-white/70 text-sm font-semibold text-plum-700">Out of stock</div>}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <h3 onClick={() => go('product', p.id)} className="line-clamp-1 cursor-pointer font-sans text-sm font-semibold text-plum-900 hover:text-plum-600">{p.name}</h3>
        {p.rating > 0 && <p className="text-xs text-plum-700/70">★ {p.rating} · {p.sold} sold</p>}
        <div className="mt-1 flex items-center justify-between">
          <p className="text-sm font-bold text-plum-800">
            BDT {p.price}
            {p.old_price > p.price && <s className="ml-1.5 text-xs font-normal text-plum-300">{p.old_price}</s>}
          </p>
          {p.stock > 0 && (
            <button onClick={() => onAdd(p.id)} aria-label="Add to cart" className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-plum-600 to-plum-400 text-lg font-bold text-white shadow transition hover:scale-110 hover:shadow-glow">+</button>
          )}
        </div>
        {p.stock > 0 && p.stock <= 5 && <p className="text-xs font-medium text-amber-600">Only {p.stock} left</p>}
        {p.stock > 0 && (
          <button onClick={() => go('ask', { look: p.id })} className="btn-ghost btn-sm mt-2 w-full">Build my look</button>
        )}
      </div>
    </div>
  );
}