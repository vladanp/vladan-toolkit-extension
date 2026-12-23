import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FeatureToggles } from '@/components/FeatureToggles';
import { GroupIcon, SearchIcon } from '@/components/GroupIcon';
import { PausedSitesManager } from '@/components/PausedSitesManager';
import { SettingsBackup } from '@/components/SettingsBackup';
import { useSyncSettings } from '@/components/useSyncSettings';
import { features } from '@/features/registry';
import { type FeatureGroup, featureGroups, readEnabled, readPausedSites } from '@/lib/features';
import '@/assets/global.css';

function OptionsApp() {
  const settings = useSyncSettings();
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<FeatureGroup>();
  const searchRef = useRef<HTMLInputElement>(null);

  const sites = settings.snapshot ? readPausedSites(settings.snapshot) : undefined;
  const enabledCount = features.filter((feature) =>
    settings.snapshot ? readEnabled(settings.snapshot, feature) : feature.enabledByDefault,
  ).length;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const target = event.target as HTMLElement | null;
        if (target?.closest('input, textarea, select, [contenteditable]')) return;
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === 'Escape' && document.activeElement === searchRef.current) {
        setQuery('');
        searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main className="mx-auto max-w-2xl px-6 py-10 font-sans">
      <header className="mb-6 flex flex-wrap items-center gap-4">
        <img src="/icon/96.png" alt="" className="size-12 rounded-2xl shadow-sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Vladan Toolkit settings</h1>
            <span className="rounded-full bg-neutral-200/80 px-2 py-0.5 text-xs font-medium text-neutral-600 dark:bg-white/10 dark:text-neutral-300">
              {`v${browser.runtime.getManifest().version}`}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">
            Turn features on or off. Changes apply immediately, also on open tabs.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium">
          <span className="rounded-full bg-blue-600/10 px-2.5 py-1 tabular-nums text-blue-700 dark:bg-blue-400/15 dark:text-blue-300">
            {enabledCount} of {features.length} on
          </span>
          {sites && sites.length > 0 && (
            <span className="rounded-full bg-amber-100/90 px-2.5 py-1 tabular-nums text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
              {sites.length} paused
            </span>
          )}
        </div>
      </header>

      <div className="sticky top-0 z-10 -mx-2 mb-6 bg-neutral-100/90 px-2 py-2.5 backdrop-blur-md dark:bg-neutral-950/90">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" />
          <input
            ref={searchRef}
            type="search"
            aria-label="Filter features"
            placeholder="Filter features..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-2xl bg-white py-2.5 pr-10 pl-10 text-sm shadow-sm ring-1 ring-black/5 placeholder:text-neutral-400 focus-visible:outline-2 focus-visible:outline-blue-500 dark:bg-neutral-900 dark:ring-white/10 dark:placeholder:text-neutral-500"
          />
          {!query && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 font-sans text-[11px] font-medium text-neutral-400 dark:border-white/10 dark:bg-neutral-800 dark:text-neutral-500"
            >
              /
            </span>
          )}
        </div>
        <div
          role="tablist"
          aria-label="Feature groups"
          className="mt-2.5 flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGroup === undefined}
            onClick={() => setActiveGroup(undefined)}
            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-500 ${
              activeGroup === undefined
                ? 'bg-blue-600 text-white shadow-xs dark:bg-blue-500'
                : 'bg-white text-neutral-600 ring-1 ring-black/5 hover:bg-neutral-200/60 dark:bg-neutral-900 dark:text-neutral-300 dark:ring-white/10 dark:hover:bg-neutral-800'
            }`}
          >
            All
          </button>
          {featureGroups.map((group) => {
            const selected = activeGroup === group;
            return (
              <button
                key={group}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveGroup(selected ? undefined : group)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-500 ${
                  selected
                    ? 'bg-blue-600 text-white shadow-xs dark:bg-blue-500'
                    : 'bg-white text-neutral-600 ring-1 ring-black/5 hover:bg-neutral-200/60 dark:bg-neutral-900 dark:text-neutral-300 dark:ring-white/10 dark:hover:bg-neutral-800'
                }`}
              >
                <GroupIcon group={group} className="size-3.5" />
                {group}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-8">
        <FeatureToggles settings={settings} query={query} activeGroup={activeGroup} />
        <PausedSitesManager sites={sites} onChange={settings.setPausedSites} />
        <SettingsBackup settings={settings} />
      </div>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Options root element not found');

createRoot(root).render(
  <StrictMode>
    <OptionsApp />
  </StrictMode>,
);
