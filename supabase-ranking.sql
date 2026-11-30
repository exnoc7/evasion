-- 회피의 달인 랭킹 설정
-- Supabase 프로젝트의 SQL Editor에 이 파일 내용을 통째로 붙여넣고 Run을 누르면 된다.
-- 한 사람(한 기기)당 한 줄만 저장하고, 최고 기록이 오를 때만 바뀐다.

create table if not exists public.players (
  device     uuid primary key,
  name       text not null check (char_length(name) between 2 and 8),
  best       int  not null default 0,
  best_time  real not null default 0,
  updated_at timestamptz not null default now()
);

-- 이름은 대소문자 구분 없이 겹치지 않게
create unique index if not exists players_name_uniq on public.players (lower(name));
create index if not exists players_rank on public.players (best desc, best_time asc);

-- 누구나 랭킹(이름·점수·시간)은 볼 수 있지만, 기기 ID는 볼 수 없고 직접 쓰기도 못 한다
alter table public.players enable row level security;
drop policy if exists "anyone can read ranking" on public.players;
create policy "anyone can read ranking" on public.players for select using (true);
revoke all on public.players from anon, authenticated;
grant select (name, best, best_time, updated_at) on public.players to anon, authenticated;

-- 이름 정하기 / 바꾸기: 'ok', 'taken'(이미 있음), 'bad'(길이 오류)
create or replace function public.set_name(p_device uuid, p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare n text := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
begin
  if n is null or char_length(n) < 2 or char_length(n) > 8 then return 'bad'; end if;
  if exists (select 1 from players where lower(name) = lower(n) and device <> p_device) then return 'taken'; end if;
  insert into players (device, name) values (p_device, n)
  on conflict (device) do update set name = excluded.name;
  return 'ok';
exception when unique_violation then return 'taken';
end $$;

-- 기록 올리기: 지금 최고 기록보다 높을 때만 바뀐다. 돌려주는 값은 내 순위(이름이 없으면 0)
create or replace function public.submit_score(p_device uuid, p_score int, p_time real)
returns int language plpgsql security definer set search_path = public as $$
declare me players; r int;
begin
  -- 말이 안 되는 점수는 받지 않는다 (초당 4점 넘게, 또는 3000점 초과)
  if p_score < 0 or p_score > 3000 or p_time < 0 or p_score > p_time * 4 + 10 then
    raise exception 'bad score';
  end if;
  update players set best = p_score, best_time = p_time, updated_at = now()
    where device = p_device and (p_score > best or (p_score = best and p_time < best_time));
  select * into me from players where device = p_device;
  if not found then return 0; end if;
  if me.best <= 0 then return 0; end if;
  select count(*) + 1 into r from players p
    where p.best > me.best or (p.best = me.best and p.best_time < me.best_time);
  return r;
end $$;

revoke all on function public.set_name(uuid, text) from public;
revoke all on function public.submit_score(uuid, int, real) from public;
grant execute on function public.set_name(uuid, text) to anon, authenticated;
grant execute on function public.submit_score(uuid, int, real) to anon, authenticated;
