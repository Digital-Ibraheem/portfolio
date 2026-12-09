// Analytics: Umami (primary) + optional legacy GA4, with company enrichment
// (IP -> organization lookup) and Google internmatch attribution.
//
// - Umami is active in production builds when VITE_UMAMI_WEBSITE_ID is set.
// - GA4 stays active in parallel while VITE_GA_ID is set, so existing GA history
//   keeps accruing until you've exported it. Unset VITE_GA_ID to turn GA off;
//   data already in the GA property is not affected by removing the script.

type UmamiData = Record<string, string | number | boolean>;
type UmamiPayload = Record<string, unknown>;

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
    umami?: {
      track: {
        (): void;
        (event: string, data?: UmamiData): void;
        (fn: (props: UmamiPayload) => UmamiPayload): void;
      };
      identify: {
        (data: UmamiData): void;
        (id: string, data?: UmamiData): void;
      };
    };
  }
}

const UMAMI_ID = import.meta.env.VITE_UMAMI_WEBSITE_ID as string | undefined;
// Umami Cloud by default; set VITE_UMAMI_SRC to your instance's script URL if self-hosting.
const UMAMI_SRC = (import.meta.env.VITE_UMAMI_SRC as string | undefined) || 'https://cloud.umami.is/script.js';
const GA_ID = import.meta.env.VITE_GA_ID as string | undefined;

const ORG_CACHE_KEY = 'visitor_org_v1';
const SOURCE_CACHE_KEY = 'visitor_source_v1';

// Google's internal intern-matching tool. Recruiters/hosts clicking through from
// a candidate profile arrive with this referrer (origin-only under default policy).
const INTERNMATCH_RE = /(^|\.)internmatch\.googleplex\.com$/i;
const GOOGLEPLEX_RE = /(^|\.)googleplex\.com$/i;

type Source = { referrer: string; host: string; internmatch: boolean; googleplex: boolean };

// document.referrer only reflects the original landing, but we cache it per
// session anyway so a reload mid-session doesn't lose the attribution.
function getSource(): Source {
  try {
    const cached = sessionStorage.getItem(SOURCE_CACHE_KEY);
    if (cached) return JSON.parse(cached);
  } catch {}
  let host = '';
  try { host = document.referrer ? new URL(document.referrer).hostname : ''; } catch {}
  // Fallback for when googleplex strips the referrer: link to the site from the
  // internmatch profile as ?ref=internmatch (or utm_source=internmatch).
  const params = new URLSearchParams(location.search);
  const tagged = [params.get('ref'), params.get('utm_source')].some((v) => v?.toLowerCase() === 'internmatch');
  const src: Source = {
    referrer: document.referrer || '(direct)',
    host,
    internmatch: INTERNMATCH_RE.test(host) || tagged,
    googleplex: GOOGLEPLEX_RE.test(host),
  };
  try { sessionStorage.setItem(SOURCE_CACHE_KEY, JSON.stringify(src)); } catch {}
  return src;
}

const isBot = () =>
  navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent);

const notBot = import.meta.env.PROD && !isBot();
const umamiEnabled = Boolean(notBot && UMAMI_ID);
const gaEnabled = Boolean(notBot && GA_ID);
export const analyticsEnabled = umamiEnabled || gaEnabled;

// ---------------------------------------------------------------------------
// Umami: the script loads async, so calls are queued until it's ready.

let umamiQueue: Array<() => void> | null = [];

function umami(fn: (u: NonNullable<Window['umami']>) => void) {
  if (!umamiEnabled) return;
  if (window.umami) return fn(window.umami);
  umamiQueue?.push(() => window.umami && fn(window.umami));
}

function loadUmami() {
  const s = document.createElement('script');
  s.defer = true;
  s.src = UMAMI_SRC;
  s.dataset.websiteId = UMAMI_ID!;
  // SPA: page views are sent manually on route change (see trackPageView).
  s.dataset.autoTrack = 'false';
  s.onload = () => {
    const q = umamiQueue ?? [];
    umamiQueue = null;
    q.forEach((f) => f());
  };
  document.head.appendChild(s);
}

// ---------------------------------------------------------------------------
// Legacy GA4

function loadGA() {
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(s);

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, { send_page_view: false });
}

function ga(...args: unknown[]) {
  if (gaEnabled) window.gtag(...args);
}

// ---------------------------------------------------------------------------
// Org enrichment

type OrgInfo = {
  org: string;
  asn: string;
  city: string;
  region: string;
  country: string;
};

async function lookupOrg(): Promise<OrgInfo | null> {
  try {
    const cached = sessionStorage.getItem(ORG_CACHE_KEY);
    if (cached) return JSON.parse(cached);
  } catch {}

  // Primary: ipapi.co (free, ~1k req/day). Fallback: ipwho.is.
  const sources: Array<() => Promise<OrgInfo>> = [
    async () => {
      const r = await fetch('https://ipapi.co/json/');
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json();
      if (d.error) throw new Error(d.reason);
      return { org: d.org ?? '', asn: d.asn ?? '', city: d.city ?? '', region: d.region ?? '', country: d.country_name ?? '' };
    },
    async () => {
      const r = await fetch('https://ipwho.is/');
      const d = await r.json();
      if (!d.success) throw new Error(d.message);
      return {
        org: d.connection?.org || d.connection?.isp || '',
        asn: d.connection?.asn ? `AS${d.connection.asn}` : '',
        city: d.city ?? '',
        region: d.region ?? '',
        country: d.country ?? '',
      };
    },
  ];

  for (const src of sources) {
    try {
      const info = await src();
      try { sessionStorage.setItem(ORG_CACHE_KEY, JSON.stringify(info)); } catch {}
      return info;
    } catch {}
  }
  return null;
}

// ---------------------------------------------------------------------------
// Public API

export function initAnalytics() {
  if (!analyticsEnabled) return;
  if (umamiEnabled) loadUmami();
  if (gaEnabled) loadGA();

  const source = getSource();
  const fromInternmatch = source.internmatch ? 'yes' : 'no';

  ga('set', 'user_properties', { from_internmatch: fromInternmatch });
  umami((u) => u.identify({ from_internmatch: fromInternmatch, referrer: source.referrer.slice(0, 200) }));

  if (source.internmatch) {
    const data = { referrer: source.referrer.slice(0, 200), landing_page: location.pathname };
    ga('event', 'internmatch_visit', data);
    umami((u) => u.track('internmatch_visit', data));
  }

  lookupOrg().then((info) => {
    if (!info) return;
    const source = getSource();
    const isGoogle = /google/i.test(info.org) || info.asn === 'AS15169' || source.googleplex || source.internmatch;
    const isGoogleStr = isGoogle ? 'yes' : 'no';

    ga('set', 'user_properties', {
      visitor_org: info.org.slice(0, 36),
      visitor_asn: info.asn,
      is_google: isGoogleStr,
    });

    const data = {
      visitor_org: info.org.slice(0, 100),
      visitor_asn: info.asn,
      visitor_city: info.city,
      visitor_region: info.region,
      visitor_country: info.country,
      is_google: isGoogleStr,
      landing_page: location.pathname,
      referrer: source.referrer.slice(0, 200),
      from_internmatch: source.internmatch ? 'yes' : 'no',
    };
    ga('event', 'visitor_identified', data);
    // Session properties make org / is_google filterable across every event in Umami.
    umami((u) => {
      u.identify({
        visitor_org: data.visitor_org,
        visitor_asn: data.visitor_asn,
        is_google: isGoogleStr,
        from_internmatch: data.from_internmatch,
      });
      u.track('visitor_identified', data);
    });
  });
}

export function trackPageView(path: string) {
  if (!analyticsEnabled) return;
  const fromInternmatch = getSource().internmatch ? 'yes' : 'no';
  ga('event', 'page_view', {
    page_path: path,
    page_location: location.href,
    page_title: document.title,
    from_internmatch: fromInternmatch,
  });
  umami((u) => u.track((props) => ({ ...props, url: path + location.search, title: document.title })));
}

export function trackEvent(name: string, params: Record<string, string | number> = {}) {
  if (!analyticsEnabled) return;
  ga('event', name, params);
  umami((u) => u.track(name, params));
}
