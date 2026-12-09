-- =====================================================================
--  5amClub Cañadas · Paso 13: apodo (spitzname).
--  Cada miembro puede poner su apodo en Perfil; todos lo ven en reservas,
--  ranking y muro. El coach también lo puede poner en Miembros.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
alter table public.profiles add column if not exists nickname text;
alter table public.profiles drop constraint if exists profiles_nickname_len;
alter table public.profiles add constraint profiles_nickname_len check (nickname is null or char_length(nickname) <= 30);
notify pgrst, 'reload schema';
