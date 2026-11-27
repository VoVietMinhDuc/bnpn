import { describe, expect, it } from "vitest";
import { STUDY_YEARS, isStudyYear, studyYearLabel } from "./studyYear";

describe("studyYear", () => {
  it("đủ 4 lựa chọn, đúng giá trị server chấp nhận", () => {
    expect(STUDY_YEARS.map((y) => y.value)).toEqual(["1", "2", "3", "4+"]);
    expect(STUDY_YEARS.map((y) => y.label)).toEqual(["Năm 1", "Năm 2", "Năm 3", "Năm 4 trở lên"]);
  });

  it("nhận diện giá trị hợp lệ (máy lưu bậy trong localStorage thì bỏ qua)", () => {
    expect(isStudyYear("4+")).toBe(true);
    expect(isStudyYear("4")).toBe(false);
    expect(isStudyYear(undefined)).toBe(false);
    expect(isStudyYear(2)).toBe(false);
  });

  it("nhãn hiển thị; thiếu năm học => chuỗi rỗng", () => {
    expect(studyYearLabel("2")).toBe("Năm 2");
    expect(studyYearLabel(null)).toBe("");
    expect(studyYearLabel(undefined)).toBe("");
  });
});
