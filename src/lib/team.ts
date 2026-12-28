import { supabase } from '@/lib/supabase';

// Equipe da moderação. Só superadmin usa estas funções (o banco confere e devolve 'apenas_superadmin').

export type AdminRole = 'admin' | 'superadmin';

export type TeamMember = {
  user_id: string;
  email: string;
  name: string | null;
  username: string | null;
  role: AdminRole;
  created_at: string;
};

/** Mensagens para os erros que o banco devolve. */
const ERRORS: Record<string, string> = {
  email_nao_encontrado: 'Nenhuma conta com esse e-mail. A pessoa precisa se cadastrar no app primeiro.',
  ja_e_admin: 'Essa pessoa já faz parte da equipe.',
  nao_pode_mudar_a_si_mesmo: 'Você não pode mudar o próprio papel nem sair da equipe por aqui.',
  apenas_superadmin: 'Só superadmin pode gerenciar a equipe.',
  nao_e_admin: 'Essa pessoa não faz mais parte da equipe.',
};

export class TeamError extends Error {}

function check(error: { message: string } | null) {
  if (error) throw new TeamError(ERRORS[error.message] ?? 'Não foi possível concluir. Tente de novo.');
}

export async function fetchTeam() {
  const { data, error } = await supabase.rpc('list_admins');
  check(error);
  return data as TeamMember[];
}

export async function addAdminByEmail(email: string) {
  const { error } = await supabase.rpc('add_admin_by_email', { p_email: email });
  check(error);
}

export async function setAdminRole(userId: string, role: AdminRole) {
  const { error } = await supabase.rpc('set_admin_role', { p_user_id: userId, p_role: role });
  check(error);
}

export async function removeAdmin(userId: string) {
  const { error } = await supabase.rpc('remove_admin', { p_user_id: userId });
  check(error);
}
