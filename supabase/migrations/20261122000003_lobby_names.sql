-- =============================================================================
-- Màn hình Host – phòng chờ hiện TÊN TẤT CẢ người đã vào (thay cho đếm theo trường).
-- get_host_dashboard trả thêm `joined`: toàn bộ người chơi theo thứ tự vào phòng (mới nhất trước),
-- tối đa 300 người (~90 người thật ≈ 3 KB mỗi lần poll, rất nhẹ).
-- Chạy được dù đã chạy hardening (helper ở schema private) hay chưa (helper ở public).
-- =============================================================================

create or replace function public.get_host_dashboard(p_key text, p_since_event bigint default 0)
returns json
language plpgsql stable security definer
set search_path = public, private
as $$
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;

  return json_build_object(
    'ok', true,
    'server_now', now(),
    'game', _game_json(),
    'total_players', (select count(*) from players),
    'by_school', coalesce(
      (select json_object_agg(school, n)
       from (select school, count(*) as n from players group by school) s), '{}'::json),
    'by_stage', coalesce(
      (select json_object_agg(stage, n)
       from (select stage, count(*) as n from players group by stage) s), '{}'::json),
    'top', coalesce(
      (select json_agg(json_build_object(
                'rank', l.rank, 'name', l.name, 'school', l.school, 'stage', l.stage,
                'correct_count', l.correct_count, 'wrong_count', l.wrong_count,
                'finished', l.finished, 'elapsed_ms', l.elapsed_ms,
                'penalty_ms', l.penalty_ms, 'rank_ms', l.rank_ms) order by l.rank)
       from (select * from _leaderboard() limit 10) l), '[]'::json),
    'recent_joins', coalesce(
      (select json_agg(json_build_object('name', j.name, 'school', j.school) order by j.joined_at desc)
       from (select name, school, joined_at from players order by joined_at desc limit 8) j),
      '[]'::json),
    -- MỚI: tên tất cả người đã vào phòng (mới nhất trước)
    'joined', coalesce(
      (select json_agg(json_build_object('id', j.id, 'name', j.name) order by j.joined_at desc, j.id)
       from (select id, name, joined_at from players order by joined_at desc limit 300) j),
      '[]'::json),
    'events', coalesce(
      (select json_agg(json_build_object(
                'id', e.id, 'kind', e.kind, 'stage', e.stage, 'name', e.name,
                'school', e.school, 'at', e.created_at) order by e.id)
       from (select ge.id, ge.kind, ge.stage, p.name, p.school, ge.created_at
             from game_events ge join players p on p.id = ge.player_id
             where ge.id > coalesce(p_since_event, 0)
             order by ge.id desc limit 30) e), '[]'::json)
  );
end
$$;

-- create or replace giữ nguyên quyền cũ; cấp lại cho chắc.
grant execute on function public.get_host_dashboard(text, bigint) to anon, authenticated;
