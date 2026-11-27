// Xuất kết quả ra CSV để BTC lưu và đối chiếu khi trao giải.
// Có BOM để Excel đọc đúng tiếng Việt; thời gian ghi tới mili-giây.
import { studyYearLabel } from "./studyYear";

export interface CsvResultRow {
  rank: number;
  name: string;
  school: string;
  study_year?: string | null;
  contact: string;
  finished: boolean;
  correct_count: number;
  wrong_count: number;
  elapsed_ms: number | null;
  penalty_ms: number;
  rank_ms: number | null;
}

/** 83456 => "01:23.456" */
export function formatMsPrecise(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return "";
  const total = Math.max(0, Math.round(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const milli = total % 1000;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(milli).padStart(3, "0")}`;
}

function cell(v: string | number): string {
  const s = String(v);
  // Chặn "CSV injection": ô bắt đầu bằng = + - @ bị Excel hiểu là công thức
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function resultsToCsv(rows: readonly CsvResultRow[]): string {
  const header = ["Hạng", "Họ tên", "Trường", "Năm học", "SĐT/MSSV", "Về đích", "Số ý đúng (/35)", "Số lần sai", "Thời gian làm bài", "Phạt (giây)", "Tổng thời gian xếp hạng"];
  const lines = rows.map((r) =>
    [
      r.rank,
      r.name,
      r.school,
      studyYearLabel(r.study_year),
      r.contact,
      r.finished ? "Có" : "Chưa",
      r.correct_count,
      r.wrong_count,
      formatMsPrecise(r.elapsed_ms),
      r.penalty_ms / 1000,
      formatMsPrecise(r.rank_ms),
    ]
      .map(cell)
      .join(","),
  );
  return "﻿" + [header.map(cell).join(","), ...lines].join("\r\n");
}

/** Tải file về máy (chạy trên trình duyệt). */
export function downloadText(filename: string, text: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
