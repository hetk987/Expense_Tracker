import { useTheme as useThemeContext } from '@/contexts/ThemeContext';

/**
 * Boolean-flavored theme accessor for chart/budget components, backed by
 * the same ThemeProvider context the header's toggle uses.
 */
export const useTheme = () => {
    const { theme } = useThemeContext();
    return theme === 'dark';
};
