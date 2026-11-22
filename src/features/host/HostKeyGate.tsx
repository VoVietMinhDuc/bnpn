// Cổng nhập host key (dùng chung cho /host và /control). Key được kiểm tra với server trước khi lưu
// vào máy, lần sau mở lại không phải nhập. Server từ chối (đổi key / reset) => quay lại form này.

import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { getHostDashboard } from "@/lib/api/game";
import { KEYS, storage } from "@/lib/storage";
import { Button } from "@/shared/components/Button";
import { Logo } from "@/shared/components/Logo";

export function HostKeyGate({ title, children }: { title: string; children: (key: string, logout: () => void) => ReactNode }) {
  const [key, setKey] = useState<string | null>(() => storage.get(KEYS.hostKey));
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const logout = useCallback(() => {
    storage.remove(KEYS.hostKey);
    setKey(null);
    setError("Host key không còn hợp lệ, nhập lại nhé.");
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const k = input.trim();
    if (!k || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await getHostDashboard(k, 0, { retries: 2 });
      if (r.ok) {
        storage.set(KEYS.hostKey, k);
        setKey(k);
      } else setError(r.code === "unauthorized" ? "Sai host key." : `Lỗi: ${r.code}`);
    } catch {
      setError("Không kết nối được máy chủ.");
    } finally {
      setBusy(false);
    }
  }

  if (key) return <>{children(key, logout)}</>;

  return (
    <main className="min-h-screen-safe px-safe py-safe mx-auto flex w-full max-w-sm flex-col items-center justify-center gap-5 text-center">
      <Logo className="w-40 max-w-[50vw]" />
      <h1 className="font-display text-2xl">{title}</h1>
      <form onSubmit={onSubmit} className="flex w-full flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-left">
          <span className="font-bold">Host key</span>
          <input
            type="password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoComplete="current-password"
            className="w-full rounded-xl border-2 border-ink bg-paper px-4 py-3 text-ink focus:outline-none focus:ring-4 focus:ring-sun"
          />
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-sun px-3 py-2 font-bold text-ink">
            {error}
          </p>
        )}
        <Button type="submit" disabled={!input.trim() || busy}>
          {busy ? "Đang kiểm tra…" : "Vào"}
        </Button>
      </form>
    </main>
  );
}
