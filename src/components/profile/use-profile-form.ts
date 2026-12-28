import { useCallback, useRef, useState } from 'react';

import { useAuth } from '@/lib/auth';
import { CepError, cepDigits, formatCep, locateCep, lookupCep } from '@/lib/cep';
import type { Point } from '@/lib/location';
import {
  formatBirthDate,
  fromSkateList,
  isAdult,
  parseBirthDate,
  saveProfile,
  toSkateList,
  type Profile,
} from '@/lib/profile';
import { useUsernameAvailability } from '@/lib/use-username-availability';

export type Step = 'voce' | 'local' | 'estilo' | 'extras';

export const STEPS: { id: Step; title: string }[] = [
  { id: 'voce', title: 'Você' },
  { id: 'local', title: 'Onde você patina' },
  { id: 'estilo', title: 'Seu estilo' },
  { id: 'extras', title: 'Extras' },
];

function initialValues(profile: Profile | null, suggestedName: string) {
  return {
    name: profile?.name ?? suggestedName.slice(0, 60),
    username: profile?.username ?? '',
    birthDate: profile ? formatBirthDate(profile.birth_date) : '',
    cep: profile?.cep ? formatCep(profile.cep) : '',
    // A cidade vem do CEP; sem CEP salvo (perfil antigo), é preciso buscar de novo.
    city: profile?.cep ? profile.city : '',
    skates: toSkateList(profile?.skates),
    modalities: profile?.modalities ?? [],
    level: profile?.level,
    bio: profile?.bio ?? '',
    gender: profile?.gender ?? null,
    showAge: profile?.show_age ?? false,
    showGender: profile?.show_gender ?? false,
  };
}

type Values = ReturnType<typeof initialValues>;

/** Busca do CEP: 'ok' quando a cidade já foi preenchida por ele. */
export type CepStatus = 'idle' | 'loading' | 'ok' | 'not-found' | 'unavailable';
export type Errors = Partial<Record<keyof Values | 'form', string>>;

export function useProfileForm() {
  const { session, profile } = useAuth();
  const metadata = session?.user.user_metadata;
  const [values, setValues] = useState(() => initialValues(profile, String(metadata?.full_name ?? '')));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const usernameStatus = useUsernameAvailability(values.username, session?.user.id, profile?.username);

  const set = useCallback(<K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({
      ...current,
      [key]: undefined,
      form: undefined,
    }));
  }, []);

  // CEP → cidade (na hora) e ponto aproximado (em segundo plano, usado só para as distâncias).
  const [cepStatus, setCepStatus] = useState<CepStatus>(profile?.cep ? 'ok' : 'idle');
  const homePoint = useRef<Promise<Point | null>>(
    Promise.resolve(
      profile?.home_latitude != null && profile.home_longitude != null
        ? { latitude: profile.home_latitude, longitude: profile.home_longitude }
        : null,
    ),
  );
  const latestCep = useRef(values.cep);

  const lookup = useCallback(
    async (cep: string) => {
      setCepStatus('loading');
      try {
        const address = await lookupCep(cep);
        if (latestCep.current !== cep) return;
        set('city', address.city);
        setCepStatus('ok');
        homePoint.current = locateCep(address);
      } catch (cause) {
        if (latestCep.current !== cep) return;
        setCepStatus(cause instanceof CepError && cause.problem === 'not-found' ? 'not-found' : 'unavailable');
      }
    },
    [set],
  );

  const setCep = useCallback(
    (text: string) => {
      const cep = formatCep(text);
      if (cep === latestCep.current) return;
      latestCep.current = cep;
      set('cep', cep);
      set('city', '');
      setCepStatus('idle');
      homePoint.current = Promise.resolve(null);
      if (cepDigits(cep).length === 8) void lookup(cep);
    },
    [set, lookup],
  );

  const retryCep = useCallback(() => void lookup(latestCep.current), [lookup]);

  function stepErrors(step: Step): Errors {
    const found: Errors = {};
    if (step === 'voce') {
      const date = parseBirthDate(values.birthDate);
      if (values.name.trim().length < 2) found.name = 'Escreva seu nome.';
      if (usernameStatus === 'idle' || usernameStatus === 'invalid') {
        found.username = 'Use de 3 a 20 letras, números, ponto ou _.';
      } else if (usernameStatus === 'taken') found.username = 'Esse usuário já está em uso.';
      else if (usernameStatus === 'checking') found.username = 'Aguarde a verificação.';
      if (!date) found.birthDate = 'Escreva a data como DD/MM/AAAA.';
      else if (!isAdult(date)) found.birthDate = 'É preciso ter 18 anos ou mais.';
    }
    if (step === 'local') {
      if (cepDigits(values.cep).length !== 8) found.cep = 'Digite os 8 números do CEP.';
      else if (cepStatus === 'loading') found.cep = 'Aguarde: buscando o CEP.';
      else if (cepStatus === 'not-found') found.cep = 'CEP não encontrado. Confira os números.';
      else if (cepStatus !== 'ok' || values.city.trim().length < 2)
        found.cep = 'Não foi possível consultar o CEP agora. Tente de novo.';
    }
    if (step === 'estilo') {
      if (values.skates.length === 0) found.skates = 'Marque pelo menos um.';
      if (values.modalities.length === 0) found.modalities = 'Marque pelo menos uma.';
      if (!values.level) found.level = 'Escolha seu nível.';
    }
    return found;
  }

  /** Mostra os erros das etapas pedidas. Retorna true se não houver nenhum. */
  function validate(steps: Step[]) {
    const found: Errors = Object.assign({}, ...steps.map(stepErrors));
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  /** Retorna 'ok', 'username' (já usado por outra pessoa) ou 'error'. */
  async function save() {
    const birth_date = parseBirthDate(values.birthDate);
    const skates = fromSkateList(values.skates);
    if (!birth_date || !skates || !values.level) return 'error';

    setSaving(true);
    try {
      // O ponto do CEP é só um extra: se o serviço de mapas demorar, salva sem ele.
      const point = await Promise.race([
        homePoint.current.catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
      ]);
      await saveProfile({
        name: values.name.trim(),
        username: values.username,
        birth_date,
        city: values.city.trim(),
        skates,
        modalities: values.modalities,
        level: values.level,
        bio: values.bio.trim() || null,
        gender: values.gender,
        show_age: values.showAge,
        show_gender: values.showGender,
        cep: cepDigits(values.cep),
        home_latitude: point?.latitude ?? null,
        home_longitude: point?.longitude ?? null,
      });
      return 'ok';
    } catch (cause) {
      if ((cause as { code?: string }).code === '23505') {
        setErrors({ username: 'Esse usuário já está em uso.' });
        return 'username';
      }
      setErrors({ form: 'Não foi possível salvar. Tente de novo.' });
      return 'error';
    } finally {
      setSaving(false);
    }
  }

  return {
    values,
    errors,
    set,
    setCep,
    cepStatus,
    retryCep,
    validate,
    save,
    saving,
    usernameStatus,
  };
}

export type ProfileFormState = ReturnType<typeof useProfileForm>;
