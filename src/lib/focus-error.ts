/**
 * Depois de uma validação que falhou: leva a pessoa até o primeiro campo com erro,
 * em vez de mostrar uma mensagem geral sobre algo que está fora da tela.
 */
export function focusFirstError() {
  requestAnimationFrame(() => {
    const field = document.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    if (!field) return;
    field.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // Campos recebem o foco; mensagens de grupos de opções só aparecem na tela.
    if (field.matches('input, textarea, select')) field.focus({ preventScroll: true });
  });
}
