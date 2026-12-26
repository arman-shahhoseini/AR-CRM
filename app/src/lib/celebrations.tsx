import { useEffect, useState } from "react";
import { Award, Crown, Sparkles, Trophy, X, Zap } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { toFaDigits } from "./format";

export interface CelebrationItem {
  kind: "xp" | "mission" | "achievement" | "level_up";
  title: string;
  subtitle?: string;
  xp?: number;
  coins?: number;
  icon?: string;
  level?: number;
  levelNameFa?: string;
}

type Listener = (items: CelebrationItem[]) => void;
const listeners = new Set<Listener>();

export function emitCelebrations(items?: CelebrationItem[] | null) {
  if (!items || !items.length) return;
  for (const l of listeners) l(items);
}

export function emitMutationResult(res: unknown) {
  if (!res || typeof res !== "object") return;
  const r = res as { celebrations?: CelebrationItem[] };
  if (Array.isArray(r.celebrations) && r.celebrations.length) {
    emitCelebrations(r.celebrations);
  }
}

interface ActiveToast extends CelebrationItem {
  id: string;
}

export function XpToastHost() {
  const [toasts, setToasts] = useState<ActiveToast[]>([]);

  useEffect(() => {
    const listener: Listener = (items) => {
      const mapped = items.slice(0, 5).map((c, i) => ({
        ...c,
        id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      }));
      setToasts((prev) => [...prev.slice(-3), ...mapped].slice(-4));
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!toasts.length) return;
    const timers = toasts.map((t) =>
      setTimeout(() => {
        setToasts((prev) => prev.filter((p) => p.id !== t.id));
      }, t.kind === "level_up" ? 7500 : 5200),
    );
    return () => timers.forEach(clearTimeout);
  }, [toasts]);

  function dismiss(id: string) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  return (
    <div
      className="pointer-events-none fixed bottom-24 left-4 z-[120] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 md:bottom-6 md:left-6"
      aria-live="polite"
      dir="rtl"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="xp-console-toast pointer-events-auto overflow-hidden rounded-2xl p-3.5"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFE3D8] text-[#AD3926]">
                {t.kind === "level_up" ? (
                  <Crown className="h-6 w-6" />
                ) : t.kind === "achievement" ? (
                  <Award className="h-6 w-6" />
                ) : t.kind === "mission" ? (
                  <Trophy className="h-6 w-6" />
                ) : (
                  <Zap className="h-6 w-6" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11px] font-medium text-[#F7A38E]">
                  <span className="font-latin tracking-wider">
                    {t.kind === "level_up" ? "LEVEL UP" : t.kind === "achievement" ? "ACHIEVEMENT" : t.kind === "mission" ? "MISSION DONE" : "XP EARNED"}
                  </span>
                  <Sparkles className="h-3 w-3" />
                </div>
                <p className="mt-0.5 text-sm font-extrabold leading-snug text-white">{t.title}</p>
                {t.subtitle && <p className="mt-0.5 text-xs leading-relaxed text-[#DDD6CC]">{t.subtitle}</p>}
                {(t.xp || t.coins) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {t.xp ? (
                      <span className="rounded-lg bg-[#C74D38]/25 px-2.5 py-0.5 text-xs font-bold text-[#F7A38E]">
                        +{toFaDigits(t.xp)} XP
                      </span>
                    ) : null}
                    {t.coins ? (
                      <span className="rounded-lg bg-white/10 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                        +{toFaDigits(t.coins)} سکه
                      </span>
                    ) : null}
                    {t.levelNameFa && t.kind === "level_up" ? (
                      <span className="rounded-lg bg-white/10 px-2.5 py-0.5 text-xs font-bold text-white">سطح {toFaDigits(t.level)} • {t.levelNameFa}</span>
                    ) : null}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="بستن اعلان امتیاز"
                className="touch-target -ml-2 -mt-2 flex items-center justify-center rounded-lg text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
