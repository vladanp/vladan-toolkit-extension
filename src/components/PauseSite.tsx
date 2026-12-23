interface PauseSiteProps {
  host: string | undefined;
  sites: string[] | undefined;
  onChange(sites: string[]): void;
}

/** Popup button that turns every feature off (or back on) for the site in the current tab. */
export function PauseSite({ host, sites, onChange }: PauseSiteProps) {
  if (!host || !sites) return null; // Not a web page (e.g. a new tab or chrome:// page).
  const paused = sites.includes(host);
  return (
    <div
      className={`mb-2 flex shrink-0 items-center gap-2 rounded-xl px-3 py-1.5 text-sm ring-1 transition-colors ${
        paused
          ? 'bg-amber-50 text-amber-900 ring-amber-300/60 dark:bg-amber-400/15 dark:text-amber-200 dark:ring-amber-400/25'
          : 'bg-white/80 ring-black/5 dark:bg-white/5 dark:ring-white/10'
      }`}
    >
      <span
        aria-hidden="true"
        className={`size-2 shrink-0 rounded-full ${
          paused
            ? 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.6)]'
            : 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]'
        }`}
      />
      <span className="mr-auto min-w-0 truncate text-xs font-medium" title={host}>
        {paused ? `Paused on ${host}` : host}
      </span>
      <button
        type="button"
        className={`shrink-0 cursor-pointer rounded-lg px-2 py-0.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-blue-500 ${
          paused
            ? 'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300'
            : 'text-blue-600 hover:bg-blue-600/10 dark:text-blue-400 dark:hover:bg-blue-400/10'
        }`}
        onClick={() => {
          const next = paused ? sites.filter((site) => site !== host) : [...sites, host];
          onChange(next);
        }}
      >
        {paused ? 'Resume' : 'Pause on this site'}
      </button>
    </div>
  );
}
