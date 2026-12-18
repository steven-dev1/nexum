-- Nexum · Registro de errores propio
--
-- Los errores del servidor y del navegador se agrupan por "huella" (mismo error = una fila con un contador), así
-- la administración ve qué falla y cuántas veces sin que una ráfaga llene la tabla. Solo la administración lee y
-- marca como resuelto. Cualquiera (también sin sesión) puede reportar mediante `log_error`, que recorta los textos
-- y limita el total de filas.

create table public.error_log (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null unique check (char_length(fingerprint) between 6 and 64),
  source text not null check (source in ('server', 'client')),
  message text not null,
  stack text,
  digest text,
  path text,
  role text,
  user_id uuid references auth.users (id) on delete set null,
  ua text,
  count integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index error_log_seen_idx on public.error_log (last_seen_at desc);
create index error_log_user_idx on public.error_log (user_id);

revoke all on public.error_log from anon, authenticated;
grant select on public.error_log to authenticated;
grant update (resolved_at) on public.error_log to authenticated;

alter table public.error_log enable row level security;

create policy "error_log: lectura admin" on public.error_log
  for select to authenticated using ((select private.is_admin()));
create policy "error_log: admin resuelve" on public.error_log
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Reporta un error. Devuelve 'ok', 'lleno' (tope de filas) o 'invalido'.
create function public.log_error(
  p_source text,
  p_message text,
  p_stack text,
  p_digest text,
  p_path text,
  p_role text,
  p_ua text,
  p_fingerprint text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  fp text := left(btrim(coalesce(p_fingerprint, '')), 64);
  msg text := left(btrim(coalesce(p_message, '')), 500);
begin
  if p_source not in ('server', 'client') or char_length(fp) < 6 or char_length(msg) = 0 then
    return 'invalido';
  end if;

  -- Tope: un cliente malicioso no puede llenar la tabla con huellas inventadas.
  if not exists (select 1 from public.error_log where fingerprint = fp)
     and (select count(*) from public.error_log) >= 2000 then
    return 'lleno';
  end if;

  insert into public.error_log (fingerprint, source, message, stack, digest, path, role, user_id, ua)
  values (
    fp, p_source, msg, left(p_stack, 4000), left(p_digest, 80), left(p_path, 200),
    left(p_role, 20), (select auth.uid()), left(p_ua, 300)
  )
  on conflict (fingerprint) do update
    set count = public.error_log.count + 1,
        last_seen_at = now(),
        resolved_at = null,
        path = coalesce(excluded.path, public.error_log.path);
  return 'ok';
end;
$$;

revoke all on function public.log_error(text, text, text, text, text, text, text, text) from public;
grant execute on function public.log_error(text, text, text, text, text, text, text, text) to anon, authenticated;
