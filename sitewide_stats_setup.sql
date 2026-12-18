-- Step 1. Run in Supabase SQL Editor before sitewide_stats_schedule.sql.
-- This installs the schema, compacts payloads on future completions, and saves
-- the first daily snapshot. Existing rows are untouched until cleanup runs.
begin;
set local lock_timeout = '5s';

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Compatible with the earlier manually batched cleanup.
create table if not exists private.ranked_cleanup_totals (
  singleton boolean primary key default true check (singleton),
  deleted_expired_rows bigint not null default 0,
  deleted_ranked_starts bigint not null default 0
);

alter table public.leaderboard_runs
  drop constraint if exists leaderboard_runs_batch_size,
  add constraint leaderboard_runs_batch_size check (
    (
      jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) = 300
      and jsonb_typeof(answer_key) = 'array' and jsonb_array_length(answer_key) = 300
    ) or (
      status in ('verified', 'disqualified') and submitted_at is not null
      and questions = '[]'::jsonb and answer_key = '[]'::jsonb
    )
  ) not valid;

-- Successful submissions have already computed and stored all results before
-- this trigger runs. Retries and claims read the stored result and token hash.
create or replace function private.strip_completed_ranked_payload()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.questions := '[]'::jsonb;
  new.answer_key := '[]'::jsonb;
  return new;
end;
$$;

drop trigger if exists strip_completed_ranked_payload on public.leaderboard_runs;
create trigger strip_completed_ranked_payload
before update of status on public.leaderboard_runs
for each row
when (new.status in ('verified', 'disqualified') and new.submitted_at is not null)
execute function private.strip_completed_ranked_payload();

create or replace function private.maintain_ranked_runs(
  delete_limit integer default 2000,
  compact_limit integer default 500
)
returns table (
  rows_deleted bigint,
  ranked_starts_preserved bigint,
  payloads_compacted bigint
)
language sql
set search_path = pg_catalog
as $$
  with expired_batch as (
    select run.id
    from public.leaderboard_runs as run
    where run.submitted_at is null
      -- Preserve recent player IDs for the rolling weekly player count.
      and (run.starts_at is null or run.starts_at < now() - interval '7 days')
      and (
        run.status = 'expired'
        or (run.status = 'prepared' and run.prepared_expires_at < now())
        or (
          run.status = 'active'
          and run.ends_at is not null
          and greatest(
            run.ends_at + interval '30 seconds',
            coalesce(run.activated_at, run.starts_at) + interval '30 seconds'
          ) < now()
        )
      )
    limit least(2000, greatest(0, delete_limit))
    for update skip locked
  ), deleted as (
    delete from public.leaderboard_runs as run
    using expired_batch
    where run.id = expired_batch.id
    returning run.starts_at
  ), deleted_counts as (
    select count(*) as rows_deleted, count(starts_at) as starts_preserved
    from deleted
  ), saved as (
    insert into private.ranked_cleanup_totals as totals
      (singleton, deleted_expired_rows, deleted_ranked_starts)
    select true, rows_deleted, starts_preserved
    from deleted_counts
    where rows_deleted > 0
    on conflict (singleton) do update
    set deleted_expired_rows = totals.deleted_expired_rows + excluded.deleted_expired_rows,
        deleted_ranked_starts = totals.deleted_ranked_starts + excluded.deleted_ranked_starts
    returning 1
  ), completed_batch as (
    select run.id
    from public.leaderboard_runs as run
    where run.status in ('verified', 'disqualified')
      and run.submitted_at is not null
      and (run.questions <> '[]'::jsonb or run.answer_key <> '[]'::jsonb)
    limit least(500, greatest(0, compact_limit))
    for update skip locked
  ), compacted as (
    update public.leaderboard_runs as run
    set questions = '[]'::jsonb, answer_key = '[]'::jsonb
    from completed_batch
    where run.id = completed_batch.id
    returning 1
  )
  select deleted_counts.rows_deleted, deleted_counts.starts_preserved,
         (select count(*) from compacted)
  from deleted_counts;
$$;

create table if not exists private.multiplayer_match_completions (
  room_id uuid not null,
  match_id uuid not null,
  mode text not null check (mode in ('versus', 'claim', 'tug', 'target')),
  completed_at timestamptz not null default now(),
  primary key (room_id, match_id)
);

create or replace view private.sitewide_stats_current as
with profile_totals as (
  select coalesce(sum(total_games), 0) as total_games_played_tracked,
         coalesce(sum(total_questions), 0) as total_questions_answered_correctly_tracked
  from public.profiles
), registered as (
  select id from auth.users where is_anonymous is not true
), recent_players as (
  select user_id from public.games where created_at >= now() - interval '7 days'
  union
  select user_id from public.leaderboard_runs where starts_at >= now() - interval '7 days'
), ranked as (
  select count(*) filter (where starts_at is not null) as retained_starts,
         count(*) filter (where submitted_at is not null) as ranked_games_completed,
         count(*) filter (where status = 'verified') as ranked_games_eligible
  from public.leaderboard_runs
), cleanup as (
  select coalesce(sum(deleted_ranked_starts), 0)::bigint as ranked_starts_preserved,
         coalesce(sum(deleted_expired_rows), 0)::bigint as expired_ranked_rows_pruned
  from private.ranked_cleanup_totals
), multiplayer as (
  select count(*) filter (where mode = 'versus') as versus_games_played,
         count(*) filter (where mode <> 'versus') as party_games_played
  from private.multiplayer_match_completions
)
select
  now() as captured_at,
  (select count(*) from registered) as unique_registered_accounts,
  (select count(*) from recent_players join registered on registered.id = recent_players.user_id)
    as weekly_active_registered_players,
  profile_totals.*,
  (select count(*) from public.games) as solo_sessions_logged,
  -- These are storage rows. An answer can occupy more than one category row.
  (select count(*) from public.question_responses) as question_response_rows,
  ranked.retained_starts + cleanup.ranked_starts_preserved as ranked_games_started,
  ranked.ranked_games_completed,
  ranked.ranked_games_eligible,
  (select count(*) from public.leaderboard) as leaderboard_entries,
  (select count(*) from public.versus_rooms where expires_at > now()) as current_multiplayer_room_reservations,
  multiplayer.versus_games_played,
  multiplayer.party_games_played,
  cleanup.ranked_starts_preserved,
  cleanup.expired_ranked_rows_pruned
from profile_totals cross join ranked cross join cleanup cross join multiplayer;

create table if not exists private.sitewide_stats_daily (
  snapshot_date date primary key,
  captured_at timestamptz not null,
  unique_registered_accounts bigint not null,
  weekly_active_registered_players bigint not null,
  total_games_played_tracked bigint not null,
  total_questions_answered_correctly_tracked bigint not null,
  solo_sessions_logged bigint not null,
  question_response_rows bigint not null,
  ranked_games_started bigint not null,
  ranked_games_completed bigint not null,
  ranked_games_eligible bigint not null,
  leaderboard_entries bigint not null,
  current_multiplayer_room_reservations bigint not null,
  versus_games_played bigint,
  party_games_played bigint,
  ranked_starts_preserved bigint not null,
  expired_ranked_rows_pruned bigint not null
);

create or replace function private.capture_sitewide_stats()
returns date
language sql
set search_path = pg_catalog
as $$
  insert into private.sitewide_stats_daily (
    snapshot_date, captured_at, unique_registered_accounts, weekly_active_registered_players,
    total_games_played_tracked, total_questions_answered_correctly_tracked,
    solo_sessions_logged, question_response_rows, ranked_games_started, ranked_games_completed,
    ranked_games_eligible, leaderboard_entries, current_multiplayer_room_reservations,
    versus_games_played, party_games_played, ranked_starts_preserved, expired_ranked_rows_pruned
  )
  select
    (captured_at at time zone 'UTC')::date, captured_at, unique_registered_accounts,
    weekly_active_registered_players, total_games_played_tracked,
    total_questions_answered_correctly_tracked, solo_sessions_logged, question_response_rows,
    ranked_games_started, ranked_games_completed, ranked_games_eligible, leaderboard_entries,
    current_multiplayer_room_reservations, versus_games_played, party_games_played,
    ranked_starts_preserved, expired_ranked_rows_pruned
  from private.sitewide_stats_current
  on conflict (snapshot_date) do nothing
  returning snapshot_date;
$$;

revoke all on private.ranked_cleanup_totals, private.multiplayer_match_completions,
  private.sitewide_stats_current, private.sitewide_stats_daily
  from public, anon, authenticated;
revoke all on function private.strip_completed_ranked_payload(),
  private.maintain_ranked_runs(integer, integer), private.capture_sitewide_stats()
  from public, anon, authenticated;

commit;

-- Capture outside the DDL transaction so the table lock is already released.
select private.capture_sitewide_stats();
