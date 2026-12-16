import React, { createContext, useContext, useEffect } from "react";
import type { AppLanguage } from "@openpaper/shared";

interface I18nContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  tr: (de: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "de",
  setLang: () => undefined,
  tr: (de) => de,
});

export const I18nProvider: React.FC<{
  lang: AppLanguage;
  onChangeLang: (next: AppLanguage) => void;
  children: React.ReactNode;
}> = ({ lang, onChangeLang, children }) => {
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = "OpenPaper Hub · paperlesspaper OpenPaper";
  }, [lang]);

  const tr = (de: string, en: string) => (lang === "en" ? en : de);

  return (
    <I18nContext.Provider value={{ lang, setLang: onChangeLang, tr }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
