-- Provider enum for billing_provider columns
CREATE TYPE billing_provider AS ENUM ('paddle', 'stripe');

ALTER TABLE profiles
  ALTER COLUMN billing_provider TYPE billing_provider
  USING billing_provider::billing_provider;

ALTER TABLE billing_events
  ALTER COLUMN provider TYPE billing_provider
  USING provider::billing_provider;
