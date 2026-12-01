-- 회피의 달인 랭킹 v4: 내공 랭킹 + 역대 최고 기록 랭킹 (시즌제 보류)
-- Supabase SQL Editor에 통째로 붙여넣고 Run. 여러 번 실행해도 괜찮다.
-- 점수 랭킹: players 표의 한 판 최고 기록. 점수가 같으면 버틴 시간이 짧은 쪽이 위.
-- 내공 랭킹: players 표의 누적 수련치(xp). 화면에는 내공 N년으로만 보인다.

-- 내공(누적 수련치)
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

-- 최고 기록 올리기 (players 표에 바로 저장)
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

-- 확인: 내공이 올라간 사람 수
select count(*) as 내공_올린_사람 from public.players where xp > 0;
