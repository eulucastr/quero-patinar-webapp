/** Sem acentos e em minúsculas, para "praca" encontrar "Praça". */
export function normalize(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
