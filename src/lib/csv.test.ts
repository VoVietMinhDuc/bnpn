import { describe, expect, it } from "vitest";
import { formatMsPrecise, resultsToCsv } from "./csv";

describe("formatMsPrecise", () => {
  it("định dạng tới mili-giây", () => {
    expect(formatMsPrecise(83456)).toBe("01:23.456");
    expect(formatMsPrecise(0)).toBe("00:00.000");
    expect(formatMsPrecise(null)).toBe("");
  });
});

describe("resultsToCsv", () => {
  const row = {
    rank: 1,
    name: "Trần Minh Anh",
    school: "FPT",
    study_year: "4+",
    contact: "0912 345 678",
    finished: true,
    correct_count: 35,
    wrong_count: 2,
    elapsed_ms: 300_123,
    penalty_ms: 20_000,
    rank_ms: 320_123,
  };

  it("có BOM cho Excel, đúng cột, đúng giá trị", () => {
    const csv = resultsToCsv([row]);
    expect(csv.startsWith("﻿")).toBe(true);
    const [header, line] = csv.slice(1).split("\r\n");
    expect(header?.split(",")).toHaveLength(11);
    expect(header?.split(",")[3]).toBe("Năm học");
    expect(line).toBe("1,Trần Minh Anh,FPT,Năm 4 trở lên,0912 345 678,Có,35,2,05:00.123,20,05:20.123");
  });

  it("người vào bằng web cũ (chưa có năm học) => ô trống, không lỗi", () => {
    const { study_year: _omit, ...old } = row;
    expect(resultsToCsv([old]).split("\r\n")[1]).toBe("1,Trần Minh Anh,FPT,,0912 345 678,Có,35,2,05:00.123,20,05:20.123");
    expect(resultsToCsv([{ ...row, study_year: null }]).split("\r\n")[1]).toContain("FPT,,0912");
  });

  it("thoát dấu phẩy / ngoặc kép và chặn công thức Excel", () => {
    const csv = resultsToCsv([{ ...row, name: 'Anh "Bo", Tran', contact: "=HYPERLINK(1)" }]);
    const line = csv.split("\r\n")[1]!;
    expect(line).toContain('"Anh ""Bo"", Tran"');
    expect(line).toContain("'=HYPERLINK(1)");
  });
});
