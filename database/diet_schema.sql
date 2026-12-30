-- =====================================================================
--  Forkout — diet & gym web app — DIET section — Supabase schema
--  Diagram: diet_schema.dbml. Run it once, after gym_schema.sql.
--  The two sections share nothing but the user.
--
--  A plan has two sides:
--  - the scheme: meals → components → options, the substitutions given
--    by the nutritionist. The first option is the base choice.
--  - the menu: what to eat in each meal of each day of the week.
--  Quantities belong to the plan, never to the catalog.
-- =====================================================================


-- =====================================================================
--  1. ENUMS — fixed lists, values in Italian
-- =====================================================================

create type public.food_category as enum ('Carboidrati', 'Proteine', 'Frutta', 'Verdure', 'Grassi', 'Bevande');

-- the shape drawn next to a food; its color is the category
create type public.food_icon as enum ('Cereali', 'Carne', 'Pesce', 'Uova', 'Legumi', 'Vasetto', 'Barretta', 'Frutta', 'Verdura', 'Goccia', 'Tazza');

create type public.food_unit as enum ('g', 'ml', 'pezzi', 'cucchiai', 'tazze', 'bicchieri', 'scatolette', 'a volontà');


-- =====================================================================
--  2. TABLES
-- =====================================================================

-- ---------------------------------------------------------------------
--  CATALOG — what a food is (no quantities)
-- ---------------------------------------------------------------------

create table public.food (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (btrim(name) <> ''),
  category     public.food_category not null,
  icon         public.food_icon not null,
  archived_at  timestamptz,                                -- NULL = active; set = no longer offered when adding a food
  created_at   timestamptz not null default now(),
  unique (user_id, name)
);


-- ---------------------------------------------------------------------
--  SCHEME — the meals of a plan and what can be eaten in each
-- ---------------------------------------------------------------------

create table public.diet_plan (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (btrim(name) <> ''),
  notes       text,
  is_active   boolean not null default false,
  created_at  timestamptz not null default now()
);
-- only one active plan per user
create unique index diet_plan_one_active on public.diet_plan (user_id) where is_active;

create table public.plan_meal (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  diet_plan_id  uuid not null references public.diet_plan (id) on delete cascade,
  name          text not null check (btrim(name) <> ''),   -- e.g. "Pranzo"
  notes         text,                                      -- e.g. "Solo se hai fame"
  sort_order    smallint not null default 1
);
create index on public.plan_meal (diet_plan_id, sort_order);

create table public.meal_component (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_meal_id  uuid not null references public.plan_meal (id) on delete cascade,
  name          text not null check (btrim(name) <> ''),   -- e.g. "Carboidrati"
  sort_order    smallint not null default 1
);
create index on public.meal_component (plan_meal_id, sort_order);

create table public.component_option (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  meal_component_id  uuid not null references public.meal_component (id) on delete cascade,
  sort_order         smallint not null default 1           -- 1 = base choice, then the substitutions
);
create index on public.component_option (meal_component_id, sort_order);

create table public.option_food (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  component_option_id  uuid not null references public.component_option (id) on delete cascade,
  food_id              uuid not null references public.food (id) on delete restrict,
  sort_order           smallint not null default 1,
  is_alternative       boolean not null default false,     -- true = "or", in place of the food before it
  quantity             numeric(7,2) check (quantity > 0),  -- raw weight; NULL = not given
  quantity_max         numeric(7,2),                       -- only for a range, e.g. 150–200 g
  unit                 public.food_unit not null default 'g',
  notes                text,                               -- e.g. "una volta a settimana"
  constraint option_food_range check (quantity_max is null or quantity_max > quantity)
);
create index on public.option_food (component_option_id, sort_order);
create index on public.option_food (food_id);


-- ---------------------------------------------------------------------
--  MENU — the week
-- ---------------------------------------------------------------------

create table public.menu_meal (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_meal_id  uuid not null references public.plan_meal (id) on delete cascade,
  weekday       smallint not null check (weekday between 1 and 7),  -- 1 = Monday
  is_free       boolean not null default false,            -- a free meal; its foods, if any, are ignored
  notes         text,                                      -- shown for a free meal, e.g. "Pizza o libera"
  unique (plan_meal_id, weekday)
);

create table public.menu_food (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  menu_meal_id       uuid not null references public.menu_meal (id) on delete cascade,
  meal_component_id  uuid not null references public.meal_component (id) on delete cascade,  -- where its substitutions are
  food_id            uuid references public.food (id) on delete restrict,  -- NULL = any option of the component
  sort_order         smallint not null default 1,
  is_alternative     boolean not null default false,
  quantity           numeric(7,2) check (quantity > 0),
  quantity_max       numeric(7,2),
  unit               public.food_unit not null default 'g',
  notes              text,                                 -- e.g. "al pesto"
  constraint menu_food_range check (quantity_max is null or quantity_max > quantity)
);
create index on public.menu_food (menu_meal_id, sort_order);
create index on public.menu_food (meal_component_id);
create index on public.menu_food (food_id);


-- =====================================================================
--  3. ROW LEVEL SECURITY AND GRANTS — as in gym_schema.sql: each user
--  sees and changes only their rows, and nothing without the login
-- =====================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'food', 'diet_plan', 'plan_meal', 'meal_component', 'component_option', 'option_food', 'menu_meal', 'menu_food'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy owner_only on public.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t
    );
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end $$;
