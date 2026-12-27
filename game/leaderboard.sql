-- Shared leaderboard for the catching game. Run once on the Supabase project the game points at.
-- The table is closed to the public API; players only reach it through the two functions below.

create table public.catcher_scores (
  player     uuid primary key,              -- random id kept in the player's browser, never returned
  name       text not null check (name ~ '^[[:alnum:]][[:alnum:] ._-]{0,11}$'),
  score      integer not null check (score between 1 and 9999),
  scored_at  timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index catcher_scores_rank on public.catcher_scores (score desc, scored_at);
create index catcher_scores_recent on public.catcher_scores (updated_at);

alter table public.catcher_scores enable row level security;
revoke all on public.catcher_scores from public, anon, authenticated;

-- Top 10 nicknames (capitals ignored), each with its best score. The caller's own is marked.
create function public.catcher_top(p_player uuid default null)
returns table (place bigint, name text, score integer, me boolean)
language sql stable security definer set search_path = ''
as $$
  select row_number() over (order by b.score desc, b.scored_at), b.name, b.score, b.me
  from (
    select distinct on (lower(s.name)) s.name, s.score, s.scored_at,
           coalesce(bool_or(s.player = p_player) over (partition by lower(s.name)), false) as me
    from public.catcher_scores s
    order by lower(s.name), s.score desc, s.scored_at
  ) b
  order by b.score desc, b.scored_at
  limit 10
$$;

-- Saves a score, keeping each player's best, and returns the nickname's place.
create function public.catcher_submit(p_player uuid, p_name text, p_score integer)
returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_place bigint;
begin
  -- Shared limit so a script can't flood the table.
  if (select count(*) from public.catcher_scores where updated_at > now() - interval '1 minute') >= 60 then
    raise exception 'Too many scores right now, try again in a minute';
  end if;

  insert into public.catcher_scores as s (player, name, score)
  values (p_player, btrim(p_name), p_score)
  on conflict (player) do update set
    name = excluded.name,
    scored_at = case when excluded.score > s.score then now() else s.scored_at end,
    score = greatest(s.score, excluded.score),
    updated_at = now();

  select r.place into v_place from (
    select b.nick, row_number() over (order by b.score desc, b.scored_at) as place
    from (
      select distinct on (lower(s.name)) lower(s.name) as nick, s.score, s.scored_at
      from public.catcher_scores s
      order by lower(s.name), s.score desc, s.scored_at
    ) b
  ) r where r.nick = lower(btrim(p_name));

  -- Keep the table small.
  delete from public.catcher_scores where player in (
    select s.player from public.catcher_scores s
    order by s.score desc, s.scored_at offset 1000
  );
  return v_place;
end
$$;

revoke all on function public.catcher_top(uuid) from public;
revoke all on function public.catcher_submit(uuid, text, integer) from public;
grant execute on function public.catcher_top(uuid) to anon, authenticated;
grant execute on function public.catcher_submit(uuid, text, integer) to anon, authenticated;
