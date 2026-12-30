// A dica de como criar direto no mapa ("toque e segure", "botão direito ou Criar").
// Fica guardada por pessoa neste navegador: outra conta no mesmo aparelho ainda vê a dica.
// Some quando a pessoa toca em "Entendi" ou cria de verdade algo marcado no mapa (abrir a escolha não basta).

const PREFIX = 'quero-patinar:dica-criar:';

export function createTipKey(userId: string) {
  return `${PREFIX}${userId}`;
}

export function createTipSeen(userId: string) {
  try {
    return localStorage.getItem(createTipKey(userId)) === '1';
  } catch {
    // Armazenamento bloqueado (modo privado antigo): melhor mostrar a dica do que quebrar o mapa.
    return false;
  }
}

export function markCreateTipSeen(userId: string) {
  try {
    localStorage.setItem(createTipKey(userId), '1');
  } catch {
    // Sem armazenamento, a dica volta na próxima visita. Tudo bem.
  }
}
