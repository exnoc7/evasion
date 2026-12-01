-- 회피의 달인 랭킹 업데이트 v2: 최고 기록을 낸 판의 스킬·패시브를 함께 저장
-- Supabase SQL Editor에 통째로 붙여넣고 Run. 여러 번 실행해도 괜찮다.

alter table public.players add column if not exists best_skill text;
alter table public.players add column if not exists best_passive text;
grant select (best_skill, best_passive) on public.players to anon, authenticated;

-- 예전 3칸짜리 함수는 지우고 빌드 칸이 붙은 새 함수로 바꾼다
drop function if exists public.submit_score(uuid, int, real);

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
  if not found then return 0; end if;
  if me.best <= 0 then return 0; end if;
  select count(*) + 1 into r from players p
    where p.best > me.best or (p.best = me.best and p.best_time < me.best_time);
  return r;
end $$;

revoke all on function public.submit_score(uuid, int, real, text, text) from public;
grant execute on function public.submit_score(uuid, int, real, text, text) to anon, authenticated;
