-- =====================================================================
--  5amClub Cañadas · Paso 3: permisos de las tablas para usuarios con sesión.
--  Los proyectos nuevos de Supabase ya no dan estos permisos automáticamente.
--  La seguridad real la siguen dando las reglas RLS de cada tabla.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
