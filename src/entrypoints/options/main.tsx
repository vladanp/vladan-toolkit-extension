import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FeatureToggles } from '@/components/FeatureToggles';
import { PausedSitesManager } from '@/components/PausedSitesManager';
import { SettingsBackup } from '@/components/SettingsBackup';
import { useSyncSettings } from '@/components/useSyncSettings';
import { readPausedSites } from '@/lib/features';
import '@/assets/global.css';

function OptionsApp() {
  const settings = useSyncSettings();
  const [query, setQuery] = useState('');
  const sites = settings.snapshot ? readPausedSites(settings.snapshot) : undefined;

  return (
    <main className="mx-auto max-w-2xl px-6 py-10 font-sans">
      <header className="mb-6 flex items-center gap-4">
        <img src="/icon/96.png" alt="" className="size-12 rounded-2xl shadow-sm" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Vladan Toolkit settings</h1>
          <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">
            Turn features on or off. Changes apply immediately, also on open tabs.
          </p>
        </div>
      </header>
      <div className="mb-6">
        <input
          type="search"
          aria-label="Filter features"
          placeholder="Filter features..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="w-full rounded-2xl bg-white px-4 py-2.5 text-sm shadow-sm ring-1 ring-black/5 placeholder:text-neutral-400 focus-visible:outline-2 focus-visible:outline-blue-500 dark:bg-neutral-900 dark:ring-white/10 dark:placeholder:text-neutral-500"
        />
      </div>
      <div className="space-y-8">
        <FeatureToggles settings={settings} query={query} />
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
