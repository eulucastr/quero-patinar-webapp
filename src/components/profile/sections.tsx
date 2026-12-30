import { closeCircle } from 'ionicons/icons';
import { useRef } from 'react';

import type { ProfileFormState, Step } from '@/components/profile/use-profile-form';
import { CepField } from '@/components/profile/cep-field';
import { Avatar } from '@/components/ui/avatar';
import { ChoiceGroup } from '@/components/ui/choice-group';
import { Icon } from '@/components/ui/icon';
import { ImageField } from '@/components/ui/image-field';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/lib/auth';
import { avatarImage, maskWhatsapp } from '@/lib/people';
import { LEVELS, SKATES } from '@/lib/profile';
import { useModalities } from '@/lib/use-modalities';
import type { UsernameStatus } from '@/lib/use-username-availability';

function maskDate(text: string) {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

function toggle<T>(list: T[], item: T) {
  return list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
}

const USERNAME_FEEDBACK: Record<UsernameStatus, { text: string; className: string }> = {
  idle: {
    text: 'De 3 a 20 letras, números, ponto ou _.',
    className: 'text-muted',
  },
  invalid: {
    text: 'De 3 a 20 letras, números, ponto ou _.',
    className: 'text-muted',
  },
  checking: { text: 'Verificando…', className: 'text-muted' },
  available: { text: '✓ Disponível', className: 'text-success' },
  taken: { text: '✗ Já em uso', className: 'text-danger' },
  unknown: { text: 'Não deu para verificar agora.', className: 'text-muted' },
};

export function ProfileSection({ step, form }: { step: Step; form: ProfileFormState }) {
  const { values, errors, set } = form;
  const usernameInput = useRef<HTMLInputElement>(null);
  // As ativas e as arquivadas que o perfil salvo já tem.
  const { profile } = useAuth();
  const savedPhoto = profile?.avatar_path ?? null;
  const modalityOptions = useModalities().choices(profile?.modalities ?? []);

  if (step === 'voce') {
    const feedback = USERNAME_FEEDBACK[form.usernameStatus];
    return (
      <>
        {/* Foto de perfil (opcional): aparece no perfil e nas listas de participantes, de quem vai e de quem favoritou. */}
        <ImageField
          kind="avatar"
          noun="foto"
          title="Foto de perfil"
          stored={avatarImage(savedPhoto)}
          picked={values.photo}
          removed={values.removePhoto}
          onPick={(picked) => {
            set('photo', picked);
            set('removePhoto', false);
          }}
          onRemove={() => {
            set('photo', null);
            set('removePhoto', true);
          }}
          disabled={form.saving}
          placeholder={<Avatar name={values.name || '?'} size={112} />}
        />
        <TextField
          label="Nome"
          value={values.name}
          onChange={(event) => set('name', event.target.value)}
          error={errors.name}
          maxLength={60}
          autoComplete="name"
        />
        <div className="flex flex-col gap-1">
          <TextField
            label="Nome de usuário"
            value={values.username}
            ref={usernameInput}
            onChange={(event) => form.editUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
            error={errors.username}
            trailing={
              values.username && (
                <button
                  type="button"
                  aria-label="Apagar nome de usuário"
                  title="Apagar"
                  onClick={() => {
                    form.editUsername('');
                    usernameInput.current?.focus();
                  }}
                  className="flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:text-fg pointer-coarse:size-11">
                  <Icon icon={closeCircle} className="size-5" />
                </button>
              )
            }
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
            placeholder="ex.: ana_patins"
          />
          {!errors.username && (
            <p aria-live="polite" className={`text-label ${feedback.className}`}>
              {feedback.text}
            </p>
          )}
        </div>
        <TextField
          label="Data de nascimento"
          value={values.birthDate}
          onChange={(event) => set('birthDate', maskDate(event.target.value))}
          error={errors.birthDate}
          inputMode="numeric"
          autoComplete="bday"
          placeholder="DD/MM/AAAA"
        />
      </>
    );
  }

  if (step === 'local') return <CepField form={form} />;

  if (step === 'estilo') {
    return (
      <>
        <ChoiceGroup
          label="Patins (pode marcar os dois)"
          options={SKATES}
          selected={values.skates}
          multiple
          error={errors.skates}
          onChange={(value) => set('skates', toggle(values.skates, value))}
        />
        <ChoiceGroup
          label="Modalidades"
          options={modalityOptions}
          selected={values.modalities}
          multiple
          error={errors.modalities}
          onChange={(value) => set('modalities', toggle(values.modalities, value))}
        />
        <ChoiceGroup
          label="Nível"
          options={LEVELS}
          selected={values.level ? [values.level] : []}
          error={errors.level}
          onChange={(value) => set('level', value)}
        />
      </>
    );
  }

  return (
    <>
      <TextField
        label="Sobre você (opcional)"
        multiline
        value={values.bio}
        onChange={(event) => set('bio', event.target.value)}
        maxLength={300}
      />
      <div className="flex flex-col gap-2">
        <TextField
          label="WhatsApp (opcional)"
          value={values.whatsapp}
          onChange={(event) => {
            const text = maskWhatsapp(event.target.value);
            set('whatsapp', text);
            // Sem número, não há o que mostrar.
            if (!text) set('showWhatsapp', false);
          }}
          error={errors.whatsapp}
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(21) 98765-4321"
        />
        <Switch
          label="Mostrar meu WhatsApp no perfil"
          checked={values.showWhatsapp}
          onChange={(value) => set('showWhatsapp', value)}
        />
        <p className="text-label text-muted">
          Com isso ligado, quem estiver logado no app vê um botão para conversar com você no WhatsApp (e o seu número).
          Desligado, o número fica só com você.
        </p>
      </div>
    </>
  );
}
