import en from "@/messages/en.json";

export type MessageKey = keyof typeof en;

/** All UI text lives in messages/en.json. Add hi.json / mr.json and pick by locale here. */
export function t(key: MessageKey, vars: Record<string, string | number> = {}): string {
  return en[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ""));
}
