import { useState, useEffect } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
import { Empty, Grid } from './ui.jsx';

export default function Wishlist({ ctx }) {
  const [list, setList] = useState([]), [loading, setLoading] = useState(true);
  useEffect(() => { api('/wishlist').then(r => { setList(r); setLoading(false); }).catch(() => setLoading(false)); }, [ctx.wishIds]);
  const move = async p => { if (await ctx.add(p.id)) ctx.toggleWish(p.id); };
  return (
    <div className="page">
      <h1 className="h-sec mb-6">My wishlist</h1>
      {!loading && !list.length ? (
        <Empty icon="💝" title="Your wishlist is empty" text="Tap the heart on any product to save it here.">
          <button className="btn mt-3" onClick={() => ctx.go('shop')}>Start shopping</button>
        </Empty>
      ) : (
        <Grid>
          {list.map(p => (
            <div key={p.id} className="flex flex-col gap-2">
              <ProductCard p={p} {...cardProps(ctx, p)} />
              {p.stock > 0 && <button className="btn-ghost btn-sm" onClick={() => move(p)}>Move to cart</button>}
            </div>
          ))}
        </Grid>
      )}
    </div>
  );
}