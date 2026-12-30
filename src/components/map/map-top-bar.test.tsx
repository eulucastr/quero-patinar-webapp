import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { renderWithQuery } from '@/test/render-with-query';

import { MapTopBar, type Filter, type SearchItem } from './map-top-bar';

const ITEMS: SearchItem[] = [
  { id: '1', name: 'Praça da Liberdade', kind: 'spot' },
  { id: '2', name: 'Patins no Ibirapuera', kind: 'group' },
  { id: '3', name: 'Pista do Aterro', kind: 'spot' },
];

async function setup(filter: Filter = { kind: 'all', modality: null }, locating = false) {
  const props = { filter, items: ITEMS, locating, onFilter: vi.fn(), onPick: vi.fn(), onLocate: vi.fn() };
  const screen = await renderWithQuery(<MapTopBar {...props} />);
  return { screen, props, search: screen.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' }) };
}

describe('MapTopBar', () => {
  it('acha sem acento e escolhe com Enter', async () => {
    const { screen, props, search } = await setup();
    await search.fill('praca');
    await expect.element(screen.getByRole('option', { name: /Praça da Liberdade/ })).toBeVisible();
    await expect.element(search).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Enter}');
    expect(props.onPick).toHaveBeenCalledWith(ITEMS[0]);
    await expect.element(search).toHaveValue('');
  });

  it('setas navegam pelos resultados, dando a volta no fim', async () => {
    const { screen, props, search } = await setup();
    await search.fill('p');
    await userEvent.keyboard('{ArrowDown}');
    await expect
      .element(screen.getByRole('option', { name: /Patins no Ibirapuera/ }))
      .toHaveAttribute('aria-selected', 'true');
    await expect.element(search).toHaveAttribute('aria-activedescendant');
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{Enter}');
    expect(props.onPick).toHaveBeenCalledWith(ITEMS[2]);
  });

  it('Esc limpa a busca sem fechar o resto da tela', async () => {
    const outside = vi.fn();
    window.addEventListener('keydown', outside);
    const { search } = await setup();
    await search.fill('pista');
    await userEvent.keyboard('{Escape}');
    await expect.element(search).toHaveValue('');
    expect(outside).not.toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }));
    window.removeEventListener('keydown', outside);
  });

  it('avisa quando não encontra nada', async () => {
    const { screen, search } = await setup();
    await search.fill('skate park de marte');
    await expect.element(screen.getByText('Nada encontrado com “skate park de marte”.')).toBeVisible();
  });

  it('modalidade filtra lugares e eventos; "Todas" mostra tudo', async () => {
    const { screen, props } = await setup();
    const trigger = screen.getByRole('button', { name: 'Filtrar por modalidade' });
    await trigger.click();
    await page.getByRole('radio', { name: 'Velocidade' }).click();
    expect(props.onFilter).toHaveBeenLastCalledWith({ kind: 'all', modality: 'velocidade' });
    await trigger.click();
    await page.getByRole('radio', { name: 'Todas' }).click();
    expect(props.onFilter).toHaveBeenLastCalledWith({ kind: 'all', modality: null });
  });

  it('os chips mostram qual filtro está ativo', async () => {
    const { screen, props } = await setup({ kind: 'group', modality: null });
    await expect.element(screen.getByRole('button', { name: 'Grupos' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByRole('button', { name: 'Tudo' })).toHaveAttribute('aria-pressed', 'false');
    await screen.getByRole('button', { name: 'Lugares' }).click();
    expect(props.onFilter).toHaveBeenCalledWith({ kind: 'spot', modality: null });
  });

  it('o botão de localização fica desativado enquanto procura', async () => {
    const { screen } = await setup(undefined, true);
    await expect.element(screen.getByRole('button', { name: 'Ir para minha localização' })).toBeDisabled();
  });
});
