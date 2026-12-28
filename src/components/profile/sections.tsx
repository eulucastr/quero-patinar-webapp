import type { ProfileFormState, Step } from '@/components/profile/use-profile-form';
import { CepField } from '@/components/profile/cep-field';
import { ChoiceGroup } from '@/components/ui/choice-group';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { GENDERS, LEVELS, MODALITIES, SKATES } from '@/lib/profile';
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

  if (step === 'voce') {
    const feedback = USERNAME_FEEDBACK[form.usernameStatus];
    return (
      <>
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
            onChange={(event) => set('username', event.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
            error={errors.username}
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
          options={MODALITIES}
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
      <ChoiceGroup
        label="Gênero (opcional)"
        options={GENDERS}
        selected={values.gender ? [values.gender] : []}
        onChange={(value) => set('gender', values.gender === value ? null : value)}
      />
      <Switch label="Mostrar minha idade" checked={values.showAge} onChange={(value) => set('showAge', value)} />
      <Switch label="Mostrar meu gênero" checked={values.showGender} onChange={(value) => set('showGender', value)} />
    </>
  );
}
