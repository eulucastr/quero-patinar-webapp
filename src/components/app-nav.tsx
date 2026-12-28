import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { add, calendar, map, notifications, people, person, shieldCheckmark } from 'ionicons/icons';
import { useLayoutEffect, useRef, useState } from 'react';

import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { useAuth } from '@/lib/auth';
import { unreadCountQuery } from '@/lib/queries';

type Tab = {
  to: '/' | '/comunidade' | '/eventos' | '/avisos' | '/moderacao' | '/perfil';
  label: string;
  icon: string;
  /** Cor do ícone quando a aba está aberta (classe completa, para o Tailwind encontrar). */
  highlight?: string;
  adminOnly?: boolean;
};

const TABS: Tab[] = [
  { to: '/', label: 'Mapa', icon: map },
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

/**
 * Mostra o nome da aba aberta só se ele couber inteiro na barra do celular; senão fica só o ícone
 * (a pílula branca já marca a aba). Nada de nome cortado com reticências.
 */
function useLabelFits(label: string) {
  const bar = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    const check = () => {
      const items = element.querySelectorAll('a').length;
      // Largura interna da barra, menos os outros ícones (40px cada) e ícone + folgas da aba aberta (50px).
      const available = element.clientWidth - 16 - (items - 1) * 40 - 50;
      setFits((measure.current?.offsetWidth ?? 0) <= available);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [label]);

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
  const navigate = useNavigate();
  const { isAdmin, session, profile } = useAuth();
  const { data: unread = 0 } = useQuery({
    ...unreadCountQuery(session?.user.id ?? ''),
    enabled: !!session && !!profile?.cep,
  });
  const nameOf = (tab: Tab) =>
    tab.to === '/avisos' && unread > 0 ? `${tab.label}, ${unread} ${unread === 1 ? 'novo' : 'novos'}` : tab.label;
  const [adding, setAdding] = useState(false);
  const tabs = TABS.filter((tab) => !tab.adminOnly || isAdmin);
  const path = useRouterState({ select: (state) => state.location.pathname });
  const activeLabel = tabs.find((tab) => tab.to === path)?.label ?? '';
  const { bar, measure, fits } = useLabelFits(activeLabel);

  function create(to: '/novo-pico' | '/novo-grupo' | '/novo-evento') {
    setAdding(false);
    navigate({ to });
  }

  return (
    <>
      {showOnMobile && (
        <nav
          aria-label="Principal"
          className="fixed inset-x-4 bottom-safe z-30 mx-auto flex max-w-xl items-center gap-2 lg:hidden">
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
          </div>
          <button
            type="button"
            aria-label="Adicionar"
            onClick={() => setAdding(true)}
            className={`flex size-[60px] shrink-0 items-center justify-center rounded-full text-white transition-transform active:scale-95 ${BAR}`}>
            <Icon icon={add} className="size-7" />
          </button>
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

        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mb-3 flex h-12 items-center gap-3 rounded-full border border-white/25 px-4 text-label text-[15px] text-white transition-colors hover:bg-white/10">
          <Icon icon={add} className="size-[22px]" />
          Criar
        </button>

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

      <Dialog open={adding} title="O que vamos criar?" onClose={() => setAdding(false)}>
        <p className="text-muted">Coloque no mapa para a galera achar.</p>
        <Button label="Novo pico" variant="spot" onClick={() => create('/novo-pico')} />
        <Button label="Novo grupo" variant="group" onClick={() => create('/novo-grupo')} />
        <Button label="Novo evento" variant="event" onClick={() => create('/novo-evento')} />
      </Dialog>
    </>
  );
}
