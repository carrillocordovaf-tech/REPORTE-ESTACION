"use client";

import { Home, MapPin, MessageCircle, PlusSquare, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Inicio", icon: Home },
  { href: "/estaciones", label: "Estaciones", icon: MapPin },
  { href: "/reportar", label: "Reportar", icon: PlusSquare, highlight: true },
  { href: "/chat", label: "Chat", icon: MessageCircle },
  { href: "/perfil", label: "Perfil", icon: UserRound },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-white/10 dark:bg-ink-900/95"
      aria-label="Navegación inferior"
    >
      {ITEMS.map(({ href, label, icon: Icon, highlight }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
              active ? "text-brand-600 dark:text-brand-400" : "text-slate-500 dark:text-slate-400",
            )}
          >
            <span className={cn("grid size-8 place-items-center rounded-xl", highlight && "bg-brand-600 text-white")}>
              <Icon size={19} />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
