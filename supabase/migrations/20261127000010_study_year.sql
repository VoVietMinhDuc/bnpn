-- =============================================================================
-- Thêm câu hỏi lúc vào phòng: "Bạn là sinh viên năm mấy?"
--   Giá trị lưu: '1' | '2' | '3' | '4+' (4+ = từ năm 4 trở lên). Cột players.study_year.
--   - Web mới BẮT BUỘC chọn. Server vẫn nhận lượt vào phòng KHÔNG có năm học (web cũ còn
--     mở trên máy ai đó, test tải…) => lưu null, không lỗi. Gửi giá trị lạ => invalid_input.
--   - Người cũ vào lại: cập nhật năm học nếu có gửi, không gửi thì giữ nguyên.
--   - BTC thấy năm học ở danh sách người chơi (/control) và file CSV kết quả.
--
-- ⚠️ Chạy SAU 009. Chạy lại nhiều lần vẫn an toàn. Không xóa dữ liệu.
-- =============================================================================

alter table public.players add column if not exists study_year text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'players_study_year_check') then
    alter table public.players
      add constraint players_study_year_check check (study_year in ('1', '2', '3', '4+'));
  end if;
end
$$;

-- Thay bản 4 tham số bằng bản 5 tham số (p_study_year có mặc định null) => web cũ gọi 4 tham số
-- vẫn khớp đúng 1 hàm. Không giữ 2 bản song song (PostgREST sẽ báo trùng hàm).
drop function if exists public.join_game(text, text, text, text);

create or replace function public.join_game(
  p_name text, p_school text, p_contact text, p_room_code text, p_study_year text default null)
returns json
language plpgsql security definer
set search_path = public, private
as $$
declare
  v_name     text := btrim(coalesce(p_name, ''));
  v_school   text := btrim(coalesce(p_school, ''));
  v_contact  text := btrim(coalesce(p_contact, ''));
  v_year     text := nullif(btrim(coalesce(p_study_year, '')), '');
  v_norm     text;
  v_expected text;
  v_token    uuid;
  v_status   text;
  v_max      int;
begin
  -- 1. Mã phòng (kiểm tra TRƯỚC mọi thứ khác)
  select norm_room_code(value) into v_expected from app_config where key = 'room_code';
  if coalesce(v_expected, '') <> '' and norm_room_code(p_room_code) <> v_expected then
    return json_build_object('ok', false, 'code', 'wrong_room_code');
  end if;

  -- 2. Thông tin nhập
  v_norm := lower(regexp_replace(v_contact, '[\s.\-]', '', 'g'));
  if length(v_name) not between 1 and 60
     or length(v_school) not between 1 and 60
     or length(v_norm) not between 3 and 30
     or (v_year is not null and v_year not in ('1', '2', '3', '4+')) then
    return json_build_object('ok', false, 'code', 'invalid_input');
  end if;

  -- 3. Người đã có: trả lại token cũ (không tính vào giới hạn)
  update players set name = v_name, school = v_school, study_year = coalesce(v_year, study_year)
  where contact_norm = v_norm
  returning token into v_token;
  if found then
    return json_build_object('ok', true, 'token', v_token, 'resumed', true);
  end if;

  -- 4. Người mới: xếp hàng (khóa dòng games) rồi mới đếm => không vượt giới hạn 90
  select status into v_status from games where id = 1 for update;
  if v_status = 'ended' then
    return json_build_object('ok', false, 'code', 'ended');
  end if;
  select coalesce((select value::int from app_config where key = 'max_players'), 90) into v_max;
  if (select count(*) from players) >= v_max then
    return json_build_object('ok', false, 'code', 'room_full', 'max', v_max);
  end if;

  insert into players (name, school, contact, contact_norm, study_year)
  values (v_name, v_school, v_contact, v_norm, v_year)
  on conflict (contact_norm) do update
    set name = excluded.name, school = excluded.school,
        study_year = coalesce(excluded.study_year, players.study_year)
  returning token into v_token;

  return json_build_object('ok', true, 'token', v_token, 'resumed', false);
end
$$;

-- Danh sách người chơi cho BTC: thêm năm học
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
                'study_year', p.study_year,
                'stage', p.stage, 'correct_count', p.correct_count, 'wrong_count', p.wrong_count,
                'finished', p.finished_at is not null, 'joined_at', p.joined_at)
              order by p.joined_at)
       from players p), '[]'::json)
  );
end
$$;

-- Bảng xếp hạng cuối (công bố + CSV): thêm năm học. Không đổi _leaderboard (luật xếp hạng giữ nguyên).
create or replace function public.get_final_results(p_key text)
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
    'results', coalesce(
      (select json_agg((to_jsonb(l) || jsonb_build_object('study_year', p.study_year)) order by l.rank)
       from _leaderboard() l left join players p on p.id = l.player_id),
      '[]'::json)
  );
end
$$;

revoke execute on function public.join_game(text, text, text, text, text) from public;
revoke execute on function public.list_players(text) from public;
revoke execute on function public.get_final_results(text) from public;
grant execute on function public.join_game(text, text, text, text, text) to anon, authenticated;
grant execute on function public.list_players(text) to anon, authenticated;
grant execute on function public.get_final_results(text) to anon, authenticated;
