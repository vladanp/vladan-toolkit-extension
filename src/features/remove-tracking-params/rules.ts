// Imported by wxt.config.ts at build time: keep imports type only.
import type { Rule, Ruleset } from '@/lib/rulesets';

/**
 * Query parameters that only identify where a click came from. Exact names (case sensitive);
 * nothing a site needs to work.
 */
export const trackingParams = [
  // Campaign tags (Google Analytics and everyone copying it)
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_name',
  'utm_cid',
  'utm_reader',
  'utm_referrer',
  'utm_social',
  'utm_social-type',
  'utm_brand',
  'utm_place',
  'utm_pubreferrer',
  'utm_swu',
  'utm_viz_id',
  'utm_source_platform',
  'utm_creative_format',
  'utm_marketing_tactic',
  // Matomo / Piwik campaign tags
  'mtm_source',
  'mtm_medium',
  'mtm_campaign',
  'mtm_kwd',
  'mtm_content',
  'mtm_cid',
  'mtm_group',
  'mtm_placement',
  'pk_source',
  'pk_medium',
  'pk_campaign',
  'pk_kwd',
  'pk_content',
  'pk_cid',
  // Ad click ids
  'gclid',
  'gclsrc',
  'dclid',
  'gbraid',
  'wbraid',
  'gad_source',
  'gad_campaignid',
  '_gl',
  'fbclid',
  'msclkid',
  'twclid',
  'ttclid',
  'li_fat_id',
  'igshid',
  'igsh',
  'yclid',
  'ysclid',
  'epik',
  'srsltid',
  'rb_clickid',
  'wickedid',
  'irclickid',
  'rdt_cid',
  // HubSpot Ads & Adobe campaign tracking
  'hsa_acc',
  'hsa_cam',
  'hsa_grp',
  'hsa_ad',
  'hsa_src',
  'hsa_net',
  'hsa_ver',
  'hsa_la',
  'hsa_ol',
  'hsa_kw',
  'hsa_mt',
  'hsa_tgt',
  's_kwcid',
  // Email and marketing automation
  'mc_cid',
  'mc_eid',
  '_hsenc',
  '_hsmi',
  '__hssc',
  '__hstc',
  '__hsfp',
  'hsCtaTracking',
  'mkt_tok',
  'vero_conv',
  'vero_id',
  'oly_anon_id',
  'oly_enc_id',
  '_kx',
  'ml_subscriber',
  'ml_subscriber_hash',
  'sfmc_id',
  'sfmc_activityid',
  '_bhlid',
  'ck_subscriber_id',
  'sc_cid',
  's_cid',
  '_openstat',
  'guccounter',
  'guce_referrer',
  'guce_referrer_sig',
  // Share link referrers
  'ref_src',
  'ref_url',
];

/** Parameters that are tracking only on specific sites (elsewhere the same name can mean something). */
export const siteTrackingParams: { domains: string[]; params: string[] }[] = [
  // Share links: "?si=…" identifies who shared; "pp" and "feature" track YouTube navigation.
  { domains: ['youtube.com', 'youtu.be'], params: ['si', 'pp', 'feature'] },
  { domains: ['open.spotify.com'], params: ['si'] },
  { domains: ['x.com', 'twitter.com'], params: ['s', 't'] },
  { domains: ['tiktok.com'], params: ['_r', '_t', 'is_from_webapp', 'sender_device'] },
  { domains: ['reddit.com'], params: ['share_id', 'rdid'] },
  {
    domains: [
      'amazon.com',
      'amazon.co.uk',
      'amazon.de',
      'amazon.fr',
      'amazon.it',
      'amazon.es',
      'amazon.ca',
      'amazon.co.jp',
    ],
    params: [
      'tag',
      'psc',
      'pd_rd_w',
      'pd_rd_r',
      'pd_rd_wg',
      'pf_rd_p',
      'pf_rd_r',
      'qid',
      'sr',
      'dib',
      'dib_tag',
      'sp_csd',
      'content-id',
      'ref_',
    ],
  },
  {
    domains: ['linkedin.com'],
    params: ['trk', 'trkEmail', 'lipi', 'licu', 'midToken', 'midSig', 'rcm'],
  },
  {
    domains: ['facebook.com', 'instagram.com', 'threads.net', 'threads.com'],
    params: ['mibextid', 'rdid', 'share_url', 'eav', 'paipv'],
  },
];

// One global rule + one higher priority rule per site group: Chrome's queryTransform.removeParams
// is a no-op when none of the parameters are present (exact, case sensitive match), so every URL
// needs at most one redirect without duplicating the full parameter list per parameter.
const rules: Rule[] = [
  {
    id: 1,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: { transform: { queryTransform: { removeParams: trackingParams } } },
    },
    condition: {
      urlFilter: '?',
      resourceTypes: ['main_frame', 'sub_frame'],
    },
  },
  ...siteTrackingParams.map(
    (site, index): Rule => ({
      id: index + 2,
      priority: 2,
      action: {
        type: 'redirect',
        redirect: {
          transform: { queryTransform: { removeParams: [...trackingParams, ...site.params] } },
        },
      },
      condition: {
        urlFilter: '?',
        requestDomains: site.domains,
        resourceTypes: ['main_frame', 'sub_frame'],
      },
    }),
  ),
];

export const trackingParamsRuleset: Ruleset = { id: 'remove-tracking-params', rules };
