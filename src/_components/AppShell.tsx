"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import AppShellClient from "./AppShellClient";
import { LanguageSelect, Message } from "./i18n/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/catalog";

type NavItem = { href: string; label: MessageKey };

const nav: NavItem[] = [
  { href: "/chi-siamo", label: "about" },
  { href: "/smarrimenti", label: "lost" },
  { href: "/trovati", label: "found" },
  { href: "/lieti-fine", label: "reunions" },
  { href: "/adotta", label: "adoption" },
  { href: "/app", label: "installApp" },
  { href: "/servizi", label: "services" },
  { href: "/identita", label: "identity" },
];

const proHref = "/professionisti/dashboard";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isProfessionalArea = pathname?.startsWith("/professionisti");
  const isHomePage = pathname === "/";

  if (isProfessionalArea) {
    return <>{children}</>;
  }

  if (isHomePage) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-[#f3f4f6] text-zinc-900">
      <header className="sticky top-0 z-50 border-b border-[#e3e9f0] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="group flex min-w-0 items-center gap-4"
            aria-label="Vai alla home UNIMALIA"
          >
            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[1.1rem] bg-white shadow-[0_10px_24px_rgba(42,56,86,0.08)] ring-1 ring-[#e3e9f0] sm:h-14 sm:w-14">
              <Image
                src="/home/logo-app.png"
                alt="UNIMALIA"
                width={120}
                height={110}
                priority
                className="h-9 w-auto transition duration-300 group-hover:scale-[1.04] sm:h-10"
              />
            </div>

            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6f7d91]">
                UNIMALIA
              </p>
              <p className="truncate text-sm font-medium text-[#30486f] sm:text-[15px]">
                Identità animale, emergenza e continuità clinica
              </p>
            </div>
          </Link>

          <AppShellClient nav={nav} proHref={proHref} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {children}
      </main>

      <footer className="mt-24 border-t border-[#e3e9f0] bg-white">
        <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.3fr_0.7fr] lg:px-8">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6f7d91]">
              UNIMALIA
            </p>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#30486f] sm:text-3xl">
              Un modo più chiaro per proteggere informazioni, accessi e momenti importanti.
            </h2>
            <p className="mt-5 text-sm leading-relaxed text-[#5f708a] sm:text-base">
              UNIMALIA nasce come impresa responsabile: una parte dei ricavi verrà reinvestita nel
              progetto e una parte devolverà valore al mondo animale.
            </p>
          </div>

          <div className="grid gap-10 sm:grid-cols-2">
            <div>
              <p className="text-sm font-semibold text-zinc-900"><Message id="explore" /></p>
              <div className="mt-4 flex flex-col gap-3 text-sm text-[#5f708a]">
                <Link className="transition hover:text-[#30486f]" href="/smarrimenti">
                  <Message id="lost" />
                </Link>
                <Link className="transition hover:text-[#30486f]" href="/trovati">
                  <Message id="found" />
                </Link>
                <Link className="transition hover:text-[#30486f]" href="/lieti-fine">
                  <Message id="reunions" />
                </Link>
                <Link className="transition hover:text-[#30486f]" href="/identita">
                  <Message id="identity" />
                </Link>
                <Link className="transition hover:text-[#30486f]" href="/professionisti/dashboard">
                  <Message id="professionals" />
                </Link>
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold text-zinc-900"><Message id="info" /></p>
              <div className="mt-4 flex flex-col gap-3 text-sm text-[#5f708a]">
                <Link className="transition hover:text-[#30486f]" href="/chi-siamo">
                  <Message id="about" />
                </Link>
                <Link className="transition hover:text-[#30486f]" href="/privacy">
                  <Message id="privacy" />
                </Link>
                <Link className="transition hover:text-[#30486f]" href="/cookie">
                  <Message id="cookies" />
                </Link>
                <Link className="transition hover:text-[#30486f]" href="/termini">
                  <Message id="terms" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-[#eef2f7]">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-5 text-xs text-[#6f7d91] sm:px-6 sm:flex-row sm:items-center sm:justify-between lg:px-8">
            <p>© {new Date().getFullYear()} UNIMALIA</p>
            <LanguageSelect />
            <p>Meno dispersione, più chiarezza, più continuità.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
