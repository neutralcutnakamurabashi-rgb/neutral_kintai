CREATE TABLE IF NOT EXISTS neutral_register.sale_corrections (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id text NOT NULL,
  sale_id text NOT NULL,
  actor_id text NOT NULL,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  before_sale jsonb NOT NULL,
  after_sale jsonb NOT NULL,
  corrected_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
