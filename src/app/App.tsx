import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { DialogProvider } from "@/shared/components/DialogProvider";
import { FullScreenMessage } from "@/shared/components/FullScreenMessage";

// Mỗi trang tách bundle riêng: điện thoại chỉ tải phần /play, không tải code màn hình Host (QR…).
const PlayPage = lazy(() => import("@/features/play/PlayPage"));
const HostPage = lazy(() => import("@/features/host/HostPage"));
const ControlPage = lazy(() => import("@/features/control/ControlPage"));

export function App() {
  return (
    <BrowserRouter>
      <DialogProvider>
      <Suspense
        fallback={
          <div data-suspense>
            <FullScreenMessage title="Đang tải…" />
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<Navigate to="/play" replace />} />
          <Route path="/play" element={<PlayPage />} />
          <Route path="/host" element={<HostPage />} />
          <Route path="/control" element={<ControlPage />} />
          <Route path="*" element={<FullScreenMessage title="Không tìm thấy trang" />} />
        </Routes>
      </Suspense>
      </DialogProvider>
    </BrowserRouter>
  );
}
