import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchRegion } from '../lib/api';
import { useWebAuth } from '../lib/auth';
import { TENANT_PUBLIC_ORIGIN } from '../lib/config';
import { WalletSheet } from './WalletSheet';

/** The API refuses blocked countries (backend/geo_block.py). Unknown or offline = let in. */
export function useRegion() {
  const q = useQuery({ queryKey: ['region'], queryFn: fetchRegion, staleTime: Infinity });
  return { blocked: q.data?.allowed === false, canWithdraw: q.data?.withdrawals === true };
}

/** Swaps the whole site for a notice in blocked countries. Legal pages stay readable. */
export function RegionGate({ children }: { children: ReactNode }) {
  const { blocked, canWithdraw } = useRegion();
  const { pathname } = useLocation();
  if (!blocked || pathname === '/terms' || pathname === '/privacy') return <>{children}</>;
  return <RegionBlocked canWithdraw={canWithdraw} />;
}

function RegionBlocked({ canWithdraw }: { canWithdraw: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-sunken px-6 text-center text-fg">
      <h1 className="display text-3xl">Not available in your region</h1>
      <p className="mt-2 max-w-sm text-sm leading-6 text-fg-muted">
        This service is not available where you are due to regulatory restrictions.
        {canWithdraw ? ' You can still withdraw your funds.' : ''}
      </p>
      {canWithdraw ? <WithdrawAccess /> : null}
      <a
        href={`${TENANT_PUBLIC_ORIGIN}/terms`}
        className="mt-8 text-[12px] font-semibold text-fg-subtle hover:text-fg"
      >
        Terms of Service
      </a>
    </div>
  );
}

function WithdrawAccess() {
  const { authenticated, hydrating, ready, login, loginError } = useWebAuth();
  if (hydrating) return <p className="mt-6 text-sm text-fg-subtle">Signing you in…</p>;
  if (authenticated) {
    return (
      <div className="mt-6">
        <p className="mb-3 text-[12px] text-fg-subtle">Tap your balance to withdraw.</p>
        <WalletSheet hideProfile withdrawOnly />
      </div>
    );
  }
  return (
    <>
      <button type="button" disabled={!ready} onClick={login} className="btn-primary mt-6 px-8 py-3 text-sm">
        Log in to withdraw
      </button>
      {loginError ? <p className="mt-3 text-[12px] text-market-down">{loginError}</p> : null}
    </>
  );
}
