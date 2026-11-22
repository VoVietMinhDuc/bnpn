/** Báo nhẹ khi đang gửi lại vì mạng chập chờn (không chặn thao tác). */
export function ConnectionBanner({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-50 bg-sun px-4 pt-[max(0.25rem,env(safe-area-inset-top))] pb-1 text-center text-sm font-bold text-ink">
      Mạng chập chờn, đang gửi lại…
    </div>
  );
}
