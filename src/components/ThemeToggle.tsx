import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  variant?: 'light-bar' | 'dark-sidebar';
  showLabel?: boolean;
}

export function ThemeToggle({ theme, onToggle, variant = 'light-bar', showLabel = false }: ThemeToggleProps) {
  const isDark = theme === 'dark';

  if (variant === 'dark-sidebar') {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#98A2B3] hover:text-white hover:bg-white/8 rounded-md transition-colors whitespace-nowrap cursor-pointer"
      >
        {isDark ? <Sun className="w-3.5 h-3.5 shrink-0" /> : <Moon className="w-3.5 h-3.5 shrink-0" />}
        <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#475467] dark:text-[#CBD5E1] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
    >
      {isDark ? <Sun className="w-4 h-4 text-[#FBBF24]" /> : <Moon className="w-4 h-4 text-[#344054]" />}
      {showLabel && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
}
