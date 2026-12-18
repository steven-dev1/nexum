-- Nexum · Política de privacidad y consentimiento (Ley 1581 de 2012)
--
-- Cada persona acepta la política de tratamiento de datos vigente. `profiles.privacy_version` guarda la versión
-- que aceptó (la app la compara con la actual y, si no coincide, pide aceptar de nuevo) y `privacy_consents`
-- conserva la prueba: quién aceptó qué versión y cuándo.

alter table public.profiles
  add column privacy_version text,
  add column privacy_accepted_at timestamptz;

create table public.privacy_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  version text not null check (char_length(version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  unique (user_id, version)
);

revoke all on public.privacy_consents from anon, authenticated;
grant select on public.privacy_consents to authenticated;

alter table public.privacy_consents enable row level security;

create policy "privacy_consents: propio o admin" on public.privacy_consents
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

-- La persona acepta la política con esta función (no escribe en las tablas directamente).
create function public.accept_privacy(p_version text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v text := btrim(coalesce(p_version, ''));
begin
  if uid is null then return 'sin_sesion'; end if;
  if char_length(v) = 0 or char_length(v) > 40 then return 'invalida'; end if;

  insert into public.privacy_consents (user_id, version) values (uid, v)
  on conflict (user_id, version) do nothing;

  update public.profiles set privacy_version = v, privacy_accepted_at = now() where id = uid;
  if not found then return 'sin_perfil'; end if;
  return 'ok';
end;
$$;

revoke all on function public.accept_privacy(text) from public, anon;
grant execute on function public.accept_privacy(text) to authenticated;
