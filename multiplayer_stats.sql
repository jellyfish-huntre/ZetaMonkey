-- Run in Supabase after sitewide_stats_setup.sql, before deploying the app.
-- Historical multiplayer games predate completion tracking.
begin;

create table if not exists private.multiplayer_match_completions (
  room_id uuid not null,
  match_id uuid not null,
  mode text not null check (mode in ('versus', 'claim', 'tug', 'target')),
  completed_at timestamptz not null default now(),
  primary key (room_id, match_id)
);

revoke all on private.multiplayer_match_completions from public, anon, authenticated;

create or replace function public.record_multiplayer_completion(
  p_room_id uuid,
  p_player_id uuid,
  p_match_id uuid,
  p_mode text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if p_room_id is null or p_player_id is null or p_match_id is null or p_mode is null then
    return false;
  end if;

  -- Lock the reservation against concurrent deletion until the insert commits.
  perform 1 from public.versus_rooms as room
  where room.room_id = p_room_id and room.expires_at > now()
    and (
      (p_mode = 'versus' and p_match_id = room.room_id and room.status = 'active'
        and p_player_id in (room.host_id, room.guest_id))
      or (p_mode in ('claim', 'tug', 'target') and room.status = 'waiting'
        and p_player_id = room.host_id)
    )
  for share;
  if not found then return false; end if;

  insert into private.multiplayer_match_completions (room_id, match_id, mode)
  values (p_room_id, p_match_id, p_mode)
  on conflict (room_id, match_id) do nothing;
  return true;
end;
$$;

revoke all on function public.record_multiplayer_completion(uuid, uuid, uuid, text) from public;
grant execute on function public.record_multiplayer_completion(uuid, uuid, uuid, text) to anon, authenticated;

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

revoke all on private.sitewide_stats_current from public, anon, authenticated;

commit;
