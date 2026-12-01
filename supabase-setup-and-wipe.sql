-- 회피의 달인 · 서버 한 번에 준비 + 전체 초기화 (2026-12-01). 여러 번 실행해도 괜찮다.
-- 1) 랭킹 함수·칸 (v4)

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

alter table public.players add column if not exists best_skill text;
alter table public.players add column if not exists best_passive text;
grant select (best_skill, best_passive) on public.players to anon, authenticated;

create or replace function public.submit_score(p_device uuid, p_score int, p_time real, p_skill text default null, p_passive text default null)
returns int language plpgsql security definer set search_path = public as $$
declare me players; r int;
begin
  if p_score < 0 or p_score > 3000 or p_time < 0 or p_score > p_time * 4 + 10 then
    raise exception 'bad score';
  end if;
  if p_skill is not null and char_length(p_skill) > 16 then p_skill := null; end if;
  if p_passive is not null and char_length(p_passive) > 16 then p_passive := null; end if;
  update players set best = p_score, best_time = p_time, best_skill = p_skill, best_passive = p_passive, updated_at = now()
    where device = p_device and (p_score > best or (p_score = best and p_time < best_time));
  select * into me from players where device = p_device;
  if not found or me.best <= 0 then return 0; end if;
  select count(*) + 1 into r from players p
    where p.best > me.best or (p.best = me.best and p.best_time < me.best_time);
  return r;
end $$;
revoke all on function public.submit_score(uuid, int, real, text, text) from public;
grant execute on function public.submit_score(uuid, int, real, text, text) to anon, authenticated;


-- 2) Google 계정 저장 표
create table if not exists public.saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  device uuid,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.saves enable row level security;

-- 자기 저장본만 읽고 쓸 수 있다
drop policy if exists "saves: read own" on public.saves;
drop policy if exists "saves: insert own" on public.saves;
drop policy if exists "saves: update own" on public.saves;
create policy "saves: read own" on public.saves for select to authenticated using (auth.uid() = user_id);
create policy "saves: insert own" on public.saves for insert to authenticated with check (auth.uid() = user_id);
create policy "saves: update own" on public.saves for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.saves from anon;
grant select, insert, update on public.saves to authenticated;

-- 3) 전체 초기화
delete from public.saves;
delete from public.players;
do $$ begin
  if to_regclass('public.season_scores') is not null then execute 'delete from public.season_scores'; end if;
end $$;
delete from auth.users;

-- 확인: 셋 다 0이면 완료
select (select count(*) from public.players) as 랭킹,
       (select count(*) from public.saves)   as 저장,
       (select count(*) from auth.users)     as 계정;
