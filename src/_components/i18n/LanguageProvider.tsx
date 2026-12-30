"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, getLocale, localeCatalog, resolveLocale, translate, type MessageKey } from "@/lib/i18n/catalog";

const LanguageContext = createContext({
  locale: DEFAULT_LOCALE,
  setLocale: (_value: string) => {},
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  // SSR + first hydration always match. Only a deliberate user preference is stored.
  const [locale, setCurrentLocale] = useState(DEFAULT_LOCALE);
  useEffect(() => {
    try {
      setCurrentLocale(resolveLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY)));
    } catch { /* blocked storage: stay in Italian */ }
  }, []);
  function setLocale(value: string) {
    const next = resolveLocale(value);
    setCurrentLocale(next);
    try { window.localStorage.setItem(LOCALE_STORAGE_KEY, next); }
    catch { /* language still works for the current page/session */ }
  }
  return <LanguageContext.Provider value={{ locale, setLocale }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const { locale, setLocale } = useContext(LanguageContext);
  const direction = getLocale(locale).direction;
  return { locale, direction, setLocale, t: (key: MessageKey) => translate(locale, key) };
}

// Scope lang/dir to translated labels. The remaining Italian page content and
// canonical URL are deliberately unchanged until entire pages are translated.
export function Message({ id }: { id: MessageKey }) {
  const { locale, direction, t } = useLanguage();
  return <span lang={locale} dir={direction}>{t(id)}</span>;
}

export function LanguageSelect() {
  const { locale, direction, setLocale, t } = useLanguage();
  return (
    <div lang={locale} dir={direction} className="flex max-w-full flex-col gap-1">
      <label className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#30486f]">
        {t("language")}
        <select
          value={locale}
          onChange={event => setLocale(event.target.value)}
          className="max-w-full rounded-xl border border-[#d7dfe9] bg-white px-2 py-2 text-sm text-[#30486f]"
        >
          {Object.entries(localeCatalog).map(([code, def]) => (
            <option key={code} value={code} lang={code} dir={def.direction}>{def.name}</option>
          ))}
        </select>
      </label>
      {locale !== DEFAULT_LOCALE && <p className="max-w-[13rem] text-xs leading-snug text-[#5f708a]">{t("partial")}</p>}
    </div>
  );
}
