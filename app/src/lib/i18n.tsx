import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { formatMoneyToman, toFaDigits, formatNumberFa } from "./format";

export type CurrencyUnit = "IRT" | "IRR";

interface CurrencyCtxValue {
  currency: CurrencyUnit;
  setCurrency: (c: CurrencyUnit) => void;
  /** Format a Toman-stored amount according to the active display unit */
  money: (tomanAmount: number, withUnit?: boolean) => string;
  num: (n: number) => string;
  unitLabel: string;
}

const CurrencyCtx = createContext<CurrencyCtxValue | null>(null);

export function CurrencyProvider({ children, defaultCurrency = "IRT" }: { children: ReactNode; defaultCurrency?: CurrencyUnit }) {
  const [currency, setCurrencyState] = useState<CurrencyUnit>(() => {
    try {
      const saved = localStorage.getItem("paramis_currency");
      return saved === "IRR" || saved === "IRT" ? saved : defaultCurrency;
    } catch {
      return defaultCurrency;
    }
  });

  const value = useMemo<CurrencyCtxValue>(
    () => ({
      currency,
      setCurrency: (c) => {
        setCurrencyState(c);
        try {
          localStorage.setItem("paramis_currency", c);
        } catch {
          // ignore storage restrictions
        }
      },
      money: (tomanAmount, withUnit = true) => formatMoneyToman(tomanAmount, currency, withUnit),
      num: (n) => formatNumberFa(n),
      unitLabel: currency === "IRR" ? "ریال" : "تومان",
    }),
    [currency],
  );

  return <CurrencyCtx.Provider value={value}>{children}</CurrencyCtx.Provider>;
}

export function useCurrency(): CurrencyCtxValue {
  const ctx = useContext(CurrencyCtx);
  if (ctx) return ctx;
  return {
    currency: "IRT",
    setCurrency: () => undefined,
    money: (a, w = true) => formatMoneyToman(a, "IRT", w),
    num: (n) => formatNumberFa(n),
    unitLabel: "تومان",
  };
}

export { toFaDigits };
