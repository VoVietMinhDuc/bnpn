// Đọc cấu hình từ biến môi trường (chấp nhận cả VITE_* lẫn NEXT_PUBLIC_*).
const env = import.meta.env;

const supabaseUrl: string | undefined = env.VITE_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey: string | undefined =
  env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const restOverride: string | undefined = env.VITE_REST_URL;

export const config = {
  /** Gốc REST: Supabase => <url>/rest/v1, hoặc PostgREST cục bộ nếu đặt VITE_REST_URL. */
  restUrl: (restOverride ?? (supabaseUrl ? `${supabaseUrl.replace(/\/$/, "")}/rest/v1` : "")).replace(/\/$/, ""),
  publishableKey: publishableKey ?? "",
} as const;

export function assertConfig() {
  if (!config.restUrl) {
    throw new Error("Thiếu VITE_SUPABASE_URL (hoặc NEXT_PUBLIC_SUPABASE_URL) trong .env");
  }
}
