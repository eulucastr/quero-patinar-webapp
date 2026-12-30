import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { ChoiceGroup } from './choice-group';
import { Switch } from './switch';
import { TextField } from './text-field';

const LEVELS = [
  { value: 'iniciante', label: 'Iniciante' },
  { value: 'avancado', label: 'Avançado' },
] as const;

describe('ChoiceGroup', () => {
  it('escolha única usa radios com o estado marcado', async () => {
    const onChange = vi.fn();
    const screen = await render(<ChoiceGroup label="Nível" options={LEVELS} selected={['avancado']} onChange={onChange} />);
    await expect.element(screen.getByRole('radiogroup', { name: 'Nível' })).toBeVisible();
    await expect.element(screen.getByRole('radio', { name: 'Avançado' })).toHaveAttribute('aria-checked', 'true');
    await screen.getByRole('radio', { name: 'Iniciante' }).click();
    expect(onChange).toHaveBeenCalledWith('iniciante');
  });

  it('várias escolhas usam checkboxes e mostram o erro', async () => {
    const screen = await render(
      <ChoiceGroup label="Modalidades" options={LEVELS} selected={[]} multiple error="Marque pelo menos uma." onChange={() => {}} />,
    );
    await expect.element(screen.getByRole('checkbox', { name: 'Iniciante' })).toHaveAttribute('aria-checked', 'false');
    await expect.element(screen.getByRole('alert')).toHaveTextContent('Marque pelo menos uma.');
  });
});

describe('TextField', () => {
  it('liga o rótulo ao campo e o erro à descrição', async () => {
    const screen = await render(<TextField label="Nome do lugar" error="Use pelo menos 3 letras." defaultValue="ab" />);
    const input = screen.getByLabelText('Nome do lugar');
    await expect.element(input).toHaveValue('ab');
    await expect.element(input).toHaveAttribute('aria-invalid', 'true');
    await expect.element(input).toHaveAccessibleDescription('Use pelo menos 3 letras.');
  });

  it('usa 16px no celular, para o iPhone não dar zoom ao tocar', async () => {
    await (await import('vitest/browser')).page.viewport(390, 844);
    const screen = await render(<TextField label="E-mail" />);
    const size = getComputedStyle(screen.getByLabelText('E-mail').element()).fontSize;
    expect(Number.parseFloat(size)).toBeGreaterThanOrEqual(16);
  });
});

describe('Switch', () => {
  it('é um switch acessível que alterna pelo rótulo', async () => {
    const onChange = vi.fn();
    const screen = await render(<Switch label="Mostrar minha idade" checked={false} onChange={onChange} />);
    const control = screen.getByRole('switch', { name: 'Mostrar minha idade' });
    await expect.element(control).toHaveAttribute('aria-checked', 'false');
    await screen.getByText('Mostrar minha idade').click();
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
