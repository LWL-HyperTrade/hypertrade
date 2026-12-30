/**
 * Creator-owned domains (`trade.theirbrand.com`) only forward to
 * `{slug}.builderpad.xyz`. The creator controls that DNS and can swap in their
 * own page at any time, so login, wallets and trading must never run there.
 */
import { API_BASE, padSlugFromHost, TENANT_BASE_DOMAIN, TENANT_PUBLIC_ORIGIN, tenantPublicUrl } from './config';

const PLATFORM_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  TENANT_BASE_DOMAIN,
  `www.${TENANT_BASE_DOMAIN}`,
  'hypertrade.exchange',
  'www.hypertrade.exchange',
  'app.hypertrade.exchange',
  'ai.hypertrade.exchange',
]);

function isPlatformHost(host: string): boolean {
  const h = (host || '').toLowerCase();
  if (!h || PLATFORM_HOSTS.has(h)) return true;
  if (h.endsWith('.vercel.app') || h.endsWith('.localhost')) return true;
  try {
    const pub = new URL(TENANT_PUBLIC_ORIGIN).hostname.toLowerCase();
    if (h === pub) return true;
  } catch {
    /* ignore */
  }
  return false;
}

export function isCustomHost(): boolean {
  const host = window.location.hostname.toLowerCase();
  return !isPlatformHost(host) && !padSlugFromHost(host);
}

/** Where this domain forwards to. Throws when it is not connected to a live app. */
export async function customHostTarget(): Promise<string> {
  const { hostname, pathname, search } = window.location;
  // No custom headers: a plain GET needs no CORS preflight.
  const res = await fetch(`${API_BASE}/tenants/by-host?host=${encodeURIComponent(hostname)}`);
  const slug = res.ok ? String(((await res.json()) as { slug?: unknown }).slug ?? '') : '';
  if (!/^[a-z0-9-]{3,32}$/.test(slug)) throw new Error('not connected');
  return `${tenantPublicUrl(slug)}${pathname}${search}`;
}
