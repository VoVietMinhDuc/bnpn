-- =============================================================================
-- BTC quản lý người chơi (trang /control, cần host key):
--   list_players(key)            : danh sách đầy đủ (tên, trường, SĐT/MSSV, tiến độ) để tìm người
--   kick_player(key, player_id)  : XÓA người chơi khỏi phòng (tên bậy, tài khoản trùng, gian lận…)
--     - Được ở mọi giai đoạn. Xóa luôn tiến độ / lịch sử chấm / diễn biến (cascade).
--     - Trả lại 1 chỗ trong giới hạn 90. Người đó VẪN vào lại được (vd. đặt lại tên đàng hoàng).
--     - Điện thoại của họ: token hết hiệu lực => tự về màn hình vào phòng kèm thông báo.
-- Chạy được dù đã chạy hardening (helper ở schema private) hay chưa.
-- =============================================================================

create or replace function public.list_players(p_key text)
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
    'players', coalesce(
      (select json_agg(json_build_object(
                'id', p.id, 'name', p.name, 'school', p.school, 'contact', p.contact,
                'stage', p.stage, 'correct_count', p.correct_count, 'wrong_count', p.wrong_count,
                'finished', p.finished_at is not null, 'joined_at', p.joined_at)
              order by p.joined_at)
       from players p), '[]'::json)
  );
end
$$;

create or replace function public.kick_player(p_key text, p_player_id uuid)
returns json
language plpgsql security definer
set search_path = public, private
as $$
declare
  v_name text;
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;
  delete from players where id = p_player_id returning name into v_name;
  if not found then
    return json_build_object('ok', false, 'code', 'not_found');
  end if;
  return json_build_object('ok', true, 'name', v_name);
end
$$;

revoke execute on function public.list_players(text) from public;
revoke execute on function public.kick_player(text, uuid) from public;
grant execute on function public.list_players(text) to anon, authenticated;
grant execute on function public.kick_player(text, uuid) to anon, authenticated;
