import { clsx, type ClassValue } from 'clsx';

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

export function apiUrl(path: string): string {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '/recruiter';
  return `${basePath}${path}`.replace(/\/+/g, '/');
}
