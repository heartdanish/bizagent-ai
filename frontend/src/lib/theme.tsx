import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
const Ctx = createContext<{ dark: boolean; toggle: () => void; setDark: (v: boolean) => void }>({ dark: false, toggle: () => {}, setDark: () => {} });
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDarkState] = useState(() => localStorage.getItem('bizagent_theme') === 'dark');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('bizagent_theme', dark ? 'dark' : 'light');
  }, [dark]);
  return <Ctx.Provider value={{ dark, toggle: () => setDarkState((d) => !d), setDark: setDarkState }}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
