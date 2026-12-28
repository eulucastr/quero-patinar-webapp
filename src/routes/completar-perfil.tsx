import { createFileRoute } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';

import { ProfileSection } from '@/components/profile/sections';
import { STEPS, useProfileForm } from '@/components/profile/use-profile-form';
import { Button } from '@/components/ui/button';
import { usePageTitle } from '@/components/ui/page';
import { useAuth } from '@/lib/auth';
import { focusFirstError } from '@/lib/focus-error';

export const Route = createFileRoute('/completar-perfil')({ component: CompletarPerfilScreen });

function CompletarPerfilScreen() {
  usePageTitle('Complete seu perfil');
  const { reload, signOut } = useAuth();
  const form = useProfileForm();
  const [index, setIndex] = useState(0);
  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  function goTo(next: number) {
    setIndex(next);
    // Cada etapa começa no topo da tela.
    window.scrollTo({ top: 0 });
  }

  async function next(event: FormEvent) {
    event.preventDefault();
    if (!form.validate([step.id])) return focusFirstError();
    if (!last) return goTo(index + 1);

    const result = await form.save();
    if (result === 'ok') await reload();
    if (result === 'username') goTo(0);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 p-4 pb-8">
      <h1 className="pt-2 text-center text-subtitle">Complete seu perfil</h1>
      <div className="flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={index + 1}>
        {STEPS.map((item, position) => (
          <span key={item.id} className={`h-1.5 flex-1 rounded-full ${position <= index ? 'bg-primary' : 'bg-border'}`} />
        ))}
      </div>
      <div>
        <p className="text-label text-muted">
          Etapa {index + 1} de {STEPS.length}
        </p>
        <h2 className="text-title">{step.title}</h2>
      </div>

      <form key={step.id} noValidate onSubmit={next} className="flex flex-col gap-4">
        <ProfileSection step={step.id} form={form} />
        {!!form.errors.form && (
          <p role="alert" className="text-label text-danger">
            {form.errors.form}
          </p>
        )}
        <Button
          type="submit"
          label={form.saving ? 'Salvando…' : last ? 'Concluir' : 'Continuar'}
          disabled={form.saving}
        />
        <Button
          label={index === 0 ? 'Sair' : 'Voltar'}
          variant="accent"
          onClick={index === 0 ? signOut : () => goTo(index - 1)}
          disabled={form.saving}
        />
      </form>
    </main>
  );
}
