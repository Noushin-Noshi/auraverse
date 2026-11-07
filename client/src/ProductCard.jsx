export const cardProps = (ctx, p) => ({ go: ctx.go, onAdd: ctx.add, onWish: ctx.toggleWish, wished: ctx.wishIds?.has(p.id) });

export default function ProductCard({ p, go, onAdd, wished, onWish }) {
  return (
    <div className="card">
      <div className="img" style={{ backgroundImage: `url(${p.image})` }} onClick={() => go('product', p.id)}>
        {p.badge && <span className="badge">{p.badge}</span>}
        {onWish && <span className={'heart' + (wished ? ' on' : '')} onClick={e => { e.stopPropagation(); onWish(p.id); }}>{wished ? '♥' : '♡'}</span>}
      </div>
      <b className="link" onClick={() => go('product', p.id)}>{p.name}</b>
      {p.rating > 0 && <small>★ {p.rating} · {p.sold} sold</small>}
      <div className="price">
        <span>BDT {p.price}{p.old_price > p.price && <s>BDT {p.old_price}</s>}</span>
        {p.stock > 0 && <button className="plus" onClick={() => onAdd(p.id)}>+</button>}
      </div>
      {p.stock <= 0 ? <em>Out of stock</em> : p.stock <= 5 && <div className="low">Only {p.stock} left</div>}
      {p.stock > 0 && <button className="ghost buildlook" onClick={() => go('ask', { look: p.id })}>Build my look</button>}
    </div>
  );
}