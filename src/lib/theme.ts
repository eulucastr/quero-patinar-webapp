import { useSyncExternalStore } from 'react';

// Claro, Escuro ou Sistema (padrão), escolhido em Perfil e salvo no navegador.
export type ThemePreference = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'theme-preference';
const media = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

export function getThemePreference(): ThemePreference {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

function isDark() {
  const preference = getThemePreference();
  return preference === 'dark' || (preference === 'system' && media.matches);
}

function apply() {
  const dark = isDark();
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111114' : '#ffffff');
  listeners.forEach((listener) => listener());
}

export function saveThemePreference(preference: ThemePreference) {
  localStorage.setItem(STORAGE_KEY, preference);
  apply();
}

media.addEventListener('change', apply);
apply();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** true quando o app está no modo escuro (escolha da pessoa ou do sistema). */
export function useIsDark() {
  return useSyncExternalStore(subscribe, isDark);
}

export function useThemePreference() {
  return useSyncExternalStore(subscribe, getThemePreference);
}
