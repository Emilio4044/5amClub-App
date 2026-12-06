-- =====================================================================
--  5amClub Cañadas · Paso 8: entrenamiento programado.
--  El coach puede publicar el entrenamiento antes; los miembros lo ven
--  solo a partir de la hora indicada (por defecto 6:30 del día de la clase).
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
alter table public.wods add column if not exists visible_at timestamptz;

drop policy if exists wod_read on public.wods;
create policy wod_read on public.wods for select
  using (public.is_coach() or (public.is_member() and (visible_at is null or visible_at <= now())));
