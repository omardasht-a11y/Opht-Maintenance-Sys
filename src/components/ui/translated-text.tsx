"use client";

import { useLocale } from "@/lib/i18n/client";
import { translatePhrase } from "@/lib/i18n/messages";

export function TranslatedText({ text }: { text: string }) {
  const { locale } = useLocale();
  return <>{translatePhrase(locale, text)}</>;
}
