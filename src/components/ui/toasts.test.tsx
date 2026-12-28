import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { ToastProvider, useToast } from './toasts';

function Actions({ onUndo }: { onUndo: () => void }) {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast('Perfil atualizado.')}>salvar</button>
      <button onClick={() => toast('Aprovado.', { action: { label: 'Desfazer', onClick: onUndo } })}>aprovar</button>
      <button onClick={() => toast('Não foi possível salvar.', { tone: 'error' })}>falhar</button>
    </>
  );
}

async function setup() {
  const onUndo = vi.fn();
  const screen = await render(
    <ToastProvider>
      <Actions onUndo={onUndo} />
    </ToastProvider>,
  );
  return { screen, onUndo };
}

describe('toasts', () => {
  it('anuncia a mensagem para leitores de tela e some sozinho', async () => {
    const { screen } = await setup();
    await screen.getByRole('button', { name: 'salvar' }).click();
    await expect.element(screen.getByRole('status')).toHaveTextContent('Perfil atualizado.');
    await expect.element(screen.getByText('Perfil atualizado.'), { timeout: 6000 }).not.toBeInTheDocument();
  });

  it('Desfazer chama a ação e fecha o aviso', async () => {
    const { screen, onUndo } = await setup();
    await screen.getByRole('button', { name: 'aprovar' }).click();
    await screen.getByRole('button', { name: 'Desfazer' }).click();
    expect(onUndo).toHaveBeenCalledOnce();
    await expect.element(screen.getByText('Aprovado.')).not.toBeInTheDocument();
  });

  it('um aviso novo substitui o anterior', async () => {
    const { screen } = await setup();
    await screen.getByRole('button', { name: 'salvar' }).click();
    await screen.getByRole('button', { name: 'falhar' }).click();
    await expect.element(screen.getByText('Não foi possível salvar.')).toBeVisible();
    await expect.element(screen.getByText('Perfil atualizado.')).not.toBeInTheDocument();
  });
});
