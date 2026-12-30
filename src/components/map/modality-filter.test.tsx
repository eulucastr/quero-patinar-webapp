import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { renderWithQuery } from '@/test/render-with-query';

import { ModalityFilter } from './modality-filter';

async function setup(value: Parameters<typeof ModalityFilter>[0]['value'] = null) {
  const onChange = vi.fn();
  const screen = await renderWithQuery(
    <div>
      <p>fora</p>
      <ModalityFilter value={value} onChange={onChange} />
    </div>,
  );
  return { screen, onChange };
}

describe('ModalityFilter', () => {
  it('no computador abre um cartão com as opções, com foco na escolhida', async () => {
    await page.viewport(1280, 800);
    const { screen, onChange } = await setup('danca');
    const trigger = screen.getByRole('button', { name: 'Modalidade: Dança' });
    await trigger.click();
    await expect.element(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect.element(page.getByRole('dialog', { name: 'Filtrar por modalidade' })).toBeVisible();
    await expect.element(page.getByRole('radio', { name: 'Dança' })).toHaveFocus();
    await expect.element(page.getByRole('radio', { name: 'Dança' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: 'Park' }).click();
    expect(onChange).toHaveBeenCalledWith('park');
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
  });

  it('Esc e clique fora fecham sem mudar o filtro', async () => {
    await page.viewport(1280, 800);
    const { screen, onChange } = await setup();
    const trigger = screen.getByRole('button', { name: 'Filtrar por modalidade' });
    await trigger.click();
    await userEvent.keyboard('{Escape}');
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
    await trigger.click();
    await screen.getByText('fora').click();
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('no celular abre o painel que sobe da base, e "Todas" limpa o filtro', async () => {
    await page.viewport(390, 844);
    const { screen, onChange } = await setup('hockey');
    await screen.getByRole('button', { name: 'Modalidade: Hockey' }).click();
    const sheet = page.getByRole('dialog', { name: 'Filtrar por modalidade' });
    await expect.element(sheet).toBeVisible();
    await vi.waitFor(() => expect(Math.round(sheet.element().getBoundingClientRect().bottom)).toBe(844));
    await sheet.getByRole('radio', { name: 'Todas' }).click();
    expect(onChange).toHaveBeenCalledWith(null);
  });
});
