-- 회피의 달인 랭킹 v3: 매주 시즌 + 칭호
-- Supabase SQL Editor에 통째로 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- 시즌: 매주 월요일 새벽 5시(한국 시간)에 새 시즌. 시즌 2 = 2026-11-30(월) 05:00 시작.
-- 순위: 점수가 높을수록 위, 점수가 같으면 버틴 시간이 짧을수록 위(같은 점수를 더 빨리 = 패링을 더 많이 했다).
-- 칭호: 지난 시즌 1위 = 천하제일, 2~10위 = 무림10대고수.
-- 수련 랭킹: 누적 수련치(내공). 시즌과 상관없이 계속 쌓인다.
-- (예전에 이 파일을 한 번 실행했어도 다시 실행하면 새 부분만 더해진다)
-- 서버가 시즌을 알아서 계산하므로 매주 따로 할 일은 없다.

create or replace function public.cur_season() returns int
language sql stable as $$
  select 2 + floor(extract(epoch from (now() - timestamptz '2026-11-30 05:00:00+09')) / 604800)::int
$$;

create table if not exists public.season_scores (
  season int not null,
  device uuid not null references public.players(device) on delete cascade,
  best int not null default 0,
  best_time real not null default 0,
  best_skill text,
  best_passive text,
  updated_at timestamptz not null default now(),
  primary key (season, device)
);
alter table public.season_scores enable row level security;
revoke all on public.season_scores from anon, authenticated;

-- 이번 시즌(2) 동안 이미 올라온 기록을 옮겨 온다
insert into public.season_scores (season, device, best, best_time, best_skill, best_passive)
  select public.cur_season(), device, best, best_time, best_skill, best_passive from public.players where best > 0
  on conflict (season, device) do nothing;

-- 기록 올리기: 이번 시즌 칸에 저장하고, 이번 시즌 순위를 돌려준다
create or replace function public.submit_score(p_device uuid, p_score int, p_time real, p_skill text default null, p_passive text default null)
returns int language plpgsql security definer set search_path = public as $$
declare s int := cur_season(); me season_scores; r int;
begin
  if p_score < 0 or p_score > 3000 or p_time < 0 or p_score > p_time * 4 + 10 then
    raise exception 'bad score';
  end if;
  if p_skill is not null and char_length(p_skill) > 16 then p_skill := null; end if;
  if p_passive is not null and char_length(p_passive) > 16 then p_passive := null; end if;
  if not exists (select 1 from players where device = p_device) then return 0; end if;
  insert into season_scores as ss (season, device, best, best_time, best_skill, best_passive)
    values (s, p_device, p_score, p_time, p_skill, p_passive)
    on conflict (season, device) do update
      set best = excluded.best, best_time = excluded.best_time, best_skill = excluded.best_skill,
          best_passive = excluded.best_passive, updated_at = now()
      where excluded.best > ss.best or (excluded.best = ss.best and excluded.best_time < ss.best_time);
  select * into me from season_scores where season = s and device = p_device;
  if not found or me.best <= 0 then return 0; end if;
  select count(*) + 1 into r from season_scores x
    where x.season = s and (x.best > me.best or (x.best = me.best and x.best_time < me.best_time));
  return r;
end $$;
revoke all on function public.submit_score(uuid, int, real, text, text) from public;
grant execute on function public.submit_score(uuid, int, real, text, text) to anon, authenticated;

-- 수련치(내공): 기기마다 누적 수련치. 줄어들지 않고 늘기만 한다
alter table public.players add column if not exists xp int not null default 0;
grant select (xp) on public.players to anon, authenticated;
create or replace function public.submit_xp(p_device uuid, p_xp int)
returns int language plpgsql security definer set search_path = public as $$
declare me players; r int;
begin
  if p_xp < 0 or p_xp > 10000000 then raise exception 'bad xp'; end if;
  update players set xp = p_xp, updated_at = now() where device = p_device and p_xp > xp;
  select * into me from players where device = p_device;
  if not found or me.xp <= 0 then return 0; end if;
  select count(*) + 1 into r from players p where p.xp > me.xp;
  return r;
end $$;
revoke all on function public.submit_xp(uuid, int) from public;
grant execute on function public.submit_xp(uuid, int) to anon, authenticated;

-- 시즌별 랭킹 (기기 ID는 안 보이고 이름만)
create or replace view public.season_ranking as
  select s.season, p.name, s.best, s.best_time, s.best_skill, s.best_passive, p.xp
  from public.season_scores s join public.players p on p.device = s.device
  where s.best > 0;
grant select on public.season_ranking to anon, authenticated;

-- 시즌별 상위 10명과 칭호
create or replace view public.season_titles as
  select season, name, rnk, case when rnk = 1 then '천하제일' else '무림10대고수' end as title
  from (
    select s.season, p.name,
           row_number() over (partition by s.season order by s.best desc, s.best_time asc) as rnk
    from public.season_scores s join public.players p on p.device = s.device
    where s.best > 0
  ) t
  where rnk <= 10;
grant select on public.season_titles to anon, authenticated;

-- 확인: 지금 시즌 번호 (2026-11-30 ~ 12-07 사이면 2)
select public.cur_season() as 지금_시즌;
