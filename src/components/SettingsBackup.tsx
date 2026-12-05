import { type ChangeEvent, useRef, useState } from 'react';
import { features } from '@/features/registry';
import {
  choiceKey,
  enabledKey,
  multiChoiceKey,
  normalizeHost,
  pausedSitesKey,
  readChoice,
  readEnabled,
  readMultiChoice,
  readPausedSites,
} from '@/lib/features';
import type { SyncSettings } from './useSyncSettings';

interface SettingsExport {
  version: 1;
  features: Record<string, { enabled: boolean; choice?: string; choices?: string[] }>;
  pausedSites: string[];
}

/** Settings card for exporting, importing and resetting all synced extension preferences. */
export function SettingsBackup({ settings }: { settings: SyncSettings }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string }>();

  const loaded = settings.snapshot !== undefined;

  const exportSettings = () => {
    if (!settings.snapshot) return;
    const payload: SettingsExport = {
      version: 1,
      features: Object.fromEntries(
        features.map((feature) => [
          feature.id,
          {
            enabled: readEnabled(settings.snapshot as Record<string, unknown>, feature),
            ...(feature.choice && {
              choice: readChoice(settings.snapshot as Record<string, unknown>, feature),
            }),
            ...(feature.multiChoice && {
              choices: readMultiChoice(settings.snapshot as Record<string, unknown>, feature),
            }),
          },
        ]),
      ),
      pausedSites: readPausedSites(settings.snapshot),
    };
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vladan-toolkit-settings.json';
    link.click();
    URL.revokeObjectURL(url);
    setStatus({ kind: 'ok', text: 'Settings exported.' });
  };

  const importSettings = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Partial<SettingsExport>;
      if (!parsed || typeof parsed !== 'object' || typeof parsed.features !== 'object') {
        throw new Error('Invalid format');
      }
      const importedFeatures = parsed.features as Record<
        string,
        { enabled?: unknown; choice?: unknown; choices?: unknown }
      >;
      const updates: Record<string, unknown> = {};
      for (const feature of features) {
        const entry = importedFeatures[feature.id];
        if (!entry || typeof entry !== 'object') continue;
        if (typeof entry.enabled === 'boolean') updates[enabledKey(feature.id)] = entry.enabled;
        if (
          feature.choice &&
          typeof entry.choice === 'string' &&
          Object.hasOwn(feature.choice.options, entry.choice)
        ) {
          updates[choiceKey(feature.id)] = entry.choice;
        }
        if (feature.multiChoice && Array.isArray(entry.choices)) {
          const valid = entry.choices.filter(
            (item): item is string =>
              typeof item === 'string' && Object.hasOwn(feature.multiChoice?.options ?? {}, item),
          );
          updates[multiChoiceKey(feature.id)] = [...new Set(valid)];
        }
      }
      if (Array.isArray(parsed.pausedSites)) {
        updates[pausedSitesKey] = [
          ...new Set(
            parsed.pausedSites
              .filter((item): item is string => typeof item === 'string')
              .map(normalizeHost)
              .filter((host): host is string => host !== undefined),
          ),
        ];
      }
      settings.setMany(updates);
      setStatus({ kind: 'ok', text: 'Settings imported.' });
    } catch {
      setStatus({ kind: 'error', text: "Couldn't read that file. Pick an exported JSON backup." });
    }
  };

  const resetDefaults = () => {
    const updates: Record<string, unknown> = { [pausedSitesKey]: [] };
    for (const feature of features) {
      updates[enabledKey(feature.id)] = feature.enabledByDefault;
      if (feature.choice) updates[choiceKey(feature.id)] = feature.choice.default;
      if (feature.multiChoice)
        updates[multiChoiceKey(feature.id)] = [...feature.multiChoice.defaults];
    }
    settings.setMany(updates);
    setConfirmReset(false);
    setStatus({ kind: 'ok', text: 'All settings reset to defaults.' });
  };

  const buttonClass =
    'rounded-xl bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700';

  return (
    <section aria-labelledby="heading-backup">
      <h2
        id="heading-backup"
        className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
      >
        Backup and reset
      </h2>
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={!loaded} className={buttonClass} onClick={exportSettings}>
            Export settings
          </button>
          <button
            type="button"
            disabled={!loaded}
            className={buttonClass}
            onClick={() => fileInput.current?.click()}
          >
            Import settings
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            aria-label="Import settings file"
            className="hidden"
            onChange={importSettings}
          />
          <div className="ml-auto flex items-center gap-2">
            {confirmReset ? (
              <>
                <button
                  type="button"
                  className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-red-500"
                  onClick={resetDefaults}
                >
                  Confirm reset
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!loaded}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-600/10 focus-visible:outline-2 focus-visible:outline-red-500 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-400/10"
                onClick={() => setConfirmReset(true)}
              >
                Reset to defaults
              </button>
            )}
          </div>
        </div>
        {status && (
          <p
            role="status"
            className={`mt-2 text-xs ${
              status.kind === 'error'
                ? 'text-red-600 dark:text-red-400'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            {status.text}
          </p>
        )}
      </div>
    </section>
  );
}
