-- Supplier belongs to an individual receipt, not to the whole product model.
-- Earlier movements have no recorded supplier.
alter table public.movements
  add column if not exists supplier text
  check (supplier is null or (kind = 'in' and char_length(btrim(supplier)) between 1 and 120));
