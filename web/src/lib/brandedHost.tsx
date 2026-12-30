import { createContext, useContext, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { padSlugFromHost } from './config';

/** Creator-owned domains never get here: main.tsx forwards them (see customHost.ts). */
export type BrandedHostState =
  | { kind: 'platform' }
  | { kind: 'pad'; slug: string; host: string };

/** Creator chrome / routes: `{slug}.builderpad.xyz`. */
export function isTenantSkin(state: BrandedHostState): state is { kind: 'pad'; slug: string; host: string } {
  return state.kind === 'pad';
}

const BrandedHostContext = createContext<BrandedHostState>({ kind: 'platform' });

export function BrandedHostProvider({ children }: { children: ReactNode }) {
  const slug = typeof window === 'undefined' ? null : padSlugFromHost();
  const value: BrandedHostState = slug
    ? { kind: 'pad', slug, host: window.location.hostname.toLowerCase() }
    : { kind: 'platform' };
  return <BrandedHostContext.Provider value={value}>{children}</BrandedHostContext.Provider>;
}

export function useBrandedHost(): BrandedHostState {
  return useContext(BrandedHostContext);
}

export function useTenantSlug(): string {
  const { slug = '' } = useParams();
  const branded = useBrandedHost();
  if (slug) return slug;
  return isTenantSkin(branded) ? branded.slug : '';
}

export function useTenantPaths() {
  const branded = useBrandedHost();
  const on = isTenantSkin(branded);
  return {
    home: (slug: string) => (on ? '/' : `/t/${slug}`),
    trade: (slug: string, coin: string) =>
      on ? `/trade/${encodeURIComponent(coin)}` : `/t/${slug}/trade/${encodeURIComponent(coin)}`,
  };
}
