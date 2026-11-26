import type { ComponentPropsWithRef } from "react";

export type ButtonVariant = "primary" | "danger" | "lime" | "sky" | "paper" | "ghost";
type Variant = ButtonVariant;

const VARIANTS: Record<Variant, string> = {
  /** Vàng (sun) – vd. BẮT ĐẦU */
  primary: "bg-sun text-ink border-ink shadow-sticker",
  /** Đỏ thương hiệu (dodo) chữ trắng – hành động dừng / không quay lại được, vd. KẾT THÚC */
  danger: "bg-dodo text-paper border-ink shadow-sticker",
  lime: "bg-lime text-ink border-ink shadow-sticker",
  sky: "bg-sky text-ink border-ink shadow-sticker",
  paper: "bg-paper text-ink border-ink shadow-sticker",
  ghost: "bg-transparent text-paper border-paper/70",
};

/** Nút kiểu "sticker" của bộ nhận diện. Vùng chạm tối thiểu 48px. */
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentPropsWithRef<"button"> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3 text-lg font-bold transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-x-0 disabled:active:translate-y-0 ${VARIANTS[variant]} ${className}`}
    />
  );
}
