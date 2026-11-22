-- =============================================================================
-- Thoát phòng (ở phòng chờ) để sửa thông tin nhập sai.
--   leave_game(token): XÓA hẳn người chơi trên server (tên biến khỏi LED, trả lại 1 chỗ
--   trong giới hạn 90, không sinh tài khoản thứ 2). Chỉ được khi Host CHƯA bấm Bắt đầu.
-- get_my_state: trả thêm SĐT/MSSV đã nhập để phòng chờ hiển thị cho người chơi tự kiểm tra.
-- Chạy được dù đã chạy hardening (helper ở schema private) hay chưa.
-- =============================================================================

create or replace function public.leave_game(p_token uuid)
returns json
language plpgsql security definer
set search_path = public, private
as $$
declare
  v_started timestamptz;
begin
  -- Khóa dòng games: không để "thoát" chen ngang đúng lúc Host bấm Bắt đầu
  select started_at into v_started from games where id = 1 for update;
  if v_started is not null then
    return json_build_object('ok', false, 'code', 'started');
  end if;
  delete from players where token = p_token;
  if not found then
    return json_build_object('ok', false, 'code', 'invalid_token');
  end if;
  return json_build_object('ok', true);
end
$$;

revoke execute on function public.leave_game(uuid) from public;
grant execute on function public.leave_game(uuid) to anon, authenticated;

create or replace function public.get_my_state(p_token uuid)
returns json
language plpgsql stable security definer
set search_path = public, private
as $$
declare
  v_p players%rowtype;
begin
  select * into v_p from players where token = p_token;
  if not found then
    return json_build_object('ok', false, 'code', 'invalid_token');
  end if;

  return json_build_object(
    'ok', true,
    'server_now', now(),
    'game', _game_json(),
    'player', json_build_object(
      'name', v_p.name,
      'school', v_p.school,
      'contact', v_p.contact,
      'stage', v_p.stage,
      'correct_count', v_p.correct_count,
      'wrong_count', v_p.wrong_count,
      'finished_at', v_p.finished_at
    ),
    'solved', coalesce(
      (select json_agg(item_id) from player_progress where player_id = v_p.id), '[]'::json)
  );
end
$$;

grant execute on function public.get_my_state(uuid) to anon, authenticated;
