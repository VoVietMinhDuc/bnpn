-- =============================================================================
-- Giới hạn tối đa 90 người chơi mỗi lượt thi.
--   - Người MỚI thứ 91 trở đi: { ok: false, code: 'room_full' }.
--   - Người đã có (nhập lại đúng SĐT/MSSV khi đổi máy / xóa trình duyệt): vẫn vào lại được.
--   - Chống vượt giới hạn khi nhiều người bấm cùng lúc: khóa dòng `games` để các lượt vào
--     phòng MỚI xếp hàng lần lượt (mỗi lượt vài mili-giây, 90 người không đáng kể).
-- Giới hạn đọc từ app_config('max_players'), mặc định 90.
-- =============================================================================

insert into public.app_config (key, value) values ('max_players', '90')
  on conflict (key) do nothing;

create or replace function public.join_game(p_name text, p_school text, p_contact text)
returns json
language plpgsql security definer
set search_path = public, private
as $$
declare
  v_name    text := btrim(coalesce(p_name, ''));
  v_school  text := btrim(coalesce(p_school, ''));
  v_contact text := btrim(coalesce(p_contact, ''));
  v_norm    text;
  v_token   uuid;
  v_status  text;
  v_max     int;
begin
  v_norm := lower(regexp_replace(v_contact, '[\s.\-]', '', 'g'));

  if length(v_name) not between 1 and 60
     or length(v_school) not between 1 and 60
     or length(v_norm) not between 3 and 30 then
    return json_build_object('ok', false, 'code', 'invalid_input');
  end if;

  -- Người đã có: cập nhật tên/trường, trả lại token cũ (không tính vào giới hạn)
  update players set name = v_name, school = v_school
  where contact_norm = v_norm
  returning token into v_token;
  if found then
    return json_build_object('ok', true, 'token', v_token, 'resumed', true);
  end if;

  -- Người mới: xếp hàng (khóa dòng games) rồi mới đếm => không bao giờ vượt giới hạn
  select status into v_status from games where id = 1 for update;
  if v_status = 'ended' then
    return json_build_object('ok', false, 'code', 'ended');
  end if;

  select coalesce((select value::int from app_config where key = 'max_players'), 90) into v_max;
  if (select count(*) from players) >= v_max then
    return json_build_object('ok', false, 'code', 'room_full', 'max', v_max);
  end if;

  insert into players (name, school, contact, contact_norm)
  values (v_name, v_school, v_contact, v_norm)
  on conflict (contact_norm) do update set name = excluded.name, school = excluded.school
  returning token into v_token;

  return json_build_object('ok', true, 'token', v_token, 'resumed', false);
end
$$;

grant execute on function public.join_game(text, text, text) to anon, authenticated;

-- Host đổi giới hạn (chỉ dùng cho test tải: tạm nới lên 200 rồi trả về 90). Cần host key.
create or replace function public.set_max_players(p_key text, p_max int)
returns json
language plpgsql security definer
set search_path = public, private
as $$
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if p_max is null or p_max not between 1 and 1000 then
    return json_build_object('ok', false, 'code', 'invalid_input');
  end if;
  insert into app_config (key, value) values ('max_players', p_max::text)
    on conflict (key) do update set value = excluded.value;
  return json_build_object('ok', true, 'max', p_max);
end
$$;

revoke execute on function public.set_max_players(text, int) from public;
grant execute on function public.set_max_players(text, int) to anon, authenticated;
