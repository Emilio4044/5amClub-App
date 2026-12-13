-- =====================================================================
--  5amClub Cañadas · Paso 21: confirmar que un benchmark se repitió.
--  El recordatorio (cada 4 meses) sigue visible para el coach hasta que
--  confirma "Ya lo repetimos". Solo el coach ve y cambia estos datos.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.bench_done (
  bkey text not null,                 -- título del benchmark en minúsculas
  done_on date not null,
  created_at timestamptz not null default now(),
  primary key (bkey, done_on)
);
alter table public.bench_done enable row level security;
drop policy if exists bench_coach on public.bench_done;
create policy bench_coach on public.bench_done for all using (public.is_coach()) with check (public.is_coach());
grant select, insert, update, delete on public.bench_done to authenticated;
notify pgrst, 'reload schema';
