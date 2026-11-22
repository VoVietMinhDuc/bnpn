-- =============================================================================
-- Mã vào phòng (một mã chung, phát tại quầy check-in cho người có vé).
--   - Mọi lượt vào phòng (kể cả người cũ vào lại khi đổi máy) phải đúng mã.
--   - Mã KHÔNG hiện trên màn LED (khán giả thấy). BTC xem / đổi trên /control (cần host key).
--   - Mã rỗng = tắt kiểm tra (ai thấy QR cũng vào được).
--   - Mặc định: tạo sẵn 1 mã ngẫu nhiên 4 chữ số.
-- ⚠️ Chạy SAU file 004 (file này thay join_game 3 tham số bằng bản 4 tham số có mã phòng).
--    Bản cũ bị XÓA để không ai gọi thẳng được mà bỏ qua mã.
-- =============================================================================

insert into public.app_config (key, value)
values ('room_code', lpad(floor(random() * 10000)::int::text, 4, '0'))
on conflict (key) do nothing;

-- Chuẩn hóa mã (bỏ khoảng trắng, chữ in hoa). Helper nội bộ => schema private, không lộ qua API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create or replace function private.norm_room_code(p text)
returns text language sql immutable as $$ select upper(regexp_replace(coalesce(p, ''), '\s', '', 'g')) $$;
revoke execute on function private.norm_room_code(text) from public, anon, authenticated;

drop function if exists public.join_game(text, text, text);

create function public.join_game(p_name text, p_school text, p_contact text, p_room_code text)
returns json
language plpgsql security definer
set search_path = public, private
as $$
declare
  v_name     text := btrim(coalesce(p_name, ''));
  v_school   text := btrim(coalesce(p_school, ''));
  v_contact  text := btrim(coalesce(p_contact, ''));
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
     or length(v_norm) not between 3 and 30 then
    return json_build_object('ok', false, 'code', 'invalid_input');
  end if;

  -- 3. Người đã có: trả lại token cũ (không tính vào giới hạn)
  update players set name = v_name, school = v_school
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

  insert into players (name, school, contact, contact_norm)
  values (v_name, v_school, v_contact, v_norm)
  on conflict (contact_norm) do update set name = excluded.name, school = excluded.school
  returning token into v_token;

  return json_build_object('ok', true, 'token', v_token, 'resumed', false);
end
$$;

-- BTC xem mã phòng hiện tại
create or replace function public.get_room_code(p_key text)
returns json
language plpgsql stable security definer
set search_path = public, private
as $$
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;
  return json_build_object('ok', true, 'room_code',
    coalesce((select norm_room_code(value) from app_config where key = 'room_code'), ''));
end
$$;

-- BTC đổi mã phòng: 4–8 ký tự chữ/số, hoặc rỗng để tắt kiểm tra
create or replace function public.set_room_code(p_key text, p_code text)
returns json
language plpgsql security definer
set search_path = public, private
as $$
declare
  v_code text := norm_room_code(p_code);
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if v_code <> '' and v_code !~ '^[A-Z0-9]{4,8}$' then
    return json_build_object('ok', false, 'code', 'invalid_input');
  end if;
  insert into app_config (key, value) values ('room_code', v_code)
    on conflict (key) do update set value = excluded.value;
  return json_build_object('ok', true, 'room_code', v_code);
end
$$;

revoke execute on function public.join_game(text, text, text, text) from public;
revoke execute on function public.get_room_code(text) from public;
revoke execute on function public.set_room_code(text, text) from public;
grant execute on function public.join_game(text, text, text, text) to anon, authenticated;
grant execute on function public.get_room_code(text) to anon, authenticated;
grant execute on function public.set_room_code(text, text) to anon, authenticated;
