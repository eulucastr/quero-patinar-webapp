import { describe, expect, it } from 'vitest';

import { safeReturnPath } from './return-path';

describe('voltar depois de entrar', () => {
  it('aceita caminhos do app, com a busca', () => {
    expect(safeReturnPath('/perfil/ana')).toBe('/perfil/ana');
    expect(safeReturnPath('/evento/123?x=1')).toBe('/evento/123?x=1');
  });

  it('recusa outros sites e truques de endereço', () => {
    expect(safeReturnPath('https://golpe.com')).toBeNull();
    expect(safeReturnPath('//golpe.com/perfil')).toBeNull();
    expect(safeReturnPath('/\\golpe.com')).toBeNull();
    expect(safeReturnPath('')).toBeNull();
    expect(safeReturnPath(null)).toBeNull();
  });

  it('não volta para o mapa puro (já é o padrão) nem para as telas de entrar', () => {
    expect(safeReturnPath('/')).toBeNull();
    // O mapa com um pino aberto, sim.
    expect(safeReturnPath('/?item=abc')).toBe('/?item=abc');
    expect(safeReturnPath('/entrar')).toBeNull();
    expect(safeReturnPath('/completar-perfil?x=1')).toBeNull();
  });
});
