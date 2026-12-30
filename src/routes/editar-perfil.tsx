import { createFileRoute } from '@tanstack/react-router';
import type { FormEvent } from 'react';

import { ProfileSection } from '@/components/profile/sections';
import { STEPS, useProfileForm } from '@/components/profile/use-profile-form';
import { Button } from '@/components/ui/button';
import { StackPage, useGoBack } from '@/components/ui/page';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { refreshAll } from '@/lib/queries';
import { focusFirstError } from '@/lib/focus-error';

export const Route = createFileRoute('/editar-perfil')({ component: EditarPerfilScreen });

function EditarPerfilScreen() {
  const goBack = useGoBack();
  const toast = useToast();
  const { reload } = useAuth();
  const form = useProfileForm();
  const hasErrors = Object.values(form.errors).some(Boolean);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.validate(STEPS.map((step) => step.id))) return focusFirstError();
    if ((await form.save()) !== 'ok') return;
    await reload();
    // O perfil que as outras pessoas veem (foto, WhatsApp…) também.
    await refreshAll();
    toast('Perfil atualizado.');
    goBack();
  }

  return (
    <StackPage title="Editar perfil">
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {STEPS.map((step) => (
          <ProfileSection key={step.id} step={step.id} form={form} />
        ))}
        {hasErrors && (
          <p role="alert" className="text-label text-danger">
            {form.errors.form ?? 'Revise os campos marcados.'}
          </p>
        )}
        <Button type="submit" label={form.saving ? 'Salvando…' : 'Salvar'} disabled={form.saving} />
      </form>
    </StackPage>
  );
}
