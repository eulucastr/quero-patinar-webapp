// Confere que o local-supabase responde ao supabase-js como o Supabase de verdade,
// usando as mesmas consultas do app e as regras de acesso das migrations.
// Precisa do banco e do servidor rodando: npm run db:reset && npm run local-supabase
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';

import { PUBLIC_URL, PUBLISHABLE_KEY } from './config.ts';

const ADMIN = '00000000-0000-4000-8000-000000000001';
const ANA = '00000000-0000-4000-8000-000000000002';
const BRUNO = '00000000-0000-4000-8000-000000000003';
const IBIRAPUERA = '10000000-0000-4000-8000-000000000001';
const INICIANTES_BH = '10000000-0000-4000-8000-000000000003';

function client() {
  return createClient(PUBLIC_URL, PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function signIn(email: string) {
  const supabase = client();
  const { error } = await supabase.auth.signInWithPassword({ email, password: 'senha123' });
  if (error) throw error;
  return supabase;
}

const running = await fetch(PUBLIC_URL).then(
  (response) => response.ok,
  () => false,
);

describe.skipIf(!running)('local-supabase com supabase-js', () => {
  let ana: SupabaseClient;
  let admin: SupabaseClient;

  beforeAll(async () => {
    [ana, admin] = await Promise.all([signIn('ana@queropatinar.dev'), signIn('admin@queropatinar.dev')]);
  });

  it('recusa senha errada com o código do Supabase', async () => {
    const { error } = await client().auth.signInWithPassword({ email: 'ana@queropatinar.dev', password: 'errada' });
    expect(error?.code).toBe('invalid_credentials');
  });

  it('recusa cadastro com e-mail já usado', async () => {
    const { error } = await client().auth.signUp({ email: 'ana@queropatinar.dev', password: 'outrasenha' });
    expect(error?.code).toBe('user_already_exists');
  });

  it('quem não entrou lê só o público (ex.: perfis), e nada privado', async () => {
    // Modo visitante (20270106000000_visitantes.sql): perfis, lugares, grupos e eventos são abertos para ver.
    const profiles = await client().from('profiles').select('id');
    expect(profiles.error).toBeNull();
    expect(profiles.data?.length).toBeGreaterThan(0);
    const { error } = await client().from('profiles_private').select('id');
    expect(error?.code).toBe('42501');
  });

  it('lê o perfil (maybeSingle) e os dados privados só da própria pessoa', async () => {
    const own = await ana.from('profiles_private').select('birth_date').eq('id', ANA).maybeSingle();
    expect(own.data).toEqual({ birth_date: '1998-07-02' });
    const other = await ana.from('profiles_private').select('birth_date').eq('id', BRUNO).maybeSingle();
    expect(other).toMatchObject({ data: null, error: null });
  });

  it('conta participantes com group_members(count) e filtra com in / order', async () => {
    const { data, error } = await ana
      .from('groups')
      .select('id, name, group_members(count)')
      .in('id', [IBIRAPUERA, INICIANTES_BH])
      .order('name');
    expect(error).toBeNull();
    expect(data).toEqual([
      { id: INICIANTES_BH, name: 'Iniciantes BH', group_members: [{ count: 1 }] },
      { id: IBIRAPUERA, name: 'Patins no Ibirapuera', group_members: [{ count: 2 }] },
    ]);
  });

  it('filtra com not.is.null, or e limit (mapa)', async () => {
    const { data, error } = await ana
      .from('spots')
      .select('name')
      .or(`status.neq.rejected,created_by.eq.${ANA}`)
      .order('name')
      .limit(2);
    expect(error).toBeNull();
    expect(data?.map((spot) => spot.name)).toEqual(['Aterro do Flamengo', 'Marquise do Ibirapuera']);
    // O banco de desenvolvimento pode ter grupos além dos de exemplo: confere contra o que ele tem de fato.
    const all = await ana.from('groups').select('id, latitude');
    const located = await ana.from('groups').select('id').not('latitude', 'is', null);
    expect(located.error).toBeNull();
    const ids = (rows: { id: string }[] | null) => (rows ?? []).map((row) => row.id).sort();
    expect(ids(located.data)).toEqual(ids((all.data ?? []).filter((group) => group.latitude !== null)));
    expect(ids(located.data)).toEqual(expect.arrayContaining([IBIRAPUERA, INICIANTES_BH]));
  });

  it('faz embed muitos-para-um com apelido e dica de chave', async () => {
    const { data, error } = await admin
      .from('groups')
      .select('name, author:profiles!groups_created_by_fkey(username)')
      .eq('id', IBIRAPUERA)
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ name: 'Patins no Ibirapuera', author: { username: 'admin' } });

    const members = await ana.from('group_members').select('profiles(id, username, name)').eq('group_id', IBIRAPUERA).order('joined_at');
    expect(members.data?.map((row) => (row.profiles as unknown as { username: string }).username)).toEqual(['admin', 'ana.patina']);
  });

  it('conta com head: true', async () => {
    const { count, error } = await ana.from('spots').select('*', { count: 'exact', head: true }).eq('created_by', BRUNO).neq('status', 'rejected');
    expect(error).toBeNull();
    expect(count).toBe(1);
  });

  it('single() sem linha dá PGRST116', async () => {
    const { error } = await ana.from('groups').select('id').eq('id', '99999999-0000-4000-8000-000000000000').single();
    expect(error?.code).toBe('PGRST116');
  });

  it('chama rpc escalar, de tabela e void', async () => {
    expect((await ana.rpc('is_admin')).data).toBe(false);
    expect((await admin.rpc('is_admin')).data).toBe(true);
    // Tabela de uma coluna só: objetos, como no PostgREST ([{ whatsapp: … }], não [valor]).
    const shared = await ana.rpc('get_profile_details', { p_user_id: ADMIN });
    expect(shared.data).toEqual([{ whatsapp: null }]);
    const denied = await ana.rpc('set_review_status', { p_kind: 'group', p_id: INICIANTES_BH, p_status: 'approved' });
    expect(denied.error?.message).toBe('apenas_admin');
  });

  it('cadastra, completa o perfil pela rpc e respeita a idade mínima', async () => {
    const email = `teste-${Date.now()}@queropatinar.dev`;
    const supabase = client();
    const signUp = await supabase.auth.signUp({ email, password: 'senha12345' });
    expect(signUp.data.session).not.toBeNull();
    const username = `t${Date.now()}`.slice(0, 20);
    const params = {
      p_username: username, p_name: 'Teste', p_city: 'Recife', p_skates: 'quad', p_modalities: ['passeio', 'street'],
      p_level: 'iniciante', p_bio: null, p_gender: null, p_show_age: false, p_show_gender: false, p_cep: '50030230',
    };
    const minor = await supabase.rpc('save_profile', { ...params, p_birth_date: '2015-01-01' });
    expect(minor.error?.message).toBe('menor_de_idade');
    const saved = await supabase.rpc('save_profile', { ...params, p_birth_date: '2000-01-01' });
    expect(saved.error).toBeNull();
    const profile = await supabase.from('profiles').select('username, modalities').eq('username', username).maybeSingle();
    expect(profile.data).toEqual({ username, modalities: ['passeio', 'street'] });
    const taken = await supabase.rpc('save_profile', { ...params, p_username: 'ana.patina', p_birth_date: '2000-01-01' });
    expect(taken.error?.code).toBe('23505');
  });

  it('cria, edita e apaga um grupo com as regras das migrations', async () => {
    const name = `Grupo ${Date.now()}`;
    const created = await ana
      .from('groups')
      .insert({ name, city: 'Niterói', description: null, logo_path: null, latitude: -22.9, longitude: -43.1 })
      .select('id')
      .single();
    expect(created.error).toBeNull();
    const id = created.data!.id as string;

    const duplicate = await ana.from('groups').insert({ name, city: 'Niterói', latitude: -22.9, longitude: -43.1 });
    expect(duplicate.error?.code).toBe('23505');

    // created_by não pode ser escolhido pelo app.
    const forged = await ana.from('groups').insert({ name: 'Falso', city: 'Rio', latitude: 1, longitude: 1, created_by: BRUNO });
    expect(forged.error?.code).toBe('42501');

    const bruno = await signIn('bruno@queropatinar.dev');
    await bruno.from('groups').update({ name: 'Invadido' }).eq('id', id);
    const stillMine = await ana.from('groups').select('name').eq('id', id).single();
    expect(stillMine.data?.name).toBe(name);

    expect((await bruno.from('group_members').insert({ group_id: id })).error).toBeNull();
    expect((await bruno.from('group_members').delete().eq('group_id', id).eq('user_id', BRUNO)).error).toBeNull();

    expect((await ana.from('groups').delete().eq('id', id)).error).toBeNull();
    const gone = await ana.from('groups').select('id').eq('id', id).maybeSingle();
    expect(gone.data).toBeNull();
  });

  it('admin cria lugar já aprovado; outra pessoa cria pendente', async () => {
    const spot = { name: `Lugar ${Date.now()}`, description: null, latitude: -22.9, longitude: -43.2, modalities: ['street'], photo_path: null };
    expect((await admin.from('spots').insert(spot)).error).toBeNull();
    expect((await ana.from('spots').insert({ ...spot, name: `${spot.name} b` })).error).toBeNull();
    const rows = await admin.from('spots').select('name, status').in('name', [spot.name, `${spot.name} b`]).order('name');
    expect(rows.data?.map((row) => row.status)).toEqual(['approved', 'pending']);
    // Não deixa lugares de teste no banco de desenvolvimento (a moderação pode apagar).
    expect((await admin.from('spots').delete().in('name', [spot.name, `${spot.name} b`])).error).toBeNull();
  });

  it('envia, lê e apaga arquivos só na própria pasta', async () => {
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    const blob = new Blob([png], { type: 'image/png' });
    const path = `${ANA}/${Date.now()}.png`;
    const upload = await ana.storage.from('group-logos').upload(path, blob, { contentType: 'image/png' });
    expect(upload.error).toBeNull();

    const url = ana.storage.from('group-logos').getPublicUrl(path).data.publicUrl;
    const response = await fetch(url);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);

    const foreign = await ana.storage.from('group-logos').upload(`${BRUNO}/x.png`, blob, { contentType: 'image/png' });
    expect(foreign.error).not.toBeNull();
    const wrongType = await ana.storage.from('group-logos').upload(`${ANA}/x.gif`, new Blob(['x'], { type: 'image/gif' }));
    expect(wrongType.error).not.toBeNull();

    const removed = await ana.storage.from('group-logos').remove([path]);
    expect(removed.data).toHaveLength(1);
    expect((await fetch(url)).ok).toBe(false);
  });

  it('renova o token e sai', async () => {
    const supabase = await signIn('bruno@queropatinar.dev');
    const refreshed = await supabase.auth.refreshSession();
    expect(refreshed.error).toBeNull();
    expect((await supabase.auth.getUser()).data.user?.email).toBe('bruno@queropatinar.dev');
    await supabase.auth.signOut();
    const reused = await client().auth.refreshSession({ refresh_token: refreshed.data.session!.refresh_token });
    expect(reused.error).not.toBeNull();
  });
});
