import { type FormEvent, useState } from 'react';
import { normalizeHost } from '@/lib/features';

interface PausedSitesManagerProps {
  sites: string[] | undefined;
  onChange(sites: string[]): void;
}

/** Settings card for viewing, adding and resuming sites paused from the popup. */
export function PausedSitesManager({ sites, onChange }: PausedSitesManagerProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string>();
  const list = sites ?? [];

  const addSite = (event: FormEvent) => {
    event.preventDefault();
    const host = normalizeHost(input);
    if (!host) {
      setError('Enter a valid website address, such as example.com.');
      return;
    }
    setError(undefined);
    setInput('');
    if (!list.includes(host)) onChange([...list, host]);
  };

  return (
    <section aria-labelledby="heading-paused-sites">
      <div className="mb-1 flex items-center justify-between px-3">
        <h2
          id="heading-paused-sites"
          className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
        >
          Paused sites
        </h2>
        {list.length > 1 && (
          <button
            type="button"
            className="text-xs font-medium text-blue-600 hover:underline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-blue-400"
            onClick={() => onChange([])}
          >
            Resume all
          </button>
        )}
      </div>
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10">
        <form onSubmit={addSite} className="flex gap-2 p-3">
          <input
            type="text"
            aria-label="Add site to pause"
            placeholder="example.com"
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              if (error) setError(undefined);
            }}
            className="min-w-0 flex-1 rounded-xl bg-neutral-100 px-3 py-1.5 text-sm placeholder:text-neutral-400 focus-visible:outline-2 focus-visible:outline-blue-500 dark:bg-neutral-800 dark:placeholder:text-neutral-500"
          />
          <button
            type="submit"
            disabled={sites === undefined}
            className="shrink-0 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400"
          >
            Pause site
          </button>
        </form>
        {error && (
          <p role="alert" className="px-4 pb-2 text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {list.length === 0 ? (
          <p className="border-t border-neutral-100 px-4 py-3 text-xs text-neutral-500 dark:border-white/5 dark:text-neutral-400">
            No paused sites. Every enabled feature runs on all matching websites.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-100 border-t border-neutral-100 dark:divide-white/5 dark:border-white/5">
            {list.map((site) => (
              <li key={site} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="mr-auto truncate font-medium">{site}</span>
                <button
                  type="button"
                  aria-label={`Resume ${site}`}
                  className="shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold text-blue-600 transition-colors hover:bg-blue-600/10 focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-blue-400 dark:hover:bg-blue-400/10"
                  onClick={() => onChange(list.filter((item) => item !== site))}
                >
                  Resume
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
