import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { heart, heartOutline } from 'ionicons/icons';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useToast } from '@/components/ui/toasts';
import { activityQuery, favoriteSpotsQuery, spotFansQuery, statsQuery } from '@/lib/queries';
import { useSignInGate } from '@/lib/sign-in-gate';
import { favoriteSpot, unfavoriteSpot } from '@/lib/spots';

type Props = {
  spot: { id: string; name: string };
  /** `icon`: o coração redondo dos cards; `button`: o botão com texto das páginas e do painel do mapa. */
  variant?: 'icon' | 'button';
};

/**
 * Favoritar um lugar (ou tirar dos favoritos). Muda na hora, antes da resposta do servidor; se der erro,
 * volta como estava. Os favoritos entram na contagem de lugares do perfil.
 */
export function FavoriteButton({ spot, variant = 'button' }: Props) {
  const { userId, requireSignIn } = useSignInGate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const favorites = favoriteSpotsQuery(userId);
  const { data } = useQuery(favorites);
  const favorite = data?.has(spot.id) ?? false;

  const mutation = useMutation({
    mutationFn: (next: boolean) => (next ? favoriteSpot(spot.id) : unfavoriteSpot(spot.id, userId!)),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: favorites.queryKey });
      const previous = queryClient.getQueryData(favorites.queryKey);
      queryClient.setQueryData(favorites.queryKey, (current) => {
        const ids = new Set(current);
        if (next) ids.add(spot.id);
        else ids.delete(spot.id);
        return ids;
      });
      return { previous };
    },
    onError: (_error, _next, context) => {
      queryClient.setQueryData(favorites.queryKey, context?.previous);
      toast('Não foi possível salvar. Tente de novo.', { tone: 'error' });
    },
    onSuccess: (_data, next) => {
      if (next) toast(`${spot.name} está nos seus favoritos.`);
      else toast('Tirado dos favoritos.', { action: { label: 'Desfazer', onClick: () => mutation.mutate(true) } });
    },
    // Só chega aqui quem entrou (o toque de visitante para na explicação): userId existe.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: favorites.queryKey }),
        queryClient.invalidateQueries({ queryKey: statsQuery(userId!).queryKey }),
        // "N pessoas favoritaram" e os lugares no próprio perfil.
        queryClient.invalidateQueries({ queryKey: spotFansQuery(spot.id).queryKey }),
        queryClient.invalidateQueries({ queryKey: activityQuery(userId!).queryKey }),
      ]),
  });

  // Até saber quais são os favoritos, não dá para dizer o que o toque faz (visitantes não têm: já pode tocar).
  const disabled = (!!userId && !data) || mutation.isPending;
  const toggle = () => {
    if (!requireSignIn('Para favoritar lugares e ver todos eles juntos no seu perfil, entre na sua conta.')) return;
    mutation.mutate(!favorite);
  };

  if (variant === 'icon') {
    return (
      <button
        type="button"
        aria-label={favorite ? `Tirar ${spot.name} dos favoritos` : `Favoritar ${spot.name}`}
        title={favorite ? 'Tirar dos favoritos' : 'Favoritar'}
        disabled={disabled}
        onClick={toggle}
        className={`flex size-10 shrink-0 items-center justify-center rounded-full transition-[transform,background-color] active:scale-90 disabled:opacity-60 pointer-coarse:size-11 ${
          favorite ? 'bg-spot text-on-spot' : 'bg-accent text-on-accent hover:bg-border'
        }`}>
        <Icon icon={favorite ? heart : heartOutline} className="size-5" />
      </button>
    );
  }
  return (
    <Button
      label={favorite ? 'Nos seus favoritos' : 'Favoritar'}
      icon={favorite ? heart : heartOutline}
      variant={favorite ? 'accent' : 'spot'}
      title={favorite ? 'Tirar dos favoritos' : undefined}
      disabled={disabled}
      onClick={toggle}
    />
  );
}
