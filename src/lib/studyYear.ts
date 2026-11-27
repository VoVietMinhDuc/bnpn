// Năm học của người chơi (players.study_year). Dùng chung: form vào phòng, /control, CSV kết quả.
// value phải khớp check constraint trên server (migration 010).

export const STUDY_YEARS = [
  { value: "1", label: "Năm 1" },
  { value: "2", label: "Năm 2" },
  { value: "3", label: "Năm 3" },
  { value: "4+", label: "Năm 4 trở lên" },
] as const;

export type StudyYear = (typeof STUDY_YEARS)[number]["value"];

export const isStudyYear = (v: unknown): v is StudyYear => STUDY_YEARS.some((y) => y.value === v);

/** "4+" => "Năm 4 trở lên"; null / lạ => "" (người vào bằng web cũ, chưa có năm học) */
export const studyYearLabel = (v: string | null | undefined) => STUDY_YEARS.find((y) => y.value === v)?.label ?? "";
