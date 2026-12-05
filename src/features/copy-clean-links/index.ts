import type { Feature } from '@/lib/features';

export const copyCleanLinks = {
  id: 'copy-clean-links',
  name: 'Copy clean links',
  description:
    'Strips tracking parameters when you copy a link via Share buttons, Ctrl+C or "Copy link address".',
  group: 'All websites',
  enabledByDefault: true,
} satisfies Feature;
