// small shared pieces
export const Empty = ({ icon = '✨', title, text, children }) => (
  <div className="card mx-auto flex max-w-md flex-col items-center gap-2 py-10 text-center">
    <div className="animate-float text-5xl">{icon}</div>
    <h3 className="font-display text-xl font-bold text-plum-800">{title}</h3>
    {text && <p className="muted">{text}</p>}
    {children}
  </div>
);

export const Loading = () => (
  <div className="page flex justify-center">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-plum-200 border-t-plum-600" />
  </div>
);

export const Grid = ({ children }) => (
  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{children}</div>
);

export const Stars = ({ v, set }) => (
  <span className="inline-flex">
    {[1, 2, 3, 4, 5].map(n => (
      <button key={n} type="button" disabled={!set} onClick={() => set && set(n)}
        className={'text-xl leading-none ' + (n <= v ? 'text-amber-400' : 'text-plum-200') + (set ? ' cursor-pointer transition hover:scale-125' : ' cursor-default')}>★</button>
    ))}
  </span>
);

// layout used by the Admin and Seller panels (sidebar on desktop, tab row on phones)
export const Panel = ({ title, tabs, tab, setTab, children }) => (
  <div className="wrap flex flex-col gap-6 py-6 lg:flex-row">
    <aside className="shrink-0 lg:w-56">
      <div className="card flex gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible">
        <p className="hidden px-3 py-2 font-display text-lg font-bold text-plum-800 lg:block">{title}</p>
        {tabs.map(([k, l, icon]) => (
          <button key={k} onClick={() => setTab(k)}
            className={'flex items-center gap-2 whitespace-nowrap rounded-2xl px-3 py-2 text-sm font-medium transition ' + (tab === k ? 'bg-gradient-to-r from-plum-700 to-plum-500 text-white shadow' : 'text-plum-700 hover:bg-plum-50')}>
            <span>{icon}</span>{l}
          </button>
        ))}
      </div>
    </aside>
    <section className="min-w-0 flex-1">{children}</section>
  </div>
);