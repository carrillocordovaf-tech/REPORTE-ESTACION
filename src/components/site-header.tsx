"use client";

import { Bell, LogIn, LogOut, Menu, Search, ShieldCheck, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { isPrimaryAdminEmail, PRIMARY_ADMIN_ID } from "@/lib/roles";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/", label: "Inicio" },
  { href: "/estaciones", label: "Estaciones" },
  { href: "/reportar", label: "Reportar" },
  { href: "/chat", label: "Chat" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!configured) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;
    async function load() {
      const {
        data: { user },
      } = await supabase!.auth.getUser();
      if (!active || !user) return;
      setEmail(user.email ?? "Usuario");
      const { data: profile } = await supabase!
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      if (
        user.id === PRIMARY_ADMIN_ID &&
        profile?.role === "admin" &&
        isPrimaryAdminEmail(user.email)
      ) {
        setIsAdmin(true);
      }
    }
    void load();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user?.email ?? null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [configured]);

  async function signOut() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setEmail(null);
    setIsAdmin(false);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-white/10 dark:bg-ink-900/90">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Reporte Estación, inicio">
          <span className="grid size-9 place-items-center rounded-xl bg-ink-900 dark:bg-brand-600">
            <span className="flex flex-col items-center gap-0.5">
              <span className="size-2 rounded-full bg-emerald-400" />
              <span className="size-2 rounded-full bg-yellow-400" />
              <span className="size-2 rounded-full bg-red-400" />
            </span>
          </span>
          <span className="hidden text-lg font-bold tracking-tight sm:block">
            Reporte<span className="text-brand-600 dark:text-brand-500">Estación</span>
          </span>
        </Link>

        <form action="/estaciones" role="search" className="relative ml-auto hidden w-64 md:block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            name="q"
            type="search"
            placeholder="Buscar estación…"
            aria-label="Buscar estación"
            className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500 dark:border-white/10 dark:bg-white/5"
          />
        </form>

        <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label="Navegación principal">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
            >
              {item.label}
            </Link>
          ))}
          {isAdmin && (
            <Link href="/admin" className="rounded-lg p-2 text-brand-700 dark:text-brand-400" title="Panel administrativo">
              <ShieldCheck size={18} />
            </Link>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <ThemeToggle />
          <Link href="/notificaciones" className="rounded-full p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10" aria-label="Notificaciones">
            <Bell size={20} />
          </Link>
          {configured ? (
            email ? (
              <div className="hidden items-center gap-1 sm:flex">
                <Link href="/perfil" className="flex items-center gap-1 rounded-full p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10" title={email}>
                  <UserRound size={20} />
                </Link>
                <button type="button" onClick={signOut} className="rounded-full p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10" title="Cerrar sesión" aria-label="Cerrar sesión">
                  <LogOut size={20} />
                </button>
              </div>
            ) : (
              <Link href="/login" className="hidden items-center gap-1 rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 sm:flex">
                <LogIn size={16} /> Ingresar
              </Link>
            )
          ) : null}
          <button
            type="button"
            className="rounded-full p-2 md:hidden"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-slate-200 px-4 py-3 md:hidden dark:border-white/10" aria-label="Navegación móvil">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-white/10">
              {item.label}
            </Link>
          ))}
          {isAdmin && <Link href="/admin" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium">Panel administrativo</Link>}
          {configured && !email && (
            <Link href="/login" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-brand-700 dark:text-brand-400">Ingresar / Registrarse</Link>
          )}
          {email && (
            <>
              <Link href="/perfil" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium">Mi perfil</Link>
              <button type="button" onClick={signOut} className="block w-full rounded-lg px-3 py-2 text-left text-sm font-medium">Cerrar sesión</button>
            </>
          )}
        </nav>
      )}
    </header>
  );
}
