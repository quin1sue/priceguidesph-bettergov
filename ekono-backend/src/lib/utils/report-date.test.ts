import { describe, expect, it } from "vitest";
import { isIsoDate, normalizeReportDate } from "./report-date";

describe("normalizeReportDate", () => {
  it("normalizes ISO dates with hyphens or slashes", () => {
    expect(normalizeReportDate("2026-11-15")).toBe("2026-11-15");
    expect(normalizeReportDate("2026/11/15")).toBe("2026-11-15");
    expect(normalizeReportDate(" 2026-11-15 ")).toBe("2026-11-15");
  });

  it("normalizes day-first source strings with a descriptive prefix", () => {
    expect(
      normalizeReportDate(
        "Diesel prices in the Philippines - 15-Nov-2026",
      ),
    ).toBe("2026-11-15");
    expect(normalizeReportDate("5 September 2024")).toBe("2024-09-05");
  });

  it("normalizes month-first source strings used by DA reports", () => {
    expect(normalizeReportDate("November 15, 2026")).toBe("2026-11-15");
    expect(normalizeReportDate("Nov. 5, 2026")).toBe("2026-11-05");
  });

  it("returns null for invalid or unrecognized dates instead of guessing", () => {
    expect(normalizeReportDate("2026-02-30")).toBeNull();
    expect(normalizeReportDate("February 29, 2025")).toBeNull();
    expect(normalizeReportDate("15-Foo-2026")).toBeNull();
    expect(normalizeReportDate("")).toBeNull();
    expect(normalizeReportDate("not a date")).toBeNull();
  });

  it("accepts leap days in leap years", () => {
    expect(normalizeReportDate("2024-02-29")).toBe("2024-02-29");
    expect(normalizeReportDate("February 29, 2024")).toBe("2024-02-29");
  });
});

describe("isIsoDate", () => {
  it("accepts only valid YYYY-MM-DD strings", () => {
    expect(isIsoDate("2026-11-15")).toBe(true);
    expect(isIsoDate("2024-02-29")).toBe(true);
  });

  it("rejects malformed, invalid, or non-canonical values", () => {
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-1-5")).toBe(false);
    expect(isIsoDate("2026-11-15T00:00:00Z")).toBe(false);
    expect(isIsoDate(" 2026-11-15")).toBe(false);
    expect(isIsoDate("November 15, 2026")).toBe(false);
  });
});
