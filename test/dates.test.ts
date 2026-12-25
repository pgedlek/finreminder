import { expect, test } from "vitest";
import { isDate, nextPayment, occurrence, paymentsBetween, todayIn } from "../shared/dates";
import { parsePrice } from "../src/format";

test("the 31st falls on the last day of short months and then recovers", () => {
  expect([1, 2, 3].map((k) => occurrence("2026-01-31", "monthly", k))).toEqual(["2026-02-28", "2026-03-31", "2026-04-30"]);
  expect(occurrence("2024-02-29", "yearly", 1)).toBe("2025-02-28");
  expect(occurrence("2024-02-29", "yearly", 4)).toBe("2028-02-29");
});

test("next payment is the first one today or later, checked against every day", () => {
  for (const cycle of ["weekly", "monthly", "quarterly", "yearly"] as const) {
    for (const anchor of ["2020-01-31", "2024-02-29", "2026-12-24", "2027-03-15"]) {
      for (let day = 0; day < 1200; day++) {
        const today = new Date(Date.UTC(2025, 0, 1 + day)).toISOString().slice(0, 10);
        let k = 0;
        while (occurrence(anchor, cycle, k) < today) k++;
        expect(nextPayment(anchor, cycle, today)).toBe(occurrence(anchor, cycle, k));
      }
    }
  }
});

test("counts payments after one date up to another", () => {
  expect(paymentsBetween("2026-01-10", "monthly", "2026-01-10", "2026-03-10")).toBe(2);
  expect(paymentsBetween("2026-01-10", "monthly", "2026-01-09", "2026-01-09")).toBe(0);
  expect(paymentsBetween("2026-01-10", "monthly", "2026-01-09", "2026-01-10")).toBe(1);
});

test("today follows the user's time zone", () => {
  expect(todayIn("Europe/Warsaw", new Date("2026-12-24T23:30:00Z"))).toBe("2026-12-25");
});

test("rejects impossible dates and bad prices", () => {
  expect(["2026-02-30", "2026-13-01", "", null].map(isDate)).toEqual([false, false, false, false]);
  expect(["43", "43,5", "43.05", "1.999", "abc", "-1"].map(parsePrice)).toEqual([4300, 4350, 4305, null, null, null]);
});
