import { useEffect, useState } from 'react';
import { customHostTarget } from '../lib/customHost';

/** All a creator-owned domain ever renders. No login or wallet code runs here. */
export function CustomHostForward() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    customHostTarget().then(
      (url) => window.location.replace(url),
      () => setFailed(true),
    );
  }, []);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-sunken px-6 text-center">
      <h1 className="display text-3xl">{failed ? 'This address is not connected yet' : 'Opening the app…'}</h1>
      {failed ? (
        <p className="mt-2 max-w-sm text-sm text-fg-muted">
          If you just added DNS records, wait a few minutes and refresh.
        </p>
      ) : null}
    </div>
  );
}
