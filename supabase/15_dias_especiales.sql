-- =====================================================================
--  5amClub Cañadas · Paso 15: días especiales.
--  Martes 22 dic 2026 = clase extra; viernes 25 dic 2026 = sin clase.
--  (Debe coincidir con R.EXTRA / R.OFF en js/rules.js.)
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create or replace function public.is_pack_class(d date) returns boolean
language sql immutable as $$
  select (extract(isodow from d) in (1,3,5) and d not in (date '2026-12-25'))
      or d in (date '2026-12-22')
$$;
