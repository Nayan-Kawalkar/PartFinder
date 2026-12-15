import { t } from "./i18n";

// Limits from APP_SPEC.md section 7.
export const within = (s: string, min: number, max: number) => /^\d+$/.test(s.trim()) && Number(s) >= min && Number(s) <= max;
export const qtyError = (s: string) => (within(s, 0, 100_000) ? undefined : t("valid.qty"));
export const priceError = (s: string, optional = false) => ((optional && !s.trim()) || within(s, 1, 1_000_000) ? undefined : t("valid.price"));
export const costError = (s: string) => (within(s, 500, 500_000) ? undefined : t("valid.cost"));
export const hoursError = (s: string) => (within(s, 1, 720) ? undefined : t("valid.hours"));
export const nameError = (s: string) => (s.trim().length >= 2 && s.trim().length <= 80 ? undefined : t("valid.name"));
export const phoneError = (s: string) => (/^\+91[6-9]\d{9}$/.test(s.replace(/[\s-]/g, "")) ? undefined : t("valid.phone"));
