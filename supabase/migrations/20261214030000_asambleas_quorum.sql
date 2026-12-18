-- Nexum · Asambleas: asistencia, poderes, quórum y acta
--
-- Un voto por unidad. El quórum se mide en unidades: las que están presentes más las representadas con poder,
-- sobre el total de unidades del conjunto. La asistencia y los poderes los registra el personal (administración o
-- portería) en la puerta de la asamblea.

alter table public.assemblies
  add column quorum_pct integer not null default 50 check (quorum_pct between 1 and 100),
  add column minutes text check (char_length(minutes) <= 20000),
  add column chair_name text check (char_length(chair_name) <= 120),
  add column secretary_name text check (char_length(secretary_name) <= 120);

-- Asistencia: una fila por unidad presente.
create table public.assembly_attendance (
  assembly_id uuid not null references public.assemblies (id) on delete cascade,
  unit_id uuid not null references public.units (id) on delete cascade,
  attendee_name text not null check (char_length(attendee_name) between 2 and 120),
  mode text not null default 'presencial' check (mode in ('presencial', 'virtual')),
  checked_in_by uuid default auth.uid() references auth.users (id) on delete set null,
  checked_in_at timestamptz not null default now(),
  primary key (assembly_id, unit_id)
);
create index assembly_attendance_unit_idx on public.assembly_attendance (unit_id);
create index assembly_attendance_by_idx on public.assembly_attendance (checked_in_by);

-- Poderes: la unidad otorgante delega su voto en otra unidad (que vota por ella) o en una persona externa
-- (en cuyo caso el personal la registra como presente). Un solo poder activo por unidad y asamblea.
create table public.assembly_proxies (
  id uuid primary key default gen_random_uuid(),
  assembly_id uuid not null references public.assemblies (id) on delete cascade,
  grantor_unit_id uuid not null references public.units (id) on delete cascade,
  holder_unit_id uuid references public.units (id) on delete cascade,
  holder_name text check (char_length(holder_name) between 2 and 120),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (holder_unit_id is not null or holder_name is not null),
  check (holder_unit_id is distinct from grantor_unit_id)
);
create unique index assembly_proxies_active_idx
  on public.assembly_proxies (assembly_id, grantor_unit_id) where revoked_at is null;
create index assembly_proxies_holder_idx on public.assembly_proxies (holder_unit_id);
create index assembly_proxies_grantor_idx on public.assembly_proxies (grantor_unit_id);
create index assembly_proxies_by_idx on public.assembly_proxies (created_by);

revoke all on public.assembly_attendance, public.assembly_proxies from anon, authenticated;
grant select, insert, update, delete on public.assembly_attendance to authenticated;
grant select, insert on public.assembly_proxies to authenticated;
grant update (revoked_at) on public.assembly_proxies to authenticated;

alter table public.assembly_attendance enable row level security;
alter table public.assembly_proxies enable row level security;

create policy "assembly_attendance: lectura" on public.assembly_attendance
  for select to authenticated
  using ((select private.is_staff()) or unit_id = (select private.unit_id()));
create policy "assembly_attendance: personal registra" on public.assembly_attendance
  for insert to authenticated with check ((select private.is_staff()));
create policy "assembly_attendance: personal corrige" on public.assembly_attendance
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "assembly_attendance: personal quita" on public.assembly_attendance
  for delete to authenticated using ((select private.is_staff()));

create policy "assembly_proxies: lectura" on public.assembly_proxies
  for select to authenticated
  using (
    (select private.is_staff())
    or grantor_unit_id = (select private.unit_id())
    or holder_unit_id = (select private.unit_id())
  );
create policy "assembly_proxies: personal registra" on public.assembly_proxies
  for insert to authenticated with check ((select private.is_staff()));
create policy "assembly_proxies: personal revoca" on public.assembly_proxies
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- Quien emitió un voto (p. ej. por poder) puede verlo, aunque sea de otra unidad.
create policy "poll_votes: lectura de quien votó" on public.poll_votes
  for select to authenticated using (voted_by = (select auth.uid()));

-- Conteo para el quórum (cualquier miembro lo ve; el detalle de personas solo lo ve el personal).
create function public.assembly_quorum(p_assembly uuid)
returns table (total integer, present integer, by_proxy integer, required_pct integer)
language sql stable security definer set search_path = ''
as $$
  select
    (select count(*) from public.units)::int,
    (select count(*) from public.assembly_attendance where assembly_id = p_assembly)::int,
    (select count(*) from public.assembly_proxies px
      where px.assembly_id = p_assembly and px.revoked_at is null
        and not exists (
          select 1 from public.assembly_attendance a
          where a.assembly_id = p_assembly and a.unit_id = px.grantor_unit_id
        ))::int,
    a.quorum_pct
  from public.assemblies a
  where a.id = p_assembly and (select private.is_member())
$$;

revoke all on function public.assembly_quorum(uuid) from public, anon;
grant execute on function public.assembly_quorum(uuid) to authenticated;

-- Votar por una unidad que dio poder a la unidad de quien llama (la votación debe estar abierta).
create function public.cast_proxy_vote(p_poll uuid, p_option uuid, p_unit uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_unit uuid;
  v_poll public.polls;
begin
  if (select auth.uid()) is null then return 'sin_sesion'; end if;

  select unit_id into v_unit from public.profiles
    where id = (select auth.uid()) and role = 'residente';
  if v_unit is null then return 'sin_unidad'; end if;

  select * into v_poll from public.polls where id = p_poll;
  if not found then return 'no_existe'; end if;
  if v_poll.status <> 'abierta' or (v_poll.closes_at is not null and v_poll.closes_at <= now()) then
    return 'cerrada';
  end if;

  if not exists (select 1 from public.poll_options where id = p_option and poll_id = p_poll) then
    return 'opcion_invalida';
  end if;

  if not exists (
    select 1 from public.assembly_proxies
    where assembly_id = v_poll.assembly_id and grantor_unit_id = p_unit
      and holder_unit_id = v_unit and revoked_at is null
  ) then
    return 'sin_poder';
  end if;

  insert into public.poll_votes (poll_id, unit_id, option_id, voted_by, voted_at)
  values (p_poll, p_unit, p_option, (select auth.uid()), now())
  on conflict (poll_id, unit_id)
  do update set option_id = excluded.option_id, voted_by = excluded.voted_by, voted_at = now();
  return 'ok';
end;
$$;

revoke all on function public.cast_proxy_vote(uuid, uuid, uuid) from public, anon;
grant execute on function public.cast_proxy_vote(uuid, uuid, uuid) to authenticated;

-- Quórum en vivo y bitácora de los poderes.
alter publication supabase_realtime add table public.assembly_attendance, public.assembly_proxies;

create trigger audit after insert or update or delete on public.assembly_proxies
  for each row execute function private.audit_row('holder_name,revoked_at', 'holder_name');
