-- =====================================================================
--  5amClub Cañadas · Paso 4: carta responsiva y cuestionario de salud.
--  Solo la persona misma y el coach pueden ver estos datos.
--  Ejecutar una vez en el SQL Editor.
-- =====================================================================
create table if not exists public.waivers (
  user_id uuid primary key references public.profiles on delete cascade,
  accepted_at timestamptz not null default now(),
  version text not null,
  answers jsonb not null default '{}'::jsonb,
  notes text,
  emergency_name text,
  emergency_phone text
);

-- La fecha de aceptación la pone siempre el servidor
create or replace function public.waiver_stamp() returns trigger
language plpgsql as $$ begin new.accepted_at := now(); return new; end $$;
drop trigger if exists waiver_stamp on public.waivers;
create trigger waiver_stamp before insert or update on public.waivers
  for each row execute function public.waiver_stamp();

alter table public.waivers enable row level security;
drop policy if exists w_read on public.waivers;
drop policy if exists w_ins on public.waivers;
drop policy if exists w_upd on public.waivers;
create policy w_read on public.waivers for select using (user_id = auth.uid() or public.is_coach());
create policy w_ins on public.waivers for insert with check (user_id = auth.uid());
create policy w_upd on public.waivers for update using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update on public.waivers to authenticated;
