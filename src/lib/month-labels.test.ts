import { describe, expect, it } from "vitest";
import { MONTH_LABEL_COLUMNS, monthLabelWeeks } from "./month-labels";

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const localDay = (date: string) => new Date(`${date}T00:00:00`);

// A year of days up to `to`, cut into Sunday-first week columns; the first column is partial, as the API sends it.
function firstDaysUpTo(to: Date): Date[] {
  const from = new Date(Date.UTC(to.getUTCFullYear() - 1, to.getUTCMonth(), to.getUTCDate()));
  const columns: string[] = [];
  for (let t = from.getTime(); t <= to.getTime(); t += DAY) {
    const day = new Date(t);
    if (columns.length === 0 || day.getUTCDay() === 0) columns.push(iso(day));
  }
  return columns.map(localDay);
}

// Every day of four made-up years, one of them a leap year.
const everyDay: Date[] = [];
for (let t = Date.UTC(2030, 0, 1); t < Date.UTC(2034, 0, 1); t += DAY) everyDay.push(new Date(t));

describe("monthLabelWeeks", () => {
  it("covers 1461 days", () => {
    expect(everyDay).toHaveLength(1461);
  });

  it("never puts two month names closer than a name needs, on any day", () => {
    const crowded = everyDay.filter((to) => {
      const labels = monthLabelWeeks(firstDaysUpTo(to));
      return labels.some((label, i) => i > 0 && label.index - labels[i - 1].index < MONTH_LABEL_COLUMNS);
    });
    expect(crowded.map(iso)).toEqual([]);
  });

  it("names every month that opens a column after the first, on any day", () => {
    for (const to of everyDay) {
      const firstDays = firstDaysUpTo(to);
      const shown = monthLabelWeeks(firstDays).map((label) => label.index);
      const opens = firstDays
        .map((day, i) => (i > 0 && day.getMonth() !== firstDays[i - 1].getMonth() ? i : -1))
        .filter((i) => i > 0);
      expect(shown.filter((i) => i > 0), iso(to)).toEqual(opens);
    }
  });

  it("keeps the first column's name when its month has room", () => {
    // 2031-03-01 back to 2030-03-01: the first column is Friday 1 March, and April opens six columns later.
    const labels = monthLabelWeeks(firstDaysUpTo(new Date(Date.UTC(2031, 2, 1))));
    expect(labels[0].index).toBe(0);
    expect(labels[0].day.getMonth()).toBe(2);
  });

  it("drops the first column's name when the next month starts one column later", () => {
    // 2030-08-31 is a Saturday: the first column is that one day, and September opens the next.
    const firstDays = firstDaysUpTo(new Date(Date.UTC(2031, 7, 31)));
    expect(firstDays[1].getMonth()).toBe(8);
    const labels = monthLabelWeeks(firstDays);
    expect(labels[0]).toEqual({ index: 1, day: firstDays[1] });
  });

  it("skips empty weeks without losing the month count", () => {
    const labels = monthLabelWeeks([null, localDay("2030-05-05"), null, localDay("2030-05-12")]);
    expect(labels).toEqual([{ index: 1, day: localDay("2030-05-05") }]);
  });
});
