import { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from './api.js';

export const CENTER = [24.8949, 91.8687];
const COLORS = { pickup: '#7f2763', Malls: '#f4a261', Fashion: '#2f9e44', Beauty: '#e64980', Jewellery: '#d4a017', Gifts: '#339af0' };
const colorOf = p => p.kind === 'pickup' ? COLORS.pickup : COLORS[p.category] || '#888';
const pin = c => L.divIcon({ className: '', iconSize: [20, 20], iconAnchor: [10, 20], html: `<div style="background:${c};width:20px;height:20px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 2px 6px #0006"></div>` });
const CATS = ['All', 'Malls', 'Fashion', 'Beauty', 'Jewellery', 'Gifts'];
const FLT = [['open', 'Open now'], ['delivery', 'Delivery'], ['under1', 'Under 1 km'], ['offers', 'Offers'], ['rating', 'Rating 4.5+']];

function Card({ p, ctx }) {
  const [m, setM] = useState(null);
  useEffect(() => { setM(null); if (p.kind === 'mall') api('/malls/' + p.id).then(setM); }, [p.id, p.kind]);
  return (
    <div className="card absolute inset-x-3 bottom-3 z-[1000] space-y-2 shadow-glow">
      <div className="flex items-center justify-between gap-2">
        <b className="text-lg text-plum-800">{p.name}</b>
        <span className={'pill ' + (p.open ? 'bg-emerald-500' : 'bg-plum-300')}>{p.open ? 'Open' : 'Closed'}</span>
      </div>
      <p className="text-xs text-plum-700/70">{p.km} km · ★ {p.rating} · {p.open ? `closes ${p.close_time.slice(0, 5)}` : `opens ${p.open_time.slice(0, 5)}`}</p>
      {m && <div className="flex flex-wrap gap-3 text-xs">{Object.entries(m.counts).map(([k, v]) => <span key={k}><b className="text-plum-800">{v}</b> {k}</span>)}</div>}
      <div className="flex flex-wrap gap-2">
        {p.kind === 'mall' ? <button className="btn btn-sm" onClick={() => ctx.go('mall', p.id)}>Explore mall</button> : <button className="btn btn-sm" onClick={() => ctx.go('store', p.id)}>Visit store</button>}
        <a className="btn-ghost btn-sm" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}>Get directions</a>
      </div>
    </div>
  );
}

export default function NearMe({ ctx }) {
  const [pos, setPos] = useState(CENTER), [gps, setGps] = useState(false), [radius, setRadius] = useState(3), [all, setAll] = useState([]);
  const [cat, setCat] = useState('All'), [flt, setFlt] = useState({}), [sel, setSel] = useState(null);
  const el = useRef(), map = useRef(), layer = useRef();

  useEffect(() => {
    map.current = L.map(el.current).setView(CENTER, 14);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => map.current.remove();
  }, []);
  useEffect(() => { api(`/near?lat=${pos[0]}&lng=${pos[1]}&radius=${radius}`).then(setAll); }, [pos, radius]);

  const shown = all.filter(p => (cat === 'All' || p.category === cat) && (!flt.open || p.open) && (!flt.delivery || p.delivery) && (!flt.under1 || p.km <= 1) && (!flt.offers || p.offers) && (!flt.rating || p.rating >= 4.5));
  useEffect(() => {
    layer.current.clearLayers();
    shown.forEach(p => L.marker([p.lat, p.lng], { icon: pin(colorOf(p)) }).on('click', () => setSel(p)).addTo(layer.current));
    if (gps) L.circleMarker(pos, { radius: 8, color: '#1c7ed6' }).addTo(layer.current);
  }, [all, cat, flt, gps, pos]);

  const pick = p => { setSel(p); map.current.setView([p.lat, p.lng], 16); };
  const locate = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(
    r => { const c = [r.coords.latitude, r.coords.longitude]; setPos(c); setGps(true); map.current.setView(c, 14); },
    () => ctx.flash('Location permission was not given')) : ctx.flash('This browser does not support location');

  return (
    <div className="wrap py-6">
      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <div className="space-y-3">
          <h1 className="h-sec">Shops around you</h1>
          <div className="flex gap-2">
            <select className="input" value={radius} onChange={e => setRadius(+e.target.value)}>{[1, 3, 5, 10].map(r => <option key={r} value={r}>Within {r} km</option>)}</select>
            <button className="btn-ghost shrink-0" onClick={locate}>📍 My location</button>
          </div>
          <div className="flex flex-wrap gap-1.5">{CATS.map(c => <button key={c} className={cat === c ? 'chip-on' : 'chip'} onClick={() => setCat(c)}>{c}</button>)}</div>
          <div className="flex flex-wrap gap-1.5">{FLT.map(([k, l]) => <button key={k} className={flt[k] ? 'chip-on' : 'chip'} onClick={() => setFlt({ ...flt, [k]: !flt[k] })}>{l}</button>)}</div>
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {shown.map(p => (
              <button key={p.kind + p.id} onClick={() => pick(p)} className="card block w-full text-left transition hover:-translate-y-0.5 hover:shadow-glow">
                <span className="flex items-center justify-between"><b className="text-plum-900">{p.name}</b><span className="text-xs text-plum-500">{p.km} km</span></span>
                <span className="text-xs text-plum-700/70">{p.category || 'AuraVerse pickup'} · ★ {p.rating} · <span className={p.open ? 'font-semibold text-emerald-600' : 'text-plum-400'}>{p.open ? 'Open' : 'Closed'}</span>{p.delivery ? ` · delivery ${p.delivery_min || 45} min` : ''}</span>
              </button>
            ))}
            {!shown.length && <p className="muted">Nothing found. Try a bigger radius or fewer filters.</p>}
          </div>
        </div>

        <div className="relative isolate">
          <div ref={el} className="h-[620px] w-full overflow-hidden rounded-3xl shadow-soft ring-1 ring-plum-100" />
          <div className="card absolute right-3 top-3 z-[1000] space-y-1 p-3 text-xs">
            <b className="text-plum-800">Map key</b>
            {Object.entries({ 'AuraVerse pickup': COLORS.pickup, Malls: COLORS.Malls, Fashion: COLORS.Fashion, Beauty: COLORS.Beauty, Jewellery: COLORS.Jewellery, Gifts: COLORS.Gifts }).map(([k, c]) => (
              <div key={k} className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c }} />{k}</div>
            ))}
          </div>
          {sel && <Card p={sel} ctx={ctx} />}
        </div>
      </div>
    </div>
  );
}