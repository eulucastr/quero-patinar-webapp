import { createFileRoute, useRouter } from '@tanstack/react-router';
import { calendar, eyeOffOutline, eyeOutline, location, logoGoogle, people } from 'ionicons/icons';
import { useState, type FormEvent } from 'react';

import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { usePageTitle } from '@/components/ui/page';
import { TextField } from '@/components/ui/text-field';
import { isPublicPath } from '@/lib/access';
import { clearReturnPath, peekReturnPath } from '@/lib/return-path';
import { supabase } from '@/lib/supabase';

export const Route = createFileRoute('/entrar')({ component: EntrarScreen });

const ERRORS: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  user_already_exists: 'Já existe uma conta com esse e-mail.',
  weak_password: 'Senha fraca. Use uma senha maior.',
  email_not_confirmed: 'Confirme seu e-mail antes de entrar.',
  over_request_rate_limit: 'Muitas tentativas. Espere um pouco.',
  over_email_send_rate_limit: 'Muitas tentativas. Espere um pouco.',
};

function EntrarScreen() {
  usePageTitle('Entrar');
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [sending, setSending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.includes('@')) return setMessage({ text: 'Escreva seu e-mail.', isError: true });
    if (password.length < 8) {
      return setMessage({ text: 'A senha precisa de pelo menos 8 caracteres.', isError: true });
    }

    setMessage(null);
    setSending(true);
    const credentials = { email: email.trim(), password };
    const { data, error } = creating
      ? await supabase.auth.signUp(credentials)
      : await supabase.auth.signInWithPassword(credentials);
    setSending(false);

    if (error) {
      setMessage({ text: ERRORS[error.code ?? ''] ?? 'Não foi possível entrar. Tente de novo.', isError: true });
    } else if (!data.session) {
      // Acontece quando a confirmação de e-mail está ligada no Supabase.
      setCreating(false);
      setMessage({ text: 'Enviamos um e-mail para confirmar sua conta.', isError: false });
    }
  }

  async function continueWithGoogle() {
    setMessage(null);
    setSending(true);
    // O navegador vai para o Google e volta para o app já com a sessão.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      // Volta direto para o link que a pessoa tinha aberto (se houver).
      options: { redirectTo: window.location.origin + (peekReturnPath() ?? '/') },
    });
    if (error) {
      setMessage({ text: 'Não foi possível entrar com o Google. Tente de novo.', isError: true });
      setSending(false);
    }
  }

  const router = useRouter();
  function explore() {
    // Só volta para páginas que visitantes veem (de uma página que pede login, voltaria para cá).
    const back = peekReturnPath();
    clearReturnPath();
    router.history.push(back && isPublicPath(back.split(/[?#]/)[0]) ? back : '/');
  }

  const form = (
    <div className="flex w-full max-w-md flex-col gap-4">
      <div className="mb-2 flex flex-col items-center gap-1 text-center lg:items-start lg:text-left">
        <div className="mb-2 flex size-20 items-center justify-center rounded-lg bg-primary text-on-primary lg:hidden">
          <Logo className="h-12" />
        </div>
        <h1 className="text-title lg:hidden">Quero Patinar</h1>
        <h2 className="hidden text-title lg:block">{creating ? 'Crie sua conta' : 'Boas-vindas de volta'}</h2>
        <p className="text-muted">{creating ? 'É grátis e leva um minuto.' : 'Entre para encontrar seu próximo rolê.'}</p>
      </div>

      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label="E-mail"
          type="email"
          inputMode="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
        />
        <TextField
          label="Senha"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete={creating ? 'new-password' : 'current-password'}
          trailing={
            <button
              type="button"
              aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword(!showPassword)}
              className="flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:text-fg">
              <Icon icon={showPassword ? eyeOffOutline : eyeOutline} className="size-5" />
            </button>
          }
        />
        {creating && <p className="-mt-2 text-label text-muted">Use pelo menos 8 caracteres.</p>}
        {message && (
          <p role={message.isError ? 'alert' : 'status'} className={`text-label ${message.isError ? 'text-danger' : 'text-tint'}`}>
            {message.text}
          </p>
        )}
        <Button type="submit" label={sending ? 'Aguarde…' : creating ? 'Criar conta' : 'Entrar'} disabled={sending} />
      </form>

      <div className="flex items-center gap-3 text-label text-muted" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        ou
        <span className="h-px flex-1 bg-border" />
      </div>
      <button
        type="button"
        onClick={continueWithGoogle}
        disabled={sending}
        className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-border bg-surface text-label transition-colors hover:bg-accent active:opacity-70 disabled:opacity-70">
        <Icon icon={logoGoogle} />
        Continuar com Google
      </button>
      {/* App novo: a maioria chega sem conta, então o cadastro fica bem visível. */}
      <Button
        label={creating ? 'Já tenho conta' : 'Quero me cadastrar'}
        variant="accent"
        onClick={() => {
          setCreating(!creating);
          setMessage(null);
        }}
      />
      {/* Dá para ver o app sem conta: volta para a página de onde a pessoa veio (ou o mapa). */}
      <button
        type="button"
        onClick={explore}
        className="self-center py-2 text-label font-medium text-muted underline underline-offset-2 hover:text-fg">
        Explorar sem entrar
      </button>
    </div>
  );

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Computador: o que o app oferece, ao lado do formulário. */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-near-black p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-md bg-white text-near-black">
            <Logo className="h-7" />
          </span>
          <span className="text-subtitle">Quero Patinar</span>
        </div>
        <div className="flex max-w-md flex-col gap-8">
          <p className="text-[40px] leading-[1.1] font-bold tracking-tight">Encontre onde e com quem patinar.</p>
          <ul className="flex flex-col gap-4 text-white/85">
            {FEATURES.map(({ icon, tone, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${tone}`}>
                  <Icon icon={icon} className="size-5" />
                </span>
                <span>
                  <span className="block text-subtitle text-white">{title}</span>
                  {text}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-label text-white/60">Gratuito, feito por e para patinadores do Brasil.</p>
      </aside>
      <main className="flex items-center justify-center p-4 py-10 lg:p-12">{form}</main>
    </div>
  );
}

const FEATURES = [
  { icon: location, tone: 'bg-spot text-on-spot', title: 'Lugares', text: 'Pistas, praças e orlas para patinar, com fotos e modalidades.' },
  { icon: people, tone: 'bg-group text-on-group', title: 'Grupos', text: 'Galeras da sua cidade, com ponto de encontro no mapa.' },
  { icon: calendar, tone: 'bg-event text-on-event', title: 'Rolês', text: 'Em breve: eventos para você dizer "eu vou".' },
];
