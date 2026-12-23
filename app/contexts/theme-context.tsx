import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  
  const root = document.documentElement;
  
  // Remove both classes first to ensure clean state
  root.classList.remove("light", "dark");
  
  // Add the appropriate class
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.add("light");
  }
  
  // Save to localStorage
  try {
    localStorage.setItem("theme", theme);
  } catch (e) {
    // Ignore localStorage errors (e.g., in private browsing)
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Match the server's initial render. The head script applies the preferred
  // CSS theme before paint; synchronize component state only after hydration.
  const [theme, setThemeState] = useState<Theme>("light");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setThemeState(document.documentElement.classList.contains("dark") ? "dark" : "light");
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) applyTheme(theme);
  }, [theme, ready]);

  const toggleTheme = () => {
    setThemeState((prev) => {
      const newTheme = prev === "light" ? "dark" : "light";
      return newTheme;
    });
  };

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}

