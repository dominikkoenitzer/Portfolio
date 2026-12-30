/**
 * Week columns a month name needs before the next one starts. On a phone a
 * column and its gap are 5 to 6px and "janv." or "12月" about 18px, so a name given
 * fewer columns than the shortest full month (four) prints over its neighbour.
 */
export const MONTH_LABEL_COLUMNS = 4;

/**
 * The week columns of the contribution calendar that carry a month name, with
 * the day that opens each column. A column is labelled when its first day is
 * in another month than the column before it. The first column is usually a
 * partial week, so its month can be cut to a column or two; that name gives way
 * to the next one rather than sit on top of it.
 */
export function monthLabelWeeks(
  firstDays: ReadonlyArray<Date | null>,
): { index: number; day: Date }[] {
  const starts: { index: number; day: Date }[] = [];
  let lastMonth = -1;
  firstDays.forEach((day, index) => {
    if (!day) return;
    const month = day.getMonth();
    if (month !== lastMonth) {
      starts.push({ index, day });
      lastMonth = month;
    }
  });
  return starts.filter(
    (start, i) =>
      i === starts.length - 1 ||
      starts[i + 1].index - start.index >= MONTH_LABEL_COLUMNS,
  );
}
