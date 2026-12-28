import { createFileRoute, Outlet } from '@tanstack/react-router';

// Agrupa as abas (Mapa, Comunidade, Eventos, Moderação, Perfil). A navegação fica no __root.
export const Route = createFileRoute('/_tabs')({ component: Outlet });
