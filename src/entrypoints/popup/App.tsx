import { useEffect, useState } from 'react';
import { FeatureToggles } from '@/components/FeatureToggles';
import { SearchIcon } from '@/components/GroupIcon';
import { PauseSite } from '@/components/PauseSite';
import { useSyncSettings } from '@/components/useSyncSettings';
import { features } from '@/features/registry';
import { groupForHost, readEnabled, readPausedSites } from '@/lib/features';

export default function App() {
  const settings = useSyncSettings();
  const [host, setHost] = useState<string>();
  const [query, setQuery] = useState('');

  useEffect(() => {
    browser.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      const url = URL.parse(tab?.url ?? '');
      if (url?.protocol === 'https:' || url?.protocol === 'http:') setHost(url.hostname);
    });
  }, []);

  const sites = settings.snapshot ? readPausedSites(settings.snapshot) : undefined;
  const paused = Boolean(host && sites?.includes(host));
  const enabledCount = features.filter((feature) =>
    settings.snapshot ? readEnabled(settings.snapshot, feature) : feature.enabledByDefault,
  ).length;
  const openSettings = () => {
    void browser.runtime.openOptionsPage();
  };

  return (
    // Chrome caps popups at 600px tall: the switches scroll between a fixed header and footer.
    <main className="flex max-h-[600px] w-[22rem] flex-col p-3 font-sans">
      <header className="mb-2 flex shrink-0 items-center gap-2 px-1">
        <img src="/icon/48.png" alt="" className="size-7 rounded-lg shadow-sm" />
        <h1 className="text-base font-semibold tracking-tight">Vladan Toolkit</h1>
        <span className="ml-auto rounded-full bg-blue-600/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-blue-700 dark:bg-blue-400/15 dark:text-blue-300">
          {enabledCount}/{features.length}
        </span>
        <span
          data-testid="version"
          className="rounded-full bg-neutral-200/70 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-white/10 dark:text-neutral-300"
        >
          {`v${browser.runtime.getManifest().version}`}
        </span>
      </header>
      <PauseSite host={host} sites={sites} onChange={settings.setPausedSites} />
      <div className="relative mb-2 shrink-0">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" />
        <input
          type="search"
          aria-label="Filter features"
          placeholder="Search features..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="w-full rounded-xl bg-white py-1.5 pr-7 pl-8 text-xs shadow-xs ring-1 ring-black/5 placeholder:text-neutral-400 focus-visible:outline-2 focus-visible:outline-blue-500 dark:bg-neutral-900 dark:ring-white/10 dark:placeholder:text-neutral-500"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery('')}
            className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded px-1 text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
          >
            ×
          </button>
        )}
      </div>
      {/* Side padding keeps the cards' shadows and focus rings unclipped; `relative` keeps the
          screen reader only descriptions (absolutely positioned) inside the scroll area. */}
      <div className="relative -mx-3 min-h-0 overflow-y-auto px-3 pb-1 [scrollbar-width:thin]">
        <FeatureToggles
          compact
          settings={settings}
          priorityGroup={groupForHost(host)}
          query={query}
          dimmed={paused}
          onOpenSettings={openSettings}
        />
      </div>
      <div className="mt-2 shrink-0 border-t border-neutral-200/70 pt-2 dark:border-white/10">
        <button
          type="button"
          className="w-full cursor-pointer rounded-xl px-3 py-1.5 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-600/10 focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-blue-400 dark:hover:bg-blue-400/10"
          onClick={openSettings}
        >
          All settings →
        </button>
      </div>
    </main>
  );
}
