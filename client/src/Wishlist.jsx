import { useState, useEffect } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';

export default function Wishlist({ ctx }) {
  const [list, setList] = useState([]);
  useEffect(() => { api('/wishlist').then(setList); }, [ctx.wishIds]);
  const move = async p => { if (await ctx.add(p.id)) ctx.toggleWish(p.id); };
  return (
    <main>
      <h2>My wishlist</h2>
      {!list.length && <p>Your wishlist is empty. Click the ♡ on products to save them.</p>}
      <div className="grid">
        {list.map(p => (
          <div key={p.id}>
            <ProductCard p={p} {...cardProps(ctx, p)} />
            {p.stock > 0 && <button className="ghost" style={{ width: '100%', marginTop: 6 }} onClick={() => move(p)}>Move to cart</button>}
          </div>
        ))}
      </div>
    </main>
  );
}