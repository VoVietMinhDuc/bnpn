import { useEffect } from "react";

/** Bật co giãn cỡ chữ theo bề ngang màn hình (dùng cho màn hình chiếu LED). */
export function useLedScale() {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("led-root");
    return () => html.classList.remove("led-root");
  }, []);
}
