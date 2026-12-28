import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { personAdd, personRemoveOutline, shieldCheckmark, shieldHalfOutline, star } from 'ionicons/icons';
import { useState, type FormEvent } from 'react';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useDialogs } from '@/components/ui/dialogs';
import { StackPage } from '@/components/ui/page';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { Tag } from '@/components/ui/tag';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { teamQuery } from '@/lib/queries';
import { addAdminByEmail, removeAdmin, setAdminRole, TeamError, type TeamMember } from '@/lib/team';

// Equipe da moderação: só superadmin chega aqui (a rota é protegida e o banco confere de novo).
export const Route = createFileRoute('/equipe')({ component: EquipeScreen });

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function displayName(member: TeamMember) {
  return member.name ?? member.email;
}

function AddMember({ onAdded }: { onAdded: () => void }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!EMAIL.test(email.trim())) return setError('Escreva um e-mail válido.');
    setSaving(true);
    setError(undefined);
    try {
      await addAdminByEmail(email.trim());
      toast(`${email.trim()} agora faz parte da equipe, como admin.`);
      setEmail('');
      onAdded();
    } catch (cause) {
      setError(cause instanceof TeamError ? cause.message : 'Não foi possível adicionar. Tente de novo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <h2 className="text-subtitle">Adicionar à equipe</h2>
      <p className="text-label text-muted">
        Entra como admin: aprova, recusa, edita e apaga conteúdo. A pessoa precisa já ter conta no app.
      </p>
      <form noValidate onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1">
          <TextField
            label="E-mail"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError(undefined);
            }}
            error={error}
            placeholder="nome@exemplo.com"
          />
        </div>
        <Button
          type="submit"
          label={saving ? 'Adicionando…' : 'Adicionar'}
          icon={personAdd}
          disabled={saving}
          className="sm:mt-[26px]"
        />
      </form>
    </Card>
  );
}

function EquipeScreen() {
  const userId = useAuth().session!.user.id;
  const { confirm } = useDialogs();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useQuery(teamQuery());
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: teamQuery().queryKey });

  async function run(member: TeamMember, action: () => Promise<void>, done: string) {
    setBusy(member.user_id);
    try {
      await action();
      await refresh();
      toast(done);
    } catch (cause) {
      toast(cause instanceof TeamError ? cause.message : 'Não foi possível concluir. Tente de novo.', {
        tone: 'error',
      });
    } finally {
      setBusy(null);
    }
  }

  async function promote(member: TeamMember) {
    const name = displayName(member);
    const ok = await confirm({
      title: `Promover ${name} a superadmin?`,
      message:
        'Superadmins adicionam e removem pessoas da equipe e podem promover outras a superadmin, inclusive mudar o seu papel. Promova só quem você confia totalmente.',
      confirmLabel: 'Promover a superadmin',
    });
    if (ok) run(member, () => setAdminRole(member.user_id, 'superadmin'), `${name} agora é superadmin.`);
  }

  async function demote(member: TeamMember) {
    const name = displayName(member);
    const ok = await confirm({
      title: `Tornar ${name} admin?`,
      message: 'A pessoa continua moderando, mas deixa de gerenciar a equipe.',
      confirmLabel: 'Tornar admin',
    });
    if (ok) run(member, () => setAdminRole(member.user_id, 'admin'), `${name} agora é admin.`);
  }

  async function remove(member: TeamMember) {
    const name = displayName(member);
    const ok = await confirm({
      title: `Remover ${name} da equipe?`,
      message: 'A pessoa perde o acesso à Moderação. A conta e o que ela criou continuam no app.',
      confirmLabel: 'Remover da equipe',
      destructive: true,
    });
    if (ok) run(member, () => removeAdmin(member.user_id), `${name} saiu da equipe.`);
  }

  return (
    <StackPage title="Equipe da moderação">
      <AddMember onAdded={refresh} />

      <section aria-label="Pessoas na equipe" className="flex flex-col gap-2">
        <h2 className="text-subtitle">Pessoas na equipe{data ? ` (${data.length})` : ''}</h2>
        {isError ? (
          <div className="flex flex-col gap-3">
            <p className="text-danger">Não foi possível carregar a equipe.</p>
            <Button label="Tentar de novo" variant="accent" onClick={() => refetch()} />
          </div>
        ) : !data ? (
          <CardListSkeleton count={3} />
        ) : (
          <ul className="flex flex-col gap-2">
            {data.map((member) => {
              const me = member.user_id === userId;
              const superadmin = member.role === 'superadmin';
              return (
                <li key={member.user_id}>
                  <Card>
                    <div className="flex items-center gap-3">
                      <Avatar name={displayName(member)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate">
                          {displayName(member)}
                          {member.username && <span className="text-muted"> · @{member.username}</span>}
                        </p>
                        <p className="truncate text-label text-muted">{member.email}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Tag
                          icon={superadmin ? shieldCheckmark : shieldHalfOutline}
                          tone={superadmin ? 'event' : 'neutral'}
                          label={superadmin ? 'Superadmin' : 'Admin'}
                        />
                        {me && <Tag icon={star} label="você" />}
                      </div>
                    </div>
                    {/* Ninguém muda o próprio papel: a equipe nunca fica sem superadmin por engano. */}
                    {!me && (
                      <div className="flex flex-wrap gap-2">
                        {superadmin ? (
                          <Button
                            size="sm"
                            variant="accent"
                            label="Tornar admin"
                            disabled={busy === member.user_id}
                            onClick={() => demote(member)}
                          />
                        ) : (
                          <Button
                            size="sm"
                            variant="accent"
                            icon={shieldCheckmark}
                            label="Promover a superadmin"
                            disabled={busy === member.user_id}
                            onClick={() => promote(member)}
                          />
                        )}
                        <Button
                          size="sm"
                          variant="danger"
                          icon={personRemoveOutline}
                          label="Remover da equipe"
                          disabled={busy === member.user_id}
                          onClick={() => remove(member)}
                        />
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </StackPage>
  );
}
