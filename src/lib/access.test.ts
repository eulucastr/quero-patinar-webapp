import { describe, expect, it } from 'vitest';

import { redirectFor } from './access';

const signedOut = { signedOut: true, needsProfile: false, isAdmin: false };
const needsProfile = { signedOut: false, needsProfile: true, isAdmin: false };
const member = { signedOut: false, needsProfile: false, isAdmin: false };
const admin = { signedOut: false, needsProfile: false, isAdmin: true };
const superadmin = { signedOut: false, needsProfile: false, isAdmin: true, isSuperadmin: true };

const PAGES = ['/', '/comunidade', '/eventos', '/avisos', '/perfil', '/novo-pico', '/grupo/123', '/editar-perfil'];

describe('redirectFor', () => {
  it.each(PAGES)('sem login, %s vai para /entrar', (path) => expect(redirectFor(path, signedOut)).toBe('/entrar'));

  it.each([...PAGES, '/moderacao', '/revisao/spot/1', '/entrar'])('sem perfil, %s vai para /completar-perfil', (path) =>
    expect(redirectFor(path, needsProfile)).toBe('/completar-perfil'),
  );

  it('cada estado só fica na própria tela de entrada', () => {
    expect(redirectFor('/entrar', signedOut)).toBeNull();
    expect(redirectFor('/completar-perfil', needsProfile)).toBeNull();
    expect(redirectFor('/entrar', member)).toBe('/');
    expect(redirectFor('/completar-perfil', member)).toBe('/');
  });

  it.each(PAGES)('com perfil, %s abre', (path) => expect(redirectFor(path, member)).toBeNull());

  it('moderação (e editar picos) é só para admin', () => {
    for (const path of ['/moderacao', '/revisao/group/1', '/revisao/spot/abc', '/editar-pico/abc']) {
      expect(redirectFor(path, member)).toBe('/');
      expect(redirectFor(path, admin)).toBeNull();
    }
  });

  it('a equipe da moderação é só para superadmin', () => {
    expect(redirectFor('/equipe', member)).toBe('/');
    expect(redirectFor('/equipe', admin)).toBe('/');
    expect(redirectFor('/equipe', superadmin)).toBeNull();
  });
});
