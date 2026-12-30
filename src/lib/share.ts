/**
 * Compartilhar um link: no celular abre o compartilhamento do sistema (WhatsApp, Instagram…); onde não houver,
 * copia o link. 'copied' para avisar a pessoa; 'failed' se nem copiar deu.
 */
export async function shareLink({ title, text, url }: { title: string; text?: string; url: string }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
    } catch {
      // A pessoa fechou o compartilhamento.
    }
    return 'shared' as const;
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied' as const;
  } catch {
    return 'failed' as const;
  }
}
