-- =====================================================================
--  5amClub Cañadas · Paso 14: instrucción de resultado por workout.
--  Emilio escribe qué anotan los miembros al final (ej. "Total de burpees");
--  los miembros ven ese texto y solo escriben el número.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
alter table public.wods add column if not exists score_label text;
notify pgrst, 'reload schema';
