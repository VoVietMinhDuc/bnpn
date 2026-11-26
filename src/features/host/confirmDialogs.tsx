// Nội dung popup xác nhận dùng chung cho màn Host (LED) và /control – để 2 nơi giống hệt nhau.
import type { useDialog } from "@/shared/components/DialogProvider";

type Dialog = ReturnType<typeof useDialog>;

export const confirmStart = (dialog: Dialog, players: number) =>
  dialog.confirm({
    title: "Bắt đầu cuộc thi?",
    message: (
      <>
        <b>{players} người</b> đang trong phòng. Sau 5 giây đếm ngược, tất cả điện thoại sẽ mở đề cùng lúc.
      </>
    ),
    confirmLabel: "Bắt đầu",
  });

export const confirmEnd = (dialog: Dialog) =>
  dialog.confirm({
    title: "Kết thúc cuộc thi?",
    message: "Mọi điện thoại sẽ khóa thao tác và kết quả được chốt. Không thể tiếp tục lại.",
    confirmLabel: "Kết thúc",
    confirmVariant: "danger",
  });

/** Trả về true nếu người dùng đã gõ RESET và bấm xác nhận. */
export const confirmReset = async (dialog: Dialog) =>
  (await dialog.prompt({
    title: "Reset phòng?",
    message: (
      <>
        Xóa <b>TOÀN BỘ</b> người chơi và kết quả, đưa về phòng chờ trống. Không khôi phục được. Cần giữ kết quả thì <b>tải CSV trước</b>.
      </>
    ),
    placeholder: "Gõ RESET để xác nhận",
    requireText: "RESET",
    transform: (v) => v.toUpperCase(),
    confirmLabel: "Reset",
  })) !== null;
