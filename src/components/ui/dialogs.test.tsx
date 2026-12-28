import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { DialogsProvider, useDialogs } from './dialogs';

function DeleteButton({ onResult }: { onResult: (ok: boolean) => void }) {
  const { confirm } = useDialogs();
  return (
    <button
      onClick={async () =>
        onResult(await confirm({ title: 'Apagar grupo?', message: 'Isso não pode ser desfeito.', confirmLabel: 'Apagar', destructive: true }))
      }>
      apagar
    </button>
  );
}

async function open() {
  const onResult = vi.fn();
  const screen = await render(
    <DialogsProvider>
      <DeleteButton onResult={onResult} />
    </DialogsProvider>,
  );
  await screen.getByRole('button', { name: 'apagar' }).click();
  const dialog = screen.getByRole('dialog', { name: 'Apagar grupo?' });
  await expect.element(dialog).toBeVisible();
  return { dialog, onResult };
}

describe('confirmação', () => {
  it('confirma com o botão da ação', async () => {
    const { dialog, onResult } = await open();
    await expect.element(dialog.getByText('Isso não pode ser desfeito.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Apagar' }).click();
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(true));
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it.each([
    ['Cancelar', async (dialog: Awaited<ReturnType<typeof open>>['dialog']) => dialog.getByRole('button', { name: 'Cancelar' }).click()],
    ['Esc', async () => userEvent.keyboard('{Escape}')],
  ])('%s cancela', async (_, close) => {
    const { dialog, onResult } = await open();
    await close(dialog);
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
  });

  it('no computador, o X fecha', async () => {
    await page.viewport(1280, 800);
    const { dialog, onResult } = await open();
    await dialog.getByRole('button', { name: 'Fechar' }).click();
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
  });

  it('no celular, o painel sobe da base, sem X, e tocar fora fecha', async () => {
    await page.viewport(390, 844);
    const { dialog, onResult } = await open();
    // Escondido de verdade: nem aparece para leitores de tela.
    await expect.element(dialog.getByRole('button', { name: 'Fechar' })).not.toBeInTheDocument();
    // Colado na base da tela (depois da animação de entrada).
    await vi.waitFor(() => expect(Math.round(dialog.element().getBoundingClientRect().bottom)).toBe(844));
    // Toque no fundo escurecido, acima do painel.
    await userEvent.click(page.elementLocator(document.body), { position: { x: 20, y: 20 }, force: true });
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
  });
});
