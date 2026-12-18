-- Run after multiplayer_stats.sql so each Versus rematch can be counted separately.
begin;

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
      (p_mode = 'versus' and room.status = 'active'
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

commit;
