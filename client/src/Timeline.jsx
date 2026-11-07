export const STAGES = ['Placed', 'Confirmed', 'Packed', 'Courier', 'In Transit', 'Out for Delivery', 'Delivered'];
const fmt = d => new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Timeline({ s }) {
  return (
    <div className="vt">
      {STAGES.map((n, i) => {
        const ev = s.events.find(e => e.stage === i + 1);
        return (
          <div key={n} className={'vt-i' + (ev ? ' done' : '') + (i + 1 === s.status ? ' now' : '')}>
            <span className="dot" /><b>{n}</b><small>{ev ? fmt(ev.created_at) : ''}</small>
          </div>
        );
      })}
    </div>
  );
}