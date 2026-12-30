import { randomUUID } from 'node:crypto';
import zlib from 'node:zlib';

import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { createClient, type Session } from '@supabase/supabase-js';
import postgres from 'postgres';

import { createTipKey } from '../../src/lib/create-tip';
import { E2E_API } from '../../playwright.config';

const KEY = 'sb_publishable_local_dev';

/** Conexão direta com o banco "e2e", só para preparar casos que o app não faz (ex.: tornar alguém admin). */
const sql = postgres({ host: 'localhost', port: 54322, user: 'postgres', database: 'e2e', max: 2, onnotice: () => {} });

export type TestUser = {
  id: string;
  email: string;
  password: string;
  username: string;
  name: string;
  session: Session;
};

type UserOptions = {
  /** true = admin; 'superadmin' também gerencia a equipe. */
  admin?: boolean | 'superadmin';
  profile?: boolean;
  name?: string;
  city?: string;
};

/** Conta nova para cada teste: os testes rodam em paralelo sem pisar nos dados uns dos outros. */
async function createUser({
  admin = false,
  profile = true,
  name = 'Pessoa Teste',
  city = 'Rio de Janeiro',
}: UserOptions = {}) {
  const suffix = randomUUID().slice(0, 8);
  const email = `e2e-${suffix}@queropatinar.dev`;
  const password = 'senha-e2e-123';
  const client = createClient(E2E_API, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signUp({ email, password });
  if (error || !data.session) throw error ?? new Error('cadastro sem sessão');
  const username = `e2e_${suffix}`;
  if (profile) {
    const saved = await client.rpc('save_profile', {
      p_username: username,
      p_name: name,
      p_city: city,
      p_skates: 'inline',
      p_modalities: ['street', 'slalom'],
      p_level: 'intermediario',
      p_bio: null,
      p_birth_date: '1995-05-10',
      p_gender: null,
      p_show_age: false,
      p_show_gender: false,
      p_cep: CEPS['22250040'].cep,
      p_home_latitude: CEPS['22250040'].point.latitude,
      p_home_longitude: CEPS['22250040'].point.longitude,
    });
    if (saved.error) throw saved.error;
  }
  if (admin)
    await sql`insert into public.admins (user_id, role) values (${data.session.user.id}, ${admin === 'superadmin' ? 'superadmin' : 'admin'})`;
  return { id: data.session.user.id, email, password, username, name, session: data.session } satisfies TestUser;
}

/** Entra sem passar pela tela de login: grava a sessão onde o supabase-js procura. */
async function signIn(page: Page, user: TestUser) {
  await page.addInitScript(([key, session]) => localStorage.setItem(key, session), [
    'sb-localhost-auth-token',
    JSON.stringify(user.session),
  ] as const);
  // A dica de criar no mapa já vista: ela fica sobre o mapa e cobriria pinos. Quem testa a dica apaga isto.
  await page.addInitScript((key) => localStorage.setItem(key, '1'), createTipKey(user.id));
}

type Fixtures = {
  createUser: typeof createUser;
  /** Pessoa com perfil completo, já logada na página. */
  member: TestUser;
  /** Conta de administração, já logada na página. */
  admin: TestUser;
  isMobile: boolean;
};

export const test = base.extend<Fixtures>({
  // Testes determinísticos: nada de internet (mapas online, geocodificação). Só o ambiente local.
  context: async ({ context }, use) => {
    await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort('internetdisconnected'));
    await mockCepServices(context);
    await use(context);
  },
  // eslint-disable-next-line no-empty-pattern
  createUser: async ({}, use) => use(createUser),
  member: async ({ page }, use) => {
    const user = await createUser();
    await signIn(page, user);
    await use(user);
  },
  admin: async ({ page }, use) => {
    const user = await createUser({ admin: true, name: 'Admin Teste' });
    await signIn(page, user);
    await use(user);
  },
});

export { expect, signIn, sql };

/** CEPs que os serviços de fora "conhecem" nos testes (sem internet, as respostas são fixas). */
export const CEPS = {
  '22250040': {
    cep: '22250040',
    viacep: { localidade: 'Rio de Janeiro', uf: 'RJ', bairro: 'Botafogo', logradouro: 'Praia de Botafogo' },
    point: { latitude: -22.947, longitude: -43.182 },
  },
  '24020005': {
    cep: '24020005',
    viacep: { localidade: 'Niterói', uf: 'RJ', bairro: 'Centro', logradouro: 'Rua da Conceição' },
    point: { latitude: -22.895, longitude: -43.124 },
  },
} as const;

/** Endereços que a busca do seletor de local encontra nos testes. */
export const ADDRESSES = [
  {
    match: /atl[aâ]ntica/i,
    display_name: 'Avenida Atlântica, 1702, Copacabana, Rio de Janeiro, Região Sudeste, 22021-001, Brasil',
    point: { latitude: -22.9691, longitude: -43.1805 },
  },
  {
    match: /atl[aâ]ntica/i,
    display_name: 'Avenida Atlântica, Centro, Balneário Camboriú, Região Sul, Brasil',
    point: { latitude: -26.99, longitude: -48.63 },
  },
];

/** ViaCEP e Nominatim respondem pelos CEPs acima; qualquer outro CEP "não existe". */
async function mockCepServices(context: BrowserContext) {
  const byCep = (url: string) => Object.values(CEPS).find(({ cep }) => url.includes(cep));
  await context.route(/viacep\.com\.br\/ws\/\d+\/json/, (route) =>
    route.fulfill({ json: byCep(route.request().url())?.viacep ?? { erro: 'true' } }),
  );
  await context.route(/nominatim\.openstreetmap\.org\/search/, (route) => {
    // Os parâmetros vêm com "+" no lugar dos espaços: lê já decodificados.
    const url = [...new URL(route.request().url()).searchParams.values()].join(' ');
    // Busca de endereço digitada no seletor de local.
    const typed = new URL(route.request().url()).searchParams.get('q') ?? '';
    const addresses = ADDRESSES.filter(({ match }) => match.test(typed));
    if (addresses.length > 0) {
      return route.fulfill({
        json: addresses.map(({ display_name, point }) => ({
          display_name,
          lat: String(point.latitude),
          lon: String(point.longitude),
        })),
      });
    }
    const found = Object.values(CEPS).find(({ viacep }) => url.includes(viacep.localidade));
    return route.fulfill({
      json: found
        ? [
            {
              lat: String(found.point.latitude),
              lon: String(found.point.longitude),
              display_name: found.viacep.localidade,
            },
          ]
        : [],
    });
  });
}

/** Como se a pessoa tivesse negado a localização (igual em todos os navegadores dos testes). */
export async function denyLocation(context: BrowserContext) {
  await context.addInitScript(() => {
    const denied = { code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: 'denied' };
    navigator.geolocation.getCurrentPosition = (_success, error) => error?.(denied as GeolocationPositionError);
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (descriptor) =>
      descriptor.name === 'geolocation' ? Promise.resolve({ state: 'denied' } as PermissionStatus) : query(descriptor);
  });
}

/**
 * Navegador que ainda não perguntou sobre a localização (o Playwright não tem esse estado: sem permissão, ele
 * responde "bloqueada"). O pedido do navegador é respondido com "permitir", em Copacabana.
 * `browserAsks(page)`: quantas vezes o navegador pediu (para conferir que o app explica antes).
 */
export async function locationNotAskedYet(context: BrowserContext) {
  await context.addInitScript(() => {
    const win = window as unknown as { locationAsks: number };
    win.locationAsks = 0;
    let state: PermissionState = 'prompt';
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (descriptor) =>
      descriptor.name === 'geolocation' ? Promise.resolve({ state } as PermissionStatus) : query(descriptor);
    navigator.geolocation.getCurrentPosition = (success) => {
      win.locationAsks += 1;
      state = 'granted';
      success({ coords: { latitude: -22.9711, longitude: -43.1822 } } as GeolocationPosition);
    };
  });
}

export function browserAsks(page: Page) {
  return page.evaluate(() => (window as unknown as { locationAsks: number }).locationAsks);
}

/** Vai para uma seção pela navegação principal (barra de baixo no celular, lateral no computador). */
export async function goToSection(
  page: Page,
  name: 'Mapa' | 'Lugares' | 'Comunidade' | 'Eventos' | 'Avisos' | 'Moderação' | 'Perfil',
) {
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name }).click();
}

/** Um ponto longe de todo o conteúdo dos testes, para segurar no mapa sem acertar um pino. */
export const EMPTY_POINT = { latitude: -22.82, longitude: -43.62 };

/**
 * Segura o dedo no mapa até abrir "O que vamos criar?". `y`: altura do toque, de 0 (topo) a 1 (base).
 * O toque é simulado com eventos de ponteiro (funciona em todos os navegadores dos testes); o toque de
 * verdade, pelo Chromium, está em map.spec.
 */
export async function touchHoldOnMap(page: Page, y = 0.5) {
  const map = page.getByRole('region', { name: 'Mapa' });
  const dialog = page.getByRole('dialog', { name: 'O que vamos criar?' });
  const touch = (type: string) =>
    map.evaluate(
      (canvas, [type, y]) => {
        const rect = canvas.getBoundingClientRect();
        const init = { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true };
        const at = { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height * y };
        canvas.dispatchEvent(new PointerEvent(type, { ...init, ...at }));
      },
      [type, y] as const,
    );
  // O mapa só responde depois de carregar: se ainda não respondeu, segura de novo.
  await expect(async () => {
    await touch('pointerdown');
    try {
      await expect(dialog).toBeVisible({ timeout: 1500 });
    } finally {
      await touch('pointerup');
    }
  }).toPass();
  return dialog;
}

/** Botão direito no meio do mapa (computador) até abrir "O que vamos criar?". */
export async function rightClickOnMap(page: Page) {
  const map = page.getByRole('region', { name: 'Mapa' });
  const dialog = page.getByRole('dialog', { name: 'O que vamos criar?' });
  await expect(async () => {
    const box = (await map.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
    await expect(dialog).toBeVisible({ timeout: 1500 });
  }).toPass();
  return dialog;
}

/** A área dos avisos (toasts), anunciada por leitores de tela. */
export function toasts(page: Page) {
  return page.getByRole('status', { name: 'Avisos' });
}

/** Busca no mapa e abre o item pelo resultado. */
export async function openOnMap(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' }).fill(name);
  await page.getByRole('option', { name: new RegExp(name) }).click();
  return page.getByRole('region', { name });
}

/** Marca o local no seletor: confirma o ponto no centro do mapa. */
export async function confirmLocation(page: Page) {
  await page.getByRole('button', { name: /Marcar no mapa|Local marcado/ }).click();
  await page.getByRole('button', { name: 'Confirmar local' }).click();
  await expect(page.getByText('Local marcado')).toBeVisible();
}

/** Escolhe uma imagem no campo de foto/logo e confirma o recorte (quadrado, como veio: centralizado). */
export async function pickImage(page: Page, image = testImage()) {
  await page.locator('input[type=file]').setInputFiles(image);
  const cropper = page.getByRole('dialog', { name: /Foto|Logo/ });
  await cropper.getByRole('button', { name: 'Usar foto' }).click();
  await expect(cropper).toBeHidden();
}

/** PNG válido (com CRC de verdade), gerado na hora: um degradê colorido de 160x120. */
export function testImage(name = 'foto.png') {
  const width = 160;
  const height = 120;
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      rows[row + 1 + x * 3] = 10 + Math.round((x / width) * 200);
      rows[row + 2 + x * 3] = 147;
      rows[row + 3 + x * 3] = 150 + Math.round((y / height) * 100);
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB
  const buffer = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return { name, mimeType: 'image/png', buffer };
}

/** Análise de acessibilidade (WCAG 2.1 A/AA) da página, sem o canvas do mapa. */
export async function accessibilityViolations(page: Page) {
  // Analisa o estado final: no meio de um fade, o contraste medido seria o de um elemento semitransparente.
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => {
      const timing = animation.effect?.getComputedTiming();
      return animation.playState !== 'running' || timing?.iterations === Infinity;
    }),
  );
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('.maplibregl-canvas')
    .analyze();
  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.map((node) => node.target.join(' ')).slice(0, 5),
  }));
}

/** O carrossel de grupos, eventos e lugares do perfil aberto. */
export function profileActivity(page: Page) {
  return page.getByRole('region', { name: /grupos, eventos e lugares/i });
}

/** A aba de um tipo no perfil, com a contagem: "Lugares (3)" (e não o link da aba do app com o mesmo nome). */
export function profileStat(page: Page, label: 'Grupos' | 'Eventos' | 'Lugares') {
  return profileActivity(page).getByRole('tab', { name: new RegExp(`^${label} \\(\\d+\\)$`) });
}
