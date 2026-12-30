import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { add, calendar, location, logInOutline, map, notifications, people, person, shieldCheckmark } from 'ionicons/icons';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Logo } from '@/components/logo';
import { Icon } from '@/components/ui/icon';
import { useAuth } from '@/lib/auth';
import { unreadCountQuery } from '@/lib/queries';
import { rememberReturnPath } from '@/lib/return-path';

type Tab = {
  to: '/' | '/lugares' | '/comunidade' | '/eventos' | '/avisos' | '/moderacao' | '/perfil';
  label: string;
  icon: string;
  /** Cor do ícone quando a aba está aberta (classe completa, para o Tailwind encontrar). */
  highlight?: string;
  adminOnly?: boolean;
};

const TABS: Tab[] = [
  { to: '/', label: 'Mapa', icon: map },
  { to: '/lugares', label: 'Lugares', icon: location, highlight: 'group-data-[status=active]:text-spot' },
  { to: '/comunidade', label: 'Comunidade', icon: people, highlight: 'group-data-[status=active]:text-group' },
  { to: '/eventos', label: 'Eventos', icon: calendar, highlight: 'group-data-[status=active]:text-event' },
  { to: '/avisos', label: 'Avisos', icon: notifications },
  { to: '/moderacao', label: 'Moderação', icon: shieldCheckmark, adminOnly: true },
  { to: '/perfil', label: 'Perfil', icon: person },
];

// No escuro a barra continua escura, um pouco mais clara que o fundo.
// Itens com 40x44px, como no app: cabe o nome da aba aberta até em telas de 360px.
const BAR = 'bg-primary dark:bg-accent shadow-float';
const ACTIVE = { exact: true, includeSearch: false } as const;

/** As abas que visitantes (sem entrar) veem. */
const GUEST_TABS: Tab['to'][] = ['/', '/lugares', '/comunidade', '/eventos'];

/**
 * Mostra o nome da aba aberta só se ele couber inteiro na barra do celular; senão fica só o ícone
 * (a pílula branca já marca a aba). Nada de nome cortado com reticências.
 */
function useLabelFits(label: string, reserved = 0) {
  const bar = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    const check = () => {
      const items = element.querySelectorAll('a').length;
      // Largura interna da barra, menos os outros ícones (40px cada) e ícone + folgas da aba aberta (50px).
      const available = element.clientWidth - 16 - (items - 1) * 40 - 50 - reserved;
      setFits((measure.current?.offsetWidth ?? 0) <= available);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [label, reserved]);

  return { bar, measure, fits };
}

/** Bolinha com quantos avisos novos há (no ícone da aba Avisos). */
function Badge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span
      aria-hidden
      className="absolute -top-1.5 -right-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-primary bg-event px-1 text-[10px] leading-none font-bold text-white dark:border-accent">
      {count > 99 ? '99+' : count}
    </span>
  );
}

/**
 * Navegação principal. No celular, a barra flutuante na base (só nas abas, como no app);
 * no computador, uma barra lateral flutuante com os nomes das seções, em todas as telas.
 */
export function AppNav({ showOnMobile }: { showOnMobile: boolean }) {
  const { isAdmin, session, profile } = useAuth();
  const countsUnread = !!session && !!profile?.cep;
  const { data: unread = 0, refetch: refreshUnread } = useQuery({
    ...unreadCountQuery(session?.user.id ?? ''),
    enabled: countsUnread,
  });
  const nameOf = (tab: Tab) =>
    tab.to === '/avisos' && unread > 0 ? `${tab.label}, ${unread} ${unread === 1 ? 'novo' : 'novos'}` : tab.label;
  const navigate = useNavigate();
  // "Criar" leva ao mapa no modo de marcar o ponto (a mira): clicar no mapa escolhe onde.
  const placing = useRouterState({
    select: (state) => state.location.pathname === '/' && (state.location.search as { criar?: boolean }).criar === true,
  });
  // Visitantes (sem entrar) veem só as abas públicas, e um "Entrar" no lugar de Criar.
  const guest = !session;
  const tabs = TABS.filter((tab) => (!tab.adminOnly || isAdmin) && (!guest || GUEST_TABS.includes(tab.to)));
  const path = useRouterState({ select: (state) => state.location.pathname });
  // Ao trocar de aba, confere se há avisos novos (só a contagem: um pedido pequeno). Ao abrir o app, a busca
  // normal já confere.
  const lastPath = useRef(path);
  useEffect(() => {
    if (lastPath.current === path) return;
    lastPath.current = path;
    if (countsUnread && TABS.some((tab) => tab.to === path)) void refreshUnread({ cancelRefetch: false });
  }, [path, countsUnread, refreshUnread]);
  const href = useRouterState({ select: (state) => state.location.href });
  const activeLabel = tabs.find((tab) => tab.to === path)?.label ?? '';
  // O "Entrar" do celular é mais largo que um ícone: sobra menos espaço para o nome da aba aberta.
  const { bar, measure, fits } = useLabelFits(activeLabel, guest ? 40 : 0);
  // Entrando, volta para esta página.
  const signIn = () => rememberReturnPath(href);

  return (
    <>
      {showOnMobile && (
        <nav
          aria-label="Principal"
          className="fixed inset-x-4 bottom-safe z-30 mx-auto flex max-w-xl items-center lg:hidden">
          <div
            ref={bar}
            className={`relative flex h-[60px] min-w-0 flex-1 items-center justify-between rounded-full px-2 ${BAR}`}>
            {/* Mede o nome da aba aberta, sem aparecer. */}
            <span ref={measure} aria-hidden className="invisible absolute text-label whitespace-nowrap">
              {activeLabel}
            </span>
            {tabs.map((tab) => (
              <Link
                key={tab.to}
                to={tab.to}
                aria-label={nameOf(tab)}
                activeOptions={ACTIVE}
                className="group flex h-11 min-w-10 shrink-0 items-center justify-center gap-1 rounded-full text-white data-[status=active]:min-w-0 data-[status=active]:shrink data-[status=active]:bg-white data-[status=active]:px-3 data-[status=active]:text-near-black">
                <span className={`relative flex ${tab.highlight ?? ''}`}>
                  <Icon icon={tab.icon} className="size-[22px]" />
                  {tab.to === '/avisos' && <Badge count={unread} />}
                </span>
                {fits && (
                  <span className="hidden text-label whitespace-nowrap group-data-[status=active]:inline">
                    {tab.label}
                  </span>
                )}
              </Link>
            ))}
            {guest && (
              <Link
                to="/entrar"
                onClick={signIn}
                className="flex h-11 shrink-0 items-center rounded-full bg-white px-4 text-label text-near-black">
                Entrar
              </Link>
            )}
          </div>
        </nav>
      )}

      <nav
        aria-label="Principal"
        className={`fixed top-4 bottom-4 left-4 z-30 hidden w-[216px] flex-col gap-1 rounded-lg p-3 lg:flex ${BAR}`}>
        <Link to="/" className="mb-4 flex items-center gap-3 rounded-md px-2 py-2 text-white">
          <span className="flex size-10 items-center justify-center rounded-md bg-white text-near-black">
            <Logo className="h-6" />
          </span>
          <span className="text-subtitle leading-tight">Quero Patinar</span>
        </Link>

        {guest ? (
          <Link
            to="/entrar"
            onClick={signIn}
            className="mb-3 flex h-12 items-center gap-3 rounded-full bg-white px-4 text-label text-[15px] text-near-black transition-opacity hover:opacity-90">
            <Icon icon={logInOutline} className="size-[22px]" />
            Entrar
          </Link>
        ) : (
          <button
            type="button"
            aria-pressed={placing}
            onClick={() => navigate({ to: '/', search: placing ? {} : { criar: true } })}
            className="mb-3 flex h-12 items-center gap-3 rounded-full border border-white/25 px-4 text-label text-[15px] text-white transition-colors hover:bg-white/10 aria-pressed:bg-white aria-pressed:text-near-black">
            <Icon icon={add} className="size-[22px]" />
            Criar
          </button>
        )}

        {tabs.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            aria-label={nameOf(tab)}
            activeOptions={ACTIVE}
            className="group flex h-12 items-center gap-3 rounded-full px-4 text-label text-[15px] text-white/85 transition-colors hover:bg-white/10 hover:text-white data-[status=active]:bg-white data-[status=active]:text-near-black">
            <span className={`relative flex ${tab.highlight ?? ''}`}>
              <Icon icon={tab.icon} className="size-[22px]" />
              {tab.to === '/avisos' && <Badge count={unread} />}
            </span>
            {tab.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
