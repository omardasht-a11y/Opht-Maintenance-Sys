import { cookies } from "next/headers";
import {
  getDirection,
  isLocale,
  LOCALE_COOKIE,
  translate,
  translatePhrase,
  type Locale,
} from "./messages";

export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const raw = store.get(LOCALE_COOKIE)?.value;
  return isLocale(raw) ? raw : "en";
}

export async function getI18n() {
  const locale = await getLocale();
  const dir = getDirection(locale);
  const t = (key: string, fallback?: string) => translate(locale, key, fallback);
  const tr = (text: string) => translatePhrase(locale, text);
  return { locale, dir, t, tr };
}
