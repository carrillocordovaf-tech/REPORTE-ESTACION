import { CONGESTION_META } from "@/lib/constants";
import type { CongestionLevel } from "@/lib/types";

export function CongestionBadge({ level, large = false }: { level: CongestionLevel; large?: boolean }) {
  const meta = CONGESTION_META[level];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full bg-white/80 font-medium shadow-sm ring-1 ring-slate-200 dark:bg-white/10 dark:ring-white/10 ${meta.text} ${
        large ? "px-4 py-2 text-sm" : "px-2.5 py-1 text-xs"
      }`}
    >
      <span className={`size-2 rounded-full ${meta.dot} ${level !== "gray" ? "animate-pulse-dot" : ""}`} />
      {meta.short}
    </span>
  );
}
