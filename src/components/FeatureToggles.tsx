import { features } from '@/features/registry';
import {
  type Feature,
  type FeatureGroup,
  featureGroups,
  readChoice,
  readEnabled,
  readMultiChoice,
} from '@/lib/features';
import { GroupIcon } from './GroupIcon';
import type { SyncSettings } from './useSyncSettings';

interface FeatureTogglesProps {
  settings: SyncSettings;
  compact?: boolean;
  /** Group to float to the top (e.g. matching the active tab's site in the popup). */
  priorityGroup?: FeatureGroup;
  /** Optional single group filter (used by Options category tabs). */
  activeGroup?: FeatureGroup;
  /** Optional text query filtering features by name, description, group or service. */
  query?: string;
  /** Visually dims the list when all features are paused on the active tab. */
  dimmed?: boolean;
  /** Opens the full settings page (e.g. from a compact multi-choice summary pill). */
  onOpenSettings?: () => void;
}

/**
 * One on/off switch per registered feature, in a card per group, kept in sync with storage.
 * `compact` (the popup) shows descriptions only on hover and to screen readers.
 */
export function FeatureToggles({
  settings,
  compact = false,
  priorityGroup,
  activeGroup,
  query = '',
  dimmed = false,
  onOpenSettings,
}: FeatureTogglesProps) {
  const orderedGroups = priorityGroup
    ? [priorityGroup, ...featureGroups.filter((g) => g !== priorityGroup)]
    : [...featureGroups];
  const groups = activeGroup ? orderedGroups.filter((g) => g === activeGroup) : orderedGroups;
  const needle = query.trim().toLowerCase();
  const matches = (feature: Feature) => {
    if (!needle) return true;
    return [
      feature.name,
      feature.description,
      feature.group,
      feature.externalService?.name ?? '',
      ...Object.values(feature.multiChoice?.options ?? {}),
    ].some((text) => text.toLowerCase().includes(needle));
  };

  const sections = groups
    .map((group) => ({
      group,
      inGroup: features.filter((feature) => feature.group === group && matches(feature)),
    }))
    .filter(({ inGroup }) => inGroup.length > 0);

  if (sections.length === 0) {
    return (
      <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-neutral-500 shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:text-neutral-400 dark:ring-white/10">
        No features match &ldquo;{query.trim()}&rdquo;.
      </p>
    );
  }

  return (
    <div
      className={`${compact ? 'space-y-2.5' : 'space-y-6'} transition-opacity ${dimmed ? 'opacity-60' : ''}`}
    >
      {sections.map(({ group, inGroup }) => {
        const headingId = `group-${group.toLowerCase().replaceAll(' ', '-')}`;
        const enabledCount = inGroup.filter((feature) =>
          settings.snapshot ? readEnabled(settings.snapshot, feature) : feature.enabledByDefault,
        ).length;
        const isPriority = compact && group === priorityGroup;

        return (
          <section key={group} aria-labelledby={headingId}>
            <div className="mb-1 flex items-center gap-1.5 px-2.5 text-neutral-500 dark:text-neutral-400">
              <GroupIcon group={group} className="size-3.5 shrink-0 opacity-75" />
              <h2 id={headingId} className="text-[11px] font-semibold uppercase tracking-wider">
                {group}
              </h2>
              {isPriority && (
                <span className="rounded-full bg-blue-600/10 px-1.5 py-px text-[10px] font-semibold text-blue-600 dark:bg-blue-400/15 dark:text-blue-300">
                  This site
                </span>
              )}
              <span className="ml-auto text-[11px] font-medium tabular-nums opacity-75">
                {enabledCount}/{inGroup.length}
              </span>
            </div>
            <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 dark:divide-white/5 dark:bg-neutral-900 dark:ring-white/10">
              {inGroup.map((feature) => (
                <FeatureToggle
                  key={feature.id}
                  feature={feature}
                  compact={compact}
                  settings={settings}
                  onOpenSettings={onOpenSettings}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// A sliding switch drawn on the checkbox itself (pseudo element knob), so it stays a native input.
const switchClass =
  'relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-neutral-300 transition-colors duration-150 ' +
  'before:absolute before:top-0.5 before:left-0.5 before:size-4 before:rounded-full before:bg-white before:shadow-sm ' +
  'before:transition-transform before:duration-150 checked:bg-blue-600 checked:before:translate-x-4 ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ' +
  'disabled:cursor-default disabled:opacity-50 motion-reduce:transition-none motion-reduce:before:transition-none ' +
  'dark:bg-neutral-700 dark:checked:bg-blue-500';

function FeatureToggle({
  feature,
  compact,
  settings,
  onOpenSettings,
}: {
  feature: Feature;
  compact: boolean;
  settings: SyncSettings;
  onOpenSettings?: () => void;
}) {
  const loaded = settings.snapshot !== undefined;
  const checked = settings.snapshot
    ? readEnabled(settings.snapshot, feature)
    : feature.enabledByDefault;
  const inputId = `feature-${feature.id}`;
  const selectedMulti = feature.multiChoice
    ? settings.snapshot
      ? readMultiChoice(settings.snapshot, feature)
      : [...feature.multiChoice.defaults]
    : undefined;
  const totalMulti = feature.multiChoice ? Object.keys(feature.multiChoice.options).length : 0;

  return (
    <li
      className={`transition-colors hover:bg-neutral-50/80 dark:hover:bg-white/[0.025] ${
        compact ? 'px-3 py-1.5' : 'px-4 py-3.5'
      }`}
      title={compact ? feature.description : undefined}
    >
      <div className="flex items-center gap-2.5">
        <div className="mr-auto min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <label htmlFor={inputId} className="cursor-pointer text-[13px] font-medium sm:text-sm">
              {feature.name}
            </label>
            {!compact && feature.externalService && (
              <span
                title={feature.externalService.detail}
                className="rounded-full bg-amber-100/80 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-400/15 dark:text-amber-200"
              >
                Uses {feature.externalService.name}
              </span>
            )}
          </div>
          <p
            id={`${inputId}-description`}
            className={
              compact
                ? 'sr-only'
                : 'mt-0.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400'
            }
          >
            {feature.description}
          </p>
        </div>
        {compact && feature.multiChoice && selectedMulti && checked && (
          <button
            type="button"
            title={`${selectedMulti.length} of ${totalMulti} categories active. Click to customize in settings.`}
            onClick={onOpenSettings}
            className={`shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
              selectedMulti.length === 0
                ? 'bg-amber-100 text-amber-800 hover:bg-amber-200/80 dark:bg-amber-400/20 dark:text-amber-200'
                : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/80 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'
            }`}
          >
            {selectedMulti.length === 0 ? '0 active' : `${selectedMulti.length}/${totalMulti}`}
          </button>
        )}
        {feature.choice && (
          <FeatureChoice
            feature={feature}
            choice={feature.choice}
            settings={settings}
            disabled={!loaded || !checked}
          />
        )}
        <input
          id={inputId}
          type="checkbox"
          role="switch"
          className={switchClass}
          checked={checked}
          aria-checked={checked}
          disabled={!loaded}
          aria-describedby={`${inputId}-description`}
          onChange={(event) => settings.setEnabled(feature, event.target.checked)}
        />
      </div>
      {!compact && feature.multiChoice && (
        <FeatureMultiChoice
          feature={feature}
          multiChoice={feature.multiChoice}
          settings={settings}
          disabled={!loaded || !checked}
          featureEnabled={checked}
        />
      )}
    </li>
  );
}

function FeatureChoice({
  feature,
  choice,
  settings,
  disabled,
}: {
  feature: Feature;
  choice: NonNullable<Feature['choice']>;
  settings: SyncSettings;
  disabled: boolean;
}) {
  const value = settings.snapshot ? readChoice(settings.snapshot, feature) : choice.default;

  return (
    <select
      aria-label={choice.label}
      className="shrink-0 cursor-pointer rounded-lg bg-neutral-100 py-0.5 pr-1 pl-2 text-xs font-medium ring-1 ring-black/5 transition-colors hover:bg-neutral-200/70 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-default disabled:opacity-50 dark:bg-neutral-800 dark:ring-white/10 dark:hover:bg-neutral-700"
      value={value}
      disabled={disabled}
      onChange={(event) => settings.setChoice(feature, event.target.value)}
    >
      {Object.entries(choice.options).map(([option, label]) => (
        <option key={option} value={option}>
          {label}
        </option>
      ))}
    </select>
  );
}

function FeatureMultiChoice({
  feature,
  multiChoice,
  settings,
  disabled,
  featureEnabled,
}: {
  feature: Feature;
  multiChoice: NonNullable<Feature['multiChoice']>;
  settings: SyncSettings;
  disabled: boolean;
  featureEnabled: boolean;
}) {
  const selected = settings.snapshot
    ? readMultiChoice(settings.snapshot, feature)
    : [...multiChoice.defaults];

  const toggle = (option: string, checked: boolean) => {
    const next = checked
      ? [...new Set([...selected, option])]
      : selected.filter((item) => item !== option);
    settings.setMultiChoice(feature, next);
  };

  return (
    <fieldset
      disabled={disabled}
      className="mt-3 flex flex-wrap items-center gap-1.5 disabled:opacity-50"
    >
      <legend className="mb-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
        {multiChoice.label}
      </legend>
      {Object.entries(multiChoice.options).map(([option, label]) => {
        const isChecked = selected.includes(option);
        return (
          <label
            key={option}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ring-1 transition-colors ${
              isChecked
                ? 'bg-blue-600/10 text-blue-700 ring-blue-600/25 dark:bg-blue-400/15 dark:text-blue-200 dark:ring-blue-400/30'
                : 'bg-neutral-100/80 text-neutral-600 ring-black/5 hover:bg-neutral-200/70 dark:bg-neutral-800 dark:text-neutral-300 dark:ring-white/10 dark:hover:bg-neutral-700'
            }`}
          >
            <input
              type="checkbox"
              className="size-3.5 accent-blue-600 focus-visible:outline-2 focus-visible:outline-blue-500"
              checked={isChecked}
              onChange={(event) => toggle(option, event.target.checked)}
            />
            {label}
          </label>
        );
      })}
      {featureEnabled && selected.length === 0 && (
        <p className="mt-1 w-full text-xs font-medium text-amber-700 dark:text-amber-300">
          No categories selected: pick at least one above so segments get skipped.
        </p>
      )}
    </fieldset>
  );
}
