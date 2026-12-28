import '@fontsource-variable/inter';
import './index.css';
// Aplica o tema salvo antes da primeira pintura.
import '@/lib/theme';

const root = document.getElementById('root')!;

if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  // Build sem as variáveis do Supabase: avisa na tela em vez de abrir uma página em branco.
  root.innerHTML =
    '<p style="padding:24px;font-family:sans-serif">App sem configuração: defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY (veja .env.example).</p>';
} else {
  import('./app').then(({ renderApp }) => renderApp(root));
}
