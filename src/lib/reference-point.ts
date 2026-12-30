import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth';
import { locateCep, lookupCep } from '@/lib/cep';
import { LocationError, locationPermission, type LocationProblem, type Point } from '@/lib/location';
import { requestPosition } from '@/lib/location-consent';

// De onde medir as distâncias: sempre a localização atual; se a pessoa não permitir (ou o aparelho
// não conseguir), o ponto do CEP do perfil. A posição atual fica só na tela, nunca vai ao servidor.

export type Reference =
  | { point: Point; source: 'gps' }
  | {
      point: Point;
      source: 'cep';
      cep: string;
      gps: 'locating' | LocationProblem;
    }
  | { point: null; source: null; gps: 'locating' | LocationProblem };

const gpsQuery = queryOptions({
  queryKey: ['reference', 'gps'],
  queryFn: async () => {
    // Bloqueada: não adianta pedir de novo (o navegador nem mostra o pedido).
    if ((await locationPermission()) === 'denied') throw new LocationError('denied');
    // Antes do pedido do navegador, a explicação do app (uma vez; "Agora não" fica guardado).
    return requestPosition('auto');
  },
  retry: false,
  staleTime: 5 * 60 * 1000,
  refetchOnWindowFocus: true,
});

/** Ponto do CEP quando o perfil não tem o ponto salvo (o serviço de mapas falhou no cadastro). */
const cepPointQuery = (cep: string) =>
  queryOptions({
    queryKey: ['reference', 'cep', cep],
    queryFn: async () => locateCep(await lookupCep(cep)),
    staleTime: Infinity,
    retry: 1,
  });

export function useReference(): Reference & { retryGps: () => void } {
  const { profile } = useAuth();
  const gps = useQuery(gpsQuery);
  const saved =
    profile?.home_latitude != null && profile.home_longitude != null
      ? { latitude: profile.home_latitude, longitude: profile.home_longitude }
      : null;
  const looked = useQuery({
    ...cepPointQuery(profile?.cep ?? ''),
    enabled: !saved && !!profile?.cep,
  });
  const queryClient = useQueryClient();
  // A pessoa pediu ("Usar minha localização", "Tentar de novo"): aí a explicação aparece mesmo depois de um
  // "Agora não".
  const retryGps = () =>
    void requestPosition('user').then(
      (point) => queryClient.setQueryData(gpsQuery.queryKey, point),
      () => gps.refetch(),
    );

  if (gps.data) return { point: gps.data, source: 'gps', retryGps };
  const status = gps.error ? (gps.error instanceof LocationError ? gps.error.problem : 'failed') : 'locating';
  const cepPoint = saved ?? looked.data ?? null;
  if (cepPoint && profile?.cep)
    return {
      point: cepPoint,
      source: 'cep',
      cep: profile.cep,
      gps: status,
      retryGps,
    };
  return { point: null, source: null, gps: status, retryGps };
}
