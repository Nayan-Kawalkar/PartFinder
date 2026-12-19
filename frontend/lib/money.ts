// No other imports, so the backend can use these too.

/** BR-8: elapsed hours x cost per hour, rounded to the nearest 10 rupees. */
export const moneyLost = (ms: number, perHour: number) => Math.round(((ms / 3_600_000) * perHour) / 10) * 10;

/** BR-9: never negative. */
export const moneySaved = (ms: number, perHour: number, typicalHours: number) =>
  Math.max(0, Math.round(((typicalHours - ms / 3_600_000) * perHour) / 10) * 10);
