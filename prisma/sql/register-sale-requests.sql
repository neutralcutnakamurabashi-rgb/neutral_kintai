CREATE TABLE IF NOT EXISTS neutral_register.sale_change_requests (
  id uuid PRIMARY KEY,
  account_id text NOT NULL,
  sale_id text NOT NULL,
  employee_id text NOT NULL REFERENCES public.employees(id),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  requested_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at timestamptz,
  resolved_by text REFERENCES public.users(id),
  FOREIGN KEY (account_id, sale_id) REFERENCES neutral_register.sales(account_id, id),
  CHECK ((resolved_at IS NULL) = (resolved_by IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS sale_change_requests_pending_employee
  ON neutral_register.sale_change_requests (account_id, sale_id, employee_id)
  WHERE resolved_at IS NULL;
