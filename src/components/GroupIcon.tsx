import type { FeatureGroup } from '@/lib/features';

/** Crisp 14px inline SVG icon for each feature group (no external icon library needed). */
export function GroupIcon({
  group,
  className = 'size-3.5',
}: {
  group: FeatureGroup;
  className?: string;
}) {
  switch (group) {
    case 'YouTube':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M14.7 4.6a1.9 1.9 0 0 0-1.3-1.3C12.2 3 8 3 8 3s-4.2 0-5.4.3a1.9 1.9 0 0 0-1.3 1.3C1 5.8 1 8 1 8s0 2.2.3 3.4a1.9 1.9 0 0 0 1.3 1.3C3.8 13 8 13 8 13s4.2 0 5.4-.3a1.9 1.9 0 0 0 1.3-1.3C15 10.2 15 8 15 8s0-2.2-.3-3.4ZM6.6 10.1V5.9L10.3 8l-3.7 2.1Z" />
        </svg>
      );
    case 'Reddit':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm3.7 7.6a1.1 1.1 0 0 1-.5.9c0 .1 0 .3 0 .4 0 1.4-1.4 2.5-3.2 2.5s-3.2-1.1-3.2-2.5c0-.1 0-.3 0-.4a1.1 1.1 0 1 1 1.2-1.8 4.4 4.4 0 0 1 2-.5l.4-2.1 1.6.3a.8.8 0 1 1-.1.6l-1.1-.2-.3 1.5a4.4 4.4 0 0 1 2 .5 1.1 1.1 0 0 1 1.2 1.3ZM6.5 9.4a.6.6 0 1 0 0 1.2.6.6 0 0 0 0-1.2Zm3 0a.6.6 0 1 0 0 1.2.6.6 0 0 0 0-1.2Zm-2.8 2.1a2.6 2.6 0 0 0 2.6 0 .3.3 0 1 0-.3-.5 2 2 0 0 1-2 0 .3.3 0 1 0-.3.5Z" />
        </svg>
      );
    case 'LinkedIn':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M3.2 2A1.2 1.2 0 1 0 3.2 4.4 1.2 1.2 0 0 0 3.2 2ZM2.1 5.6h2.2V13H2.1V5.6Zm3.8 0H8v1h.1c.3-.6 1.1-1.2 2.2-1.2 2.3 0 2.7 1.5 2.7 3.5V13h-2.2V9.3c0-.9 0-2-1.2-2s-1.4 1-1.4 2V13H5.9V5.6Z" />
        </svg>
      );
    case 'Popups':
      return (
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect x="2" y="3" width="12" height="10" rx="2" />
          <path d="M2 6.5h12M10 9.5l-2 2m0-2 2 2" />
        </svg>
      );
    case 'All websites':
      return (
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <circle cx="8" cy="8" r="6" />
          <path d="M2.5 8h11M8 2a9 9 0 0 1 0 12M8 2a9 9 0 0 0 0 12" />
        </svg>
      );
  }
}

export function SearchIcon({ className = 'size-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" />
    </svg>
  );
}
