import { lockClosed, refresh } from 'ionicons/icons';
import { useId } from 'react';

import type { ProfileFormState } from '@/components/profile/use-profile-form';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Spinner } from '@/components/ui/spinner';
import { TextField } from '@/components/ui/text-field';

const STATUS_ERRORS = {
  'not-found': 'CEP não encontrado. Confira os números.',
  unavailable: 'Não foi possível consultar o CEP agora. Tente de novo.',
} as const;

/** CEP obrigatório; a cidade é preenchida por ele e não dá para editar. */
export function CepField({ form }: { form: ProfileFormState }) {
  const { values, errors, cepStatus } = form;
  const hintId = useId();
  const statusError = cepStatus === 'not-found' || cepStatus === 'unavailable' ? STATUS_ERRORS[cepStatus] : undefined;

  return (
    <>
      <div className="flex flex-col gap-1">
        <TextField
          label="CEP"
          value={values.cep}
          onChange={(event) => form.setCep(event.target.value)}
          error={statusError ?? errors.cep}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="00000-000"
          maxLength={9}
          trailing={cepStatus === 'loading' ? <Spinner className="mr-3 size-5" /> : undefined}
        />
        {cepStatus === 'unavailable' && (
          <Button
            label="Tentar de novo"
            icon={refresh}
            variant="accent"
            size="sm"
            className="self-start"
            onClick={form.retryCep}
          />
        )}
        <a
          href="https://buscacepinter.correios.com.br/app/endereco/index.php"
          target="_blank"
          rel="noreferrer"
          className="self-start text-label text-muted underline">
          Não sei meu CEP
        </a>
      </div>

      <TextField
        label="Cidade"
        value={values.city}
        readOnly
        placeholder="Preenchida pelo CEP"
        aria-describedby={hintId}
        trailing={<Icon icon={lockClosed} className="mr-3 size-5 text-muted" />}
      />
      <p id={hintId} className="-mt-3 text-label text-muted">
        A cidade vem do CEP. Seu CEP não aparece para ninguém: ele serve só para mostrar distâncias quando a localização
        do aparelho estiver desligada.
      </p>
    </>
  );
}
