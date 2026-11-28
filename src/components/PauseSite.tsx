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
      className={`mb-2 flex shrink-0 items-center gap-2 rounded-xl px-3 py-1.5 text-sm ${
        paused
          ? 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200'
          : 'bg-neutral-200/60 dark:bg-white/5'
      }`}
    >
      <span className="mr-auto min-w-0 truncate" title={host}>
        {paused ? `Paused on ${host}` : host}
      </span>
      <button
        type="button"
        className="shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold text-blue-600 transition-colors hover:bg-blue-600/10 focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-blue-400 dark:hover:bg-blue-400/10"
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
