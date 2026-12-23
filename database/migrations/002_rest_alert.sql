-- Rest-end notification.
-- The app calls start_rest() when a rest begins. While rests are pending, a cron
-- job wakes up every 5 seconds and, shortly before the end, hands the rest over
-- to the Edge Function "rest-alert", which waits for the exact moment and sends it.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- One row per device that accepted the notifications.
create table public.push_subscription (
  endpoint    text primary key check (endpoint like 'https://%' and length(endpoint) <= 2000),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);
create index on public.push_subscription (user_id);

-- The rest in progress, at most one per user. Every change gives it a new id,
-- so a notification already handed over for the old one is dropped.
create table public.rest_alert (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  id           uuid not null unique default gen_random_uuid(),
  ends_at      timestamptz not null,
  message      text not null,
  handed_over  boolean not null default false
);

-- Key pair that signs the notifications, created by the Edge Function on first use.
create table public.push_key (
  only_row     boolean primary key default true check (only_row),
  public_key   text not null,
  private_key  text not null
);

alter table public.push_subscription enable row level security;
alter table public.rest_alert        enable row level security;
alter table public.push_key          enable row level security;

create policy owner_only on public.push_subscription for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- rest_alert and push_key have no policy: only the Edge Function reads them.
revoke all on table public.push_subscription, public.rest_alert, public.push_key from anon, authenticated;
grant select, insert, update, delete on table public.push_subscription to authenticated;
grant select, insert, update, delete on table public.push_subscription, public.rest_alert, public.push_key to service_role;

-- Not reachable from the API.
create schema if not exists private;
revoke all on schema private from public;

-- Hands over the rests about to end. With none left, it stops the cron job.
create function private.hand_over_rests()
returns void
language plpgsql
set search_path = ''
as $$
declare
  due record;
begin
  -- start_rest takes the same lock: the job cannot stop while a rest is starting
  perform pg_advisory_xact_lock(hashtext('rest-alert'));

  -- a rest the Edge Function never picked up
  delete from public.rest_alert where ends_at < now() - interval '1 minute';

  for due in
    update public.rest_alert set handed_over = true
    where not handed_over and ends_at < now() + interval '10 seconds'
    returning id
  loop
    perform net.http_post(
      url  := 'https://sdhqonulnltexuurrtjs.supabase.co/functions/v1/rest-alert',
      body := jsonb_build_object('id', due.id)
    );
  end loop;

  if not exists (select from public.rest_alert where not handed_over) then
    perform cron.unschedule(jobid) from cron.job where jobname = 'rest-alert';
    delete from cron.job_run_details where end_time < now() - interval '1 day';
  end if;
end;
$$;

create function public.start_rest(p_seconds numeric, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  if p_seconds is null or p_seconds not between 0 and 3600 then raise exception 'Invalid rest length'; end if;

  perform pg_advisory_xact_lock(hashtext('rest-alert'));
  insert into public.rest_alert (user_id, ends_at, message)
  values (auth.uid(), now() + p_seconds * interval '1 second', left(coalesce(p_message, ''), 200))
  on conflict (user_id) do update
    set id = gen_random_uuid(), ends_at = excluded.ends_at, message = excluded.message, handed_over = false;

  perform cron.schedule('rest-alert', '5 seconds', 'select private.hand_over_rests()');
  if p_seconds < 10 then perform private.hand_over_rests(); end if; -- too short to wait for the job
end;
$$;

create function public.cancel_rest()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.rest_alert where user_id = auth.uid();
$$;

revoke execute on function private.hand_over_rests()        from public, anon, authenticated;
revoke execute on function public.start_rest(numeric, text) from public, anon;
revoke execute on function public.cancel_rest()             from public, anon;
grant  execute on function public.start_rest(numeric, text) to authenticated;
grant  execute on function public.cancel_rest()             to authenticated;
