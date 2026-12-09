export const STAGES = ['Placed', 'Confirmed', 'Packed', 'Courier', 'In Transit', 'Out for Delivery', 'Delivered'];
const fmt = d => new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Timeline({ s }) {
  return (
    <ol className="my-3">
      {STAGES.map((n, i) => {
        const ev = s.events.find(e => e.stage === i + 1);
        const now = i + 1 === s.status;
        return (
          <li key={n} className="relative flex gap-3 pb-4 last:pb-0">
            {i < STAGES.length - 1 && <span className={'absolute bottom-0 left-[9px] top-5 w-0.5 ' + (s.status > i + 1 ? 'bg-emerald-400' : 'bg-plum-100')} />}
            <span className={'relative z-10 mt-0.5 h-5 w-5 shrink-0 rounded-full border-2 ' + (now ? 'border-amber-400 bg-amber-300 ring-4 ring-amber-200/60' : ev ? 'border-emerald-500 bg-emerald-500' : 'border-plum-200 bg-white')} />
            <div className="flex flex-1 items-baseline justify-between gap-2">
              <span className={'text-sm ' + (ev ? 'font-semibold text-plum-900' : 'text-plum-300')}>{n}</span>
              <span className="text-xs text-plum-400">{ev ? fmt(ev.created_at) : ''}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}