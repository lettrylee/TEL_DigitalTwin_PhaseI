import React, { createContext, useContext, useState, useEffect } from 'react';
import { zhCN } from './zh-CN';
import { jaJP } from './ja-JP';

export type Language = 'zh-CN' | 'ja-JP';

interface I18nContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: keyof typeof zhCN) => string;
}

const I18nContext = createContext<I18nContextType | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('tel_lang');
    return saved === 'ja-JP' ? 'ja-JP' : 'zh-CN';
  });

  const setLang = (newLang: Language) => {
    setLangState(newLang);
    localStorage.setItem('tel_lang', newLang);
  };

  const toggleLang = () => {
    setLang(lang === 'zh-CN' ? 'ja-JP' : 'zh-CN');
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = (key: keyof typeof zhCN): string => {
    const dict = lang === 'ja-JP' ? jaJP : zhCN;
    return dict[key] || zhCN[key] || (key as string);
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
};
