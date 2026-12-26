import { formatMoneyToman, formatNumberFa, toFaDigits } from "./format";

export function formatKpiValue(value: number, format?: string, moneyFn?: (n: number) => string): string {
  if (format === "currency") return moneyFn ? moneyFn(value) : formatMoneyToman(value);
  if (format === "percent") return `${toFaDigits(Math.round(value * 10) / 10)}٪`;
  return formatNumberFa(value);
}
