import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  barChartOutline,
  chevronForward,
  heart,
  location,
  locationOutline,
  logoWhatsapp,
  shareSocialOutline,
  timeOutline,
  trashOutline,
} from 'ionicons/icons';
import type { ReactNode } from 'react';

import { DateBadge } from '@/components/event/date-badge';
import { GroupLogo } from '@/components/group/group-logo';
import { MapHeader } from '@/components/map/map-header';
import { ActivityTabs, type TabItem } from '@/components/profile/activity-tabs';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { rollerSkateOutline } from '@/components/ui/custom-icons';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { StoredImage } from '@/components/ui/stored-image';
import { useDialogs } from '@/components/ui/dialogs';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { timeRange } from '@/lib/dates';
import type { AppEvent } from '@/lib/events';
import { logoImage, type Group } from '@/lib/groups';
import {
  avatarImage,
  formatWhatsapp,
  profileUrl,
  removeProfilePhoto,
  whatsappUrl,
  type Activity,
  type PublicProfile,
} from '@/lib/people';
import { labelFor, LEVELS, skatesLabel } from '@/lib/profile';
import { activityQuery, cityViewQuery, refreshAll } from '@/lib/queries';
import { shareLink } from '@/lib/share';
import { imageSources } from '@/lib/storage';
import { useModalities } from '@/lib/use-modalities';

type Place = Activity['places'][number];

// Linhas das listas (nas abas e no "Mostrar todos").
const ROW = '-mx-2 flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent';

function Texts({ title, detail }: { title: string; detail: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="line-clamp-2 leading-5">{title}</span>
      <span className="flex min-w-0 items-center gap-1 truncate text-label text-muted">{detail}</span>
    </div>
  );
}

function PlaceImage({ place, size }: { place: Place; size: number }) {
  const photo = imageSources('spot-photos', place.photo_path);
  return photo ? (
    <span className="block shrink-0 overflow-hidden rounded-md" style={{ width: size, height: size }}>
      <StoredImage src={photo} alt="" className="size-full" />
    </span>
  ) : (
    <span
      className="flex shrink-0 items-center justify-center rounded-md bg-spot text-on-spot"
      style={{ width: size, height: size }}>
      <Icon icon={location} className="size-5" />
    </span>
  );
}

function placeDetail(place: Place, isMe: boolean) {
  return (
    <>
      {place.favorite && <Icon icon={heart} className="size-3.5 shrink-0" />}
      <span className="truncate">
        {[place.favorite && 'Favorito', place.added && (isMe ? 'Você adicionou' : 'Adicionou')]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </>
  );
}

/** Só o horário (o dia já está no bloco da data, ao lado); os que já passaram dizem isso. */
function eventDetail(event: AppEvent) {
  const past = new Date(event.ends_at).getTime() < Date.now();
  return (
    <>
      <Icon icon={timeOutline} className="size-3.5 shrink-0" />
      <span className="truncate">
        {past && 'Já foi · '}
        {timeRange(new Date(event.starts_at), new Date(event.ends_at))}
      </span>
    </>
  );
}

const groupRow = (group: Group) => (
  <Link to="/grupo/$id" params={{ id: group.id }} className={ROW}>
    <GroupLogo image={logoImage(group.logo_path)} size={44} />
    <Texts title={group.name} detail={group.city} />
    <Icon icon={chevronForward} className="size-5 shrink-0 text-muted" />
  </Link>
);

const eventRow = (event: AppEvent) => (
  <Link to="/evento/$id" params={{ id: event.id }} className={ROW}>
    <DateBadge date={new Date(event.starts_at)} />
    <Texts title={event.title} detail={eventDetail(event)} />
    <Icon icon={chevronForward} className="size-5 shrink-0 text-muted" />
  </Link>
);

/** Um dado do perfil com ícone: "Nível · Intermediário". `iconSize`: ícones de traço mais pesado pedem menos. */
function Fact({
  icon,
  label,
  value,
  iconSize = 'size-5',
}: {
  icon: string;
  label: string;
  value: ReactNode;
  iconSize?: string;
}) {
  return (
    <li className="flex min-w-0 items-center gap-3">
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
        <Icon icon={icon} className={iconSize} />
      </span>
      <div className="min-w-0">
        <p className="text-label text-muted">{label}</p>
        {/* Quebra a linha em vez de cortar: nomes de cidade longos ("São José do Vale do Rio Preto") cabem. */}
        <div className="leading-5 break-words">{value}</div>
      </div>
    </li>
  );
}

type Props = {
  person: PublicProfile;
  /** O próprio perfil: os textos falam com a pessoa ("Você…") e o botão de WhatsApp não aparece. */
  isMe: boolean;
  /** Ações ao lado do nome (Editar perfil no próprio perfil). */
  actions?: ReactNode;
  /** Coluna da direita no computador (abaixo de tudo no celular): tema e sair, no próprio perfil. */
  aside?: ReactNode;
};

/**
 * Um perfil como as outras pessoas o veem: foto e nome; o bloco com bio, nível, patins, cidade e modalidades; e os
 * carrosséis de grupos, lugares e eventos (com "Mostrar tudo" quando são muitos).
 */
export function PersonProfile({ person, isMe, actions, aside }: Props) {
  const toast = useToast();
  const { confirm } = useDialogs();
  const { isAdmin } = useAuth();
  const { label: modalityName } = useModalities();
  const { data: view } = useQuery(cityViewQuery(person.city));
  const activity = useQuery(activityQuery(person.id));
  const firstName = person.name.split(/\s+/)[0];
  const of = isMe ? '' : ` de ${firstName}`;

  /** A moderação pode tirar a foto de perfil de alguém (só tirar). A pessoa recebe um aviso. */
  async function removePhoto() {
    const ok = await confirm({
      title: `Remover a foto de ${firstName}?`,
      message: `A foto sai do perfil e ${firstName} recebe um aviso. Isso não pode ser desfeito.`,
      confirmLabel: 'Remover foto',
      destructive: true,
    });
    if (!ok) return;
    try {
      await removeProfilePhoto(person.id);
      await refreshAll();
      toast(`Foto removida. ${firstName} recebeu um aviso.`);
    } catch {
      toast('Não foi possível remover a foto. Tente de novo.', { tone: 'error' });
    }
  }

  async function share() {
    const result = await shareLink({
      title: `${person.name} no Quero Patinar`,
      text: `Veja o perfil de ${person.name} (@${person.username}) no Quero Patinar.`,
      url: profileUrl(person.username),
    });
    if (result === 'copied') toast('Link do perfil copiado.');
    if (result === 'failed') toast('Não foi possível copiar o link.', { tone: 'error' });
  }

  const data = activity.data;
  const placeRow = (place: Place) => (
    <Link to="/lugar/$id" params={{ id: place.id }} className={ROW}>
      <PlaceImage place={place} size={44} />
      <Texts title={place.name} detail={placeDetail(place, isMe)} />
      <Icon icon={chevronForward} className="size-5 shrink-0 text-muted" />
    </Link>
  );

  return (
    <>
      <MapHeader view={view ?? null} height={220} />
      <div className="mx-auto flex w-full max-w-xl flex-col lg:max-w-5xl">
        {/* A foto sobe para cima do mapa. No computador, alinhada à esquerda com o nome ao lado. */}
        {/* No celular a foto sobe sobre o mapa e o resto vem embaixo, centralizado. No computador fica tudo numa
            linha, centralizado na altura da foto, logo abaixo do mapa (nada encosta nele). */}
        <div className="relative -mt-12 flex flex-col items-center px-4 text-center lg:mt-6 lg:flex-row lg:gap-4 lg:text-left">
          <Avatar name={person.name} image={avatarImage(person.avatar_path)} size={96} viewable />
          <div className="flex flex-col items-center lg:items-start">
            <h2 className="text-title">{person.name}</h2>
            <p className="text-muted">@{person.username}</p>
          </div>
          <div className="mt-3 flex w-full flex-col gap-2 sm:w-auto sm:flex-row lg:mt-0 lg:ml-auto">
            {!isMe && person.whatsapp && (
              <a
                href={whatsappUrl(person.whatsapp)}
                target="_blank"
                rel="noreferrer"
                title={formatWhatsapp(person.whatsapp)}
                className={buttonClass('primary', '', 'sm')}>
                <Icon icon={logoWhatsapp} className="size-[18px]" />
                Conversar no WhatsApp
              </a>
            )}
            {actions}
            {isAdmin && !isMe && person.avatar_path && (
              <Button label="Remover foto" icon={trashOutline} variant="danger" size="sm" onClick={removePhoto} />
            )}
            <Button
              label={isMe ? 'Compartilhar perfil' : 'Compartilhar'}
              icon={shareSocialOutline}
              variant="accent"
              size="sm"
              onClick={share}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:pt-6">
          <div className="flex min-w-0 flex-col gap-6">
            {/* Quem é a pessoa: bio e modalidades; depois de uma linha, nível, patins e cidade. */}
            <Card aria-label={isMe ? 'Sobre você' : `Sobre ${firstName}`} role="region" className="gap-4!">
              {/* Sem bio, nada (no próprio perfil, o convite para escrever uma). */}
              {person.bio ? (
                <p className="whitespace-pre-line">{person.bio}</p>
              ) : (
                isMe && <p className="text-muted">Conte um pouco sobre você em Editar perfil.</p>
              )}
              <div className="flex flex-col gap-2">
                <span className="text-label text-muted">Modalidades</span>
                <div className="flex flex-wrap gap-2">
                  {person.modalities.map((modality) => (
                    <Chip key={modality} label={modalityName(modality)} />
                  ))}
                </div>
              </div>
              <ul className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
                <Fact
                  icon={barChartOutline}
                  iconSize="size-4"
                  label="Nível"
                  value={labelFor(LEVELS, person.level)}
                />
                <Fact icon={rollerSkateOutline} label="Patins" value={skatesLabel(person.skates)} />
                <Fact icon={locationOutline} label="Cidade" value={person.city} />
              </ul>
            </Card>

            {activity.isError ? (
              <p className="text-danger">Não foi possível carregar os grupos, lugares e eventos.</p>
            ) : !data ? (
              <div role="status" aria-label="Carregando" className="flex flex-col gap-3">
                <Skeleton className="h-12 w-full rounded-full" />
                <Skeleton className="h-16 w-full rounded-lg" />
                <Skeleton className="h-16 w-full rounded-lg" />
              </div>
            ) : (
              <ActivityTabs
                label={isMe ? 'Seus grupos, eventos e lugares' : `Grupos, eventos e lugares de ${firstName}`}
                tabs={[
                  {
                    id: 'groups',
                    label: 'Grupos',
                    tone: 'group',
                    allTitle: `Grupos${of}`,
                    empty: isMe ? 'Você ainda não participa de nenhum grupo.' : 'Ainda não participa de nenhum grupo.',
                    items: data.groups.map((group): TabItem => ({ key: group.id, row: groupRow(group) })),
                  },
                  {
                    // Primeiro os que vão acontecer, depois os que já foram.
                    id: 'events',
                    label: 'Eventos',
                    tone: 'event',
                    allTitle: `Eventos${of}`,
                    empty: isMe ? 'Nenhum evento confirmado.' : 'Nenhum evento confirmado por enquanto.',
                    items: [...data.going, ...data.went].map((event): TabItem => ({
                      key: event.id,
                      row: eventRow(event),
                    })),
                  },
                  {
                    id: 'places',
                    label: 'Lugares',
                    tone: 'spot',
                    allTitle: `Lugares${of}`,
                    empty: isMe
                      ? 'Favorite ou adicione lugares para eles aparecerem aqui.'
                      : 'Ainda não favoritou nem adicionou lugares.',
                    items: data.places.map((place): TabItem => ({ key: place.id, row: placeRow(place) })),
                  },
                ]}
              />
            )}
          </div>
          {aside && <div className="flex flex-col gap-4">{aside}</div>}
        </div>
      </div>
    </>
  );
}

/** O perfil enquanto carrega. */
export function PersonProfileSkeleton() {
  return (
    <div role="status" aria-label="Carregando">
      <Skeleton className="h-[220px] rounded-none" />
      <div className="mx-auto flex max-w-xl flex-col items-center gap-3 p-4">
        <Skeleton className="-mt-14 size-24 rounded-full" />
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-5 w-32" />
        <Skeleton className="mt-4 h-32 w-full rounded-lg" />
      </div>
    </div>
  );
}
