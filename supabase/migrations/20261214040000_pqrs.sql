-- Nexum · PQRS y mantenimiento
--
-- Peticiones, quejas, reclamos y sugerencias de los residentes, y reportes de mantenimiento (también de la
-- portería). Cada solicitud tiene un radicado consecutivo por año (PQRS-2026-0001, MANT-2026-0001), un plazo de
-- respuesta de 15 días hábiles para PQRS, un hilo de mensajes (con notas internas solo para la administración) y
-- una foto opcional. Cada persona ve las suyas; la administración ve y gestiona todas.

create table public.pqrs_counters (
  key text primary key,
  last integer not null default 0
);
revoke all on public.pqrs_counters from anon, authenticated;
alter table public.pqrs_counters enable row level security;

create table public.pqrs_requests (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  kind text not null check (kind in ('peticion', 'queja', 'reclamo', 'sugerencia', 'mantenimiento')),
  category text not null default 'otro' check (char_length(category) between 1 and 40),
  location text check (char_length(location) <= 120),
  subject text not null check (char_length(subject) between 3 and 140),
  description text not null check (char_length(description) between 5 and 4000),
  status text not null default 'radicada'
    check (status in ('radicada', 'en_revision', 'en_curso', 'resuelta', 'cerrada')),
  priority text not null default 'normal' check (priority in ('baja', 'normal', 'alta')),
  assigned_to uuid references auth.users (id) on delete set null,
  due_at timestamptz,
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index pqrs_requests_user_idx on public.pqrs_requests (user_id, updated_at desc);
create index pqrs_requests_status_idx on public.pqrs_requests (status, updated_at desc);
create index pqrs_requests_unit_idx on public.pqrs_requests (unit_id);
create index pqrs_requests_assigned_idx on public.pqrs_requests (assigned_to);

create table public.pqrs_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.pqrs_requests (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_staff boolean not null default false,
  internal boolean not null default false,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  check (not internal or from_staff)
);
create index pqrs_messages_request_idx on public.pqrs_messages (request_id, created_at);
create index pqrs_messages_author_idx on public.pqrs_messages (author_id);

revoke all on public.pqrs_requests, public.pqrs_messages from anon, authenticated;
grant select, insert on public.pqrs_requests, public.pqrs_messages to authenticated;
grant update (status, priority, assigned_to) on public.pqrs_requests to authenticated;

alter table public.pqrs_requests enable row level security;
alter table public.pqrs_messages enable row level security;

create policy "pqrs_requests: lectura" on public.pqrs_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
-- La portería solo reporta mantenimiento; los residentes (y la administración) cualquier tipo.
create policy "pqrs_requests: crea la persona" on public.pqrs_requests
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'radicada'
    and ((select private.app_role()) <> 'porteria' or kind = 'mantenimiento')
  );
create policy "pqrs_requests: admin gestiona" on public.pqrs_requests
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- La RLS de pqrs_requests aplica dentro de la subconsulta: solo se ven mensajes de solicitudes visibles.
-- Las notas internas son solo para la administración.
create policy "pqrs_messages: lectura" on public.pqrs_messages
  for select to authenticated
  using (
    exists (select 1 from public.pqrs_requests r where r.id = request_id)
    and (not internal or (select private.is_admin()))
  );
create policy "pqrs_messages: escribe quien ve la solicitud" on public.pqrs_messages
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and from_staff = (select private.is_admin())
    and (not internal or (select private.is_admin()))
    and exists (select 1 from public.pqrs_requests r where r.id = request_id)
  );

-- Suma días hábiles (sin sábados ni domingos; los festivos no se descuentan) a una fecha, en hora de Colombia.
create function private.add_business_days(p_from timestamptz, p_days integer) returns timestamptz
language plpgsql immutable set search_path = ''
as $$
declare
  d timestamp := p_from at time zone 'America/Bogota';
  left_days integer := p_days;
begin
  while left_days > 0 loop
    d := d + interval '1 day';
    if extract(isodow from d) < 6 then left_days := left_days - 1; end if;
  end loop;
  return d at time zone 'America/Bogota';
end;
$$;

-- Al crear: radicado consecutivo por tipo y año, unidad de quien radica y plazo de respuesta (15 días hábiles para PQRS).
create function private.pqrs_before_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  y integer := extract(year from (now() at time zone 'America/Bogota'))::integer;
  prefix text := case when new.kind = 'mantenimiento' then 'MANT' else 'PQRS' end;
  n integer;
begin
  insert into public.pqrs_counters (key, last) values (prefix || y, 1)
  on conflict (key) do update set last = public.pqrs_counters.last + 1
  returning last into n;

  new.number := prefix || '-' || y || '-' || lpad(n::text, 4, '0');
  new.unit_id := (select p.unit_id from public.profiles p where p.id = new.user_id);
  new.due_at := case when new.kind = 'mantenimiento' then null else private.add_business_days(now(), 15) end;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.pqrs_before_insert() from public, anon, authenticated;
create trigger pqrs_requests_before_insert
  before insert on public.pqrs_requests
  for each row execute function private.pqrs_before_insert();

-- Al cambiar: actualiza la fecha y marca cuándo se resolvió.
create function private.pqrs_before_update() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status in ('resuelta', 'cerrada') then
    new.resolved_at := coalesce(old.resolved_at, now());
  else
    new.resolved_at := null;
  end if;
  return new;
end;
$$;
revoke execute on function private.pqrs_before_update() from public, anon, authenticated;
create trigger pqrs_requests_before_update
  before update on public.pqrs_requests
  for each row execute function private.pqrs_before_update();

-- Al llegar un mensaje: mueve la solicitud. Si responde la administración (no nota interna) y estaba radicada, pasa
-- a «en revisión»; si la persona escribe sobre una resuelta, se reabre.
create function private.on_pqrs_message() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.pqrs_requests
  set updated_at = now(),
      status = case
        when new.from_staff and not new.internal and status = 'radicada' then 'en_revision'
        when not new.from_staff and status = 'resuelta' then 'en_revision'
        else status
      end
  where id = new.request_id;
  return new;
end;
$$;
revoke execute on function private.on_pqrs_message() from public, anon, authenticated;
create trigger pqrs_messages_after_insert
  after insert on public.pqrs_messages
  for each row execute function private.on_pqrs_message();

-- Foto adjunta (bucket privado): cada persona sube y ve las suyas; la administración ve todas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pqrs-files', 'pqrs-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "pqrs-files: sube la persona" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pqrs-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "pqrs-files: lectura" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pqrs-files'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
  );
create policy "pqrs-files: borra admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pqrs-files' and (select private.is_admin()));

alter publication supabase_realtime add table public.pqrs_requests, public.pqrs_messages;

create trigger audit after insert or update or delete on public.pqrs_requests
  for each row execute function private.audit_row('kind,status,priority', 'number,subject');
