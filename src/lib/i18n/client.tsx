"use client";

import { createContext, useContext } from "react";
import {
  getDirection,
  translate,
  translatePhrase,
  type Locale,
} from "./messages";

type LocaleContextValue = {
  locale: Locale;
  dir: "ltr" | "rtl";
  t: (key: string, fallback?: string) => string;
  tr: (text: string) => string;
};

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  dir: "ltr",
  t: (key, fallback) => translate("en", key, fallback),
  tr: (text) => text,
});

export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const value: LocaleContextValue = {
    locale,
    dir: getDirection(locale),
    t: (key, fallback) => translate(locale, key, fallback),
    tr: (text) => translatePhrase(locale, text),
  };

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
