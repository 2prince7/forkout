-- =====================================================================
--  Forkout — diet & gym web app — GYM section — Supabase schema
--  Source of truth for the structure: gym_schema.dbml
--
--  HOW TO RUN
--  0. Supabase project: "forkout".
--  1. Supabase → Authentication → Users → Add user: create your user.
--  2. Supabase → SQL Editor: paste this whole file and run it once.
--     The last section loads the starting exercise catalog for every
--     existing user. If you ran the script before creating the user,
--     create it and run only the last section again: it is safe to rerun.
--
--  CONTENTS
--  1. Enums                     5. Grants
--  2. Tables                    6. Functions for the app
--  3. Triggers                  7. Starting exercise catalog
--  4. Row Level Security
-- =====================================================================


-- =====================================================================
--  1. ENUMS — fixed lists, values in Italian
-- =====================================================================

create type public.muscle_group as enum (
  'Petto', 'Dorso', 'Spalle', 'Bicipiti', 'Tricipiti',
  'Quadricipiti', 'Femorali', 'Glutei', 'Polpacci', 'Addome', 'Cardio'
);

create type public.equipment as enum (
  'Bilanciere', 'Barra angolata', 'Manubri', 'Cavi', 'Macchina', 'Corpo libero', 'Macchina cardio'
);


-- =====================================================================
--  2. TABLES
-- =====================================================================

-- ---------------------------------------------------------------------
--  CATALOG — what an exercise is (no sets, weights, durations or rest)
-- ---------------------------------------------------------------------

create table public.exercise (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (btrim(name) <> ''),   -- user content, e.g. "Lat machine presa larga"
  muscle_group  public.muscle_group,
  equipment     public.equipment,
  notes         text,                                       -- technique notes, shared by all the programs
  video_url     text check (video_url ~ '^https://'),       -- demonstration, on any site
  archived_at   timestamptz,                                -- NULL = active; set = hidden from lists and new programs
  created_at    timestamptz not null default now(),
  unique (user_id, name)
);


-- ---------------------------------------------------------------------
--  PLAN — how you train
-- ---------------------------------------------------------------------

create table public.program (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (btrim(name) <> ''),     -- e.g. "Winter bulk 2026"
  is_active   boolean not null default false,
  notes       text,
  created_at  timestamptz not null default now()
);
-- only one active program per user
create unique index program_one_active on public.program (user_id) where is_active;

create table public.program_day (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id  uuid not null references public.program (id) on delete cascade,
  name        text not null check (btrim(name) <> ''),     -- e.g. "A – Back/Biceps"
  sort_order  smallint not null default 1                  -- rotation sequence
);
create index on public.program_day (program_id, sort_order);

create table public.program_exercise (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_day_id  uuid not null references public.program_day (id) on delete cascade,
  exercise_id     uuid not null references public.exercise (id) on delete restrict,
  sort_order      smallint not null default 1,             -- execution order within the day
  rest_sec        integer not null default 90 check (rest_sec >= 0),
  notes           text                                     -- no longer used: see exercise.notes
);
create index on public.program_exercise (program_day_id, sort_order);
create index on public.program_exercise (exercise_id);

-- One row per set. Each set has reps OR duration (not both).
create table public.program_set (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_exercise_id  uuid not null references public.program_exercise (id) on delete cascade,
  set_number           smallint not null check (set_number > 0),
  reps_min             smallint check (reps_min > 0),
  reps_max             smallint,                            -- only for a range, e.g. 8–10
  duration_sec         integer  check (duration_sec > 0),  -- timed sets, e.g. plank 60 s
  weight_kg            numeric(5,2) check (weight_kg >= 0), -- NULL = bodyweight
  unique (program_exercise_id, set_number),
  constraint program_set_reps_or_duration check ((reps_min is not null) <> (duration_sec is not null)),
  constraint program_set_reps_range       check (reps_max is null or (reps_min is not null and reps_max >= reps_min))
);


-- ---------------------------------------------------------------------
--  LOG — what you actually did
-- ---------------------------------------------------------------------

create table public.workout_session (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_day_id  uuid references public.program_day (id) on delete set null,
  session_date    date not null default (now() at time zone 'Europe/Rome')::date,
  started_at      timestamptz not null default now(),
  ended_at        timestamptz,                              -- NULL = in progress
  notes           text,
  constraint workout_session_end_after_start check (ended_at is null or ended_at >= started_at)
);
create index on public.workout_session (user_id, started_at desc);

create table public.workout_set (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_session_id   uuid not null references public.workout_session (id) on delete cascade,
  program_exercise_id  uuid references public.program_exercise (id) on delete set null,
  exercise_id          uuid not null references public.exercise (id) on delete restrict,
  set_number           smallint not null check (set_number > 0),
  reps                 smallint check (reps >= 0),
  duration_sec         integer  check (duration_sec >= 0),   -- filled by the app from the timer
  weight_kg            numeric(5,2) check (weight_kg >= 0),
  rest_sec             integer  check (rest_sec >= 0),       -- actual rest after the set
  performed_at         timestamptz not null default now(),
  unique (workout_session_id, exercise_id, set_number)
);
create index on public.workout_set (program_exercise_id, set_number);
create index on public.workout_set (exercise_id, performed_at desc);


-- =====================================================================
--  3. TRIGGERS
-- =====================================================================

-- If the app sends only program_exercise_id, fill exercise_id from it.
create function public.workout_set_fill_exercise()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.exercise_id is null and new.program_exercise_id is not null then
    select pe.exercise_id into new.exercise_id
    from public.program_exercise pe
    where pe.id = new.program_exercise_id;
  end if;
  return new;
end;
$$;

create trigger workout_set_fill_exercise
before insert on public.workout_set
for each row execute function public.workout_set_fill_exercise();


-- =====================================================================
--  4. ROW LEVEL SECURITY — each user sees and changes only their rows
-- =====================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'exercise',
    'program', 'program_day', 'program_exercise', 'program_set',
    'workout_session', 'workout_set'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy owner_only on public.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t
    );
  end loop;
end $$;


-- =====================================================================
--  5. GRANTS — which roles can reach tables and functions through the
--  Data API (RLS above then decides which rows). Written explicitly
--  because new Supabase projects may no longer grant them automatically.
-- =====================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'exercise',
    'program', 'program_day', 'program_exercise', 'program_set',
    'workout_session', 'workout_set'
  ] loop
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end $$;

revoke execute on function public.workout_set_fill_exercise() from public, anon, authenticated;


-- =====================================================================
--  6. FUNCTIONS FOR THE APP
--  They run with the caller's rights, so RLS still applies.
-- =====================================================================

-- ---------------------------------------------------------------------
--  next_program_day()
--  Day to suggest: the one after the day of the last session, in the
--  active program's sort_order; after the last day, back to the first.
--  No session yet (or last session on another program) → first day.
--  App: supabase.rpc('next_program_day').maybeSingle()
-- ---------------------------------------------------------------------
create function public.next_program_day()
returns setof public.program_day
language sql
stable
set search_path = ''
as $$
  with days as (
    select d.*
    from public.program_day d
    join public.program p on p.id = d.program_id
    where p.is_active
      and p.user_id = (select auth.uid())
  ),
  last_day as (
    select d.sort_order, d.id
    from public.workout_session s
    join days d on d.id = s.program_day_id
    where s.user_id = (select auth.uid())
    order by s.started_at desc
    limit 1
  )
  select d.*
  from days d
  left join last_day l on true
  order by
    -- days after the last one first, then wrap around to the start
    case when l.id is null or (d.sort_order, d.id) > (l.sort_order, l.id) then 0 else 1 end,
    d.sort_order,
    d.id
  limit 1;
$$;


-- ---------------------------------------------------------------------
--  session_weight_review(session_id)
--  For the "End workout" summary: sets where the weight used (or the
--  duration held, for timed sets) differs from the program.
--  App: supabase.rpc('session_weight_review', { p_session_id })
-- ---------------------------------------------------------------------
create function public.session_weight_review(p_session_id uuid)
returns table (
  program_set_id          uuid,
  exercise_name           text,
  set_number              smallint,
  planned_weight_kg       numeric,
  performed_weight_kg     numeric,
  planned_duration_sec    integer,
  performed_duration_sec  integer
)
language sql
stable
set search_path = ''
as $$
  select ps.id,
         e.name,
         ps.set_number,
         ps.weight_kg,
         ws.weight_kg,
         ps.duration_sec,
         ws.duration_sec
  from public.workout_set ws
  join public.program_set ps
    on ps.program_exercise_id = ws.program_exercise_id
   and ps.set_number = ws.set_number
  join public.program_exercise pe on pe.id = ws.program_exercise_id
  join public.exercise e          on e.id  = ws.exercise_id
  where ws.workout_session_id = p_session_id
    and (
         (ws.weight_kg is not null and ws.weight_kg is distinct from ps.weight_kg)
      or (ps.duration_sec is not null and ws.duration_sec is not null
          and ws.duration_sec is distinct from ps.duration_sec)
    )
  order by pe.sort_order, ps.set_number;
$$;


-- ---------------------------------------------------------------------
--  end_workout_session(session_id, confirmed program_set ids)
--  Copies weight/duration from the session into the confirmed program
--  sets only, then closes the session (ended_at = now, if not set).
--  App: supabase.rpc('end_workout_session',
--         { p_session_id, p_confirmed_set_ids: [...] })
-- ---------------------------------------------------------------------
create function public.end_workout_session(
  p_session_id        uuid,
  p_confirmed_set_ids uuid[] default '{}'
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.workout_session where id = p_session_id) then
    raise exception 'Workout session % not found', p_session_id;
  end if;

  update public.program_set ps
     set weight_kg    = coalesce(ws.weight_kg, ps.weight_kg),
         duration_sec = case when ps.duration_sec is not null
                             then coalesce(ws.duration_sec, ps.duration_sec)
                        end
    from public.workout_set ws
   where ws.workout_session_id  = p_session_id
     and ws.program_exercise_id = ps.program_exercise_id
     and ws.set_number          = ps.set_number
     and ps.id = any (p_confirmed_set_ids);

  update public.workout_session
     set ended_at = coalesce(ended_at, now())
   where id = p_session_id;
end;
$$;


revoke execute on function public.next_program_day()                     from public, anon;
revoke execute on function public.session_weight_review(uuid)            from public, anon;
revoke execute on function public.end_workout_session(uuid, uuid[])      from public, anon;
grant  execute on function public.next_program_day()                     to authenticated;
grant  execute on function public.session_weight_review(uuid)            to authenticated;
grant  execute on function public.end_workout_session(uuid, uuid[])      to authenticated;


-- =====================================================================
--  7. STARTING EXERCISE CATALOG
--  Created for every existing user, as their own exercises (renamable
--  and archivable). Safe to rerun: existing names are skipped.
-- =====================================================================

insert into public.exercise (user_id, name, muscle_group, equipment)
select u.id, v.name, v.muscle_group::public.muscle_group, v.equipment::public.equipment
from auth.users u
cross join (values
  -- chest
  ('Panca piana con bilanciere',         'Petto',      'Bilanciere'),
  ('Panca inclinata con bilanciere',     'Petto',      'Bilanciere'),
  ('Panca piana con manubri',            'Petto',      'Manubri'),
  ('Panca inclinata con manubri',        'Petto',      'Manubri'),
  ('Chest press',                        'Petto',      'Macchina'),
  ('Pectoral machine',                   'Petto',      'Macchina'),
  ('Croci ai cavi',                      'Petto',      'Cavi'),
  ('Dip alle parallele',                 'Petto',      'Corpo libero'),
  -- back
  ('Lat machine presa larga',            'Dorso',       'Macchina'),
  ('Lat machine presa stretta',          'Dorso',       'Macchina'),
  ('Lat machine presa inversa',          'Dorso',       'Macchina'),
  ('Trazioni alla sbarra',               'Dorso',       'Corpo libero'),
  ('Pulley basso',                       'Dorso',       'Cavi'),
  ('Rematore con bilanciere',            'Dorso',       'Bilanciere'),
  ('Rematore con manubrio',              'Dorso',       'Manubri'),
  ('Pullover ai cavi',                   'Dorso',       'Cavi'),
  ('Stacco da terra',                    'Dorso',       'Bilanciere'),
  -- shoulders
  ('Military press con bilanciere',      'Spalle',  'Bilanciere'),
  ('Shoulder press con manubri',         'Spalle',  'Manubri'),
  ('Shoulder press',                     'Spalle',  'Macchina'),
  ('Alzate laterali con manubri',        'Spalle',  'Manubri'),
  ('Alzate laterali ai cavi',            'Spalle',  'Cavi'),
  ('Alzate posteriori',                  'Spalle',  'Manubri'),
  ('Face pull',                          'Spalle',  'Cavi'),
  -- biceps
  ('Curl con bilanciere',                'Bicipiti',     'Bilanciere'),
  ('Curl con manubri',                   'Bicipiti',     'Manubri'),
  ('Curl a martello',                    'Bicipiti',     'Manubri'),
  ('Curl ai cavi',                       'Bicipiti',     'Cavi'),
  ('Curl alla panca Scott',              'Bicipiti',     'Barra angolata'),
  -- triceps
  ('Pushdown ai cavi con corda',         'Tricipiti',    'Cavi'),
  ('French press',                       'Tricipiti',    'Barra angolata'),
  ('Estensioni sopra la testa ai cavi',  'Tricipiti',    'Cavi'),
  ('Dip alla panca',                     'Tricipiti',    'Corpo libero'),
  -- legs
  ('Squat con bilanciere',               'Quadricipiti',      'Bilanciere'),
  ('Leg press',                          'Quadricipiti',      'Macchina'),
  ('Affondi con manubri',                'Quadricipiti',      'Manubri'),
  ('Bulgarian split squat',              'Quadricipiti',      'Manubri'),
  ('Leg extension',                      'Quadricipiti',      'Macchina'),
  ('Leg curl sdraiato',                  'Femorali', 'Macchina'),
  ('Leg curl seduto',                    'Femorali', 'Macchina'),
  ('Stacco rumeno',                      'Femorali', 'Bilanciere'),
  ('Hip thrust',                         'Glutei',     'Bilanciere'),
  ('Calf raise in piedi',                'Polpacci',     'Macchina'),
  ('Calf raise seduto',                  'Polpacci',     'Macchina'),
  -- abs
  ('Crunch',                             'Addome',        'Corpo libero'),
  ('Crunch ai cavi',                     'Addome',        'Cavi'),
  ('Plank',                              'Addome',        'Corpo libero'),
  ('Leg raise alla sbarra',              'Addome',        'Corpo libero')
) as v(name, muscle_group, equipment)
on conflict (user_id, name) do nothing;
