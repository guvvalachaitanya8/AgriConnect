import { createContext, useContext, useState, type ReactNode } from 'react';
import en from '../locales/en.json';
import te from '../locales/te.json';

export type Language = 'en' | 'te';

const DICTS = { en, te };

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: typeof en;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
  t: en,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('agriconnect_lang');
      if (saved === 'te' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem('agriconnect_lang', lang);
    } catch {
      // ignore
    }
    document.documentElement.lang = lang === 'te' ? 'te-IN' : 'en-IN';
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t: DICTS[language] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);
