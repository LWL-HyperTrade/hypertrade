-- Locks the backend-only core tables (rewards, used signatures, rate limits ...)
-- against the project's public key. Only needed on a database created from an
-- older supabase_schema.sql. The backend uses the service role: not affected.
-- Safe to run more than once; tables you do not have are skipped.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'relayer_lock',
    'worker_leader',
    'used_signatures',
    'user_rewards',
    'point_transactions',
    'referrals',
    'pending_trade_syncs',
    'system_alerts_log',
    'system_alert_price_snapshots',
    'transfer_rate_limits',
    'deposit_scan_cursor',
    'deposit_notifications_log',
    'demo_funding',
    'user_onboarding',
    'earnings_cache',
    'crypto_metadata',
    'stock_fundamentals',
    'asset_descriptions',
    'news_cache',
    'forex_rates_cache'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    END IF;
  END LOOP;
END $$;
