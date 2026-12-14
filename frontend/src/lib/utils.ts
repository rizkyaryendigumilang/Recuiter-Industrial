import { clsx, type ClassValue } from 'clsx';

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

export function apiUrl(path: string): string {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '/recruiter';
  return `${basePath}${path}`.replace(/\/+/g, '/');
}

export function getSupportWhatsAppNumber(): string {
  const raw = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '6281299887766';
  return raw.replace(/\D/g, '').replace(/^0/, '62') || '6281299887766';
}

export function applyAppearancePreferences(opts?: {
  theme?: string;
  fontSize?: string;
  density?: string;
  accent?: string;
}): void {
  if (typeof window === 'undefined') return;
  const root = document.documentElement;
  const theme = opts?.theme ?? localStorage.getItem('pref_theme') ?? 'light';
  const fontSize = opts?.fontSize ?? localStorage.getItem('pref_font_size') ?? 'md';
  const density = opts?.density ?? localStorage.getItem('pref_density') ?? 'comfortable';
  const accent = opts?.accent ?? localStorage.getItem('pref_accent') ?? 'amber';

  const isDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

  root.classList.toggle('dark', isDark);
  root.dataset.fontSize = fontSize;
  root.dataset.density = density;
  root.dataset.accent = accent;
}
