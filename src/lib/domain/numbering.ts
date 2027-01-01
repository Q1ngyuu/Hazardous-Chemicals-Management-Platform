const SHANGHAI_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * 返回 Asia/Shanghai 自然日的 yyyyMMdd 编号日期段。
 */
export function getShanghaiDateStamp(date: Date): string {
  const parts = SHANGHAI_DATE_FORMATTER.formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}${values.get("month")}${values.get("day")}`;
}

/**
 * 将当日序号补零为固定宽度，例如 prefix + 0001。
 */
export function formatDailyNumber(prefix: string, sequence: number): string {
  return `${prefix}${String(sequence).padStart(4, "0")}`;
}

/**
 * 从已有编号中解析同一前缀下的最大序号并返回下一个序号。
 * 非前缀编号、非整数后缀会被忽略。
 */
export function getNextDailySequence(
  existingNumbers: Iterable<string>,
  prefix: string,
): number {
  let maxSequence = 0;
  for (const number of existingNumbers) {
    if (!number.startsWith(prefix)) {
      continue;
    }
    const suffix = number.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) {
      continue;
    }
    const sequence = Number(suffix);
    if (Number.isSafeInteger(sequence) && sequence > maxSequence) {
      maxSequence = sequence;
    }
  }
  return maxSequence + 1;
}
