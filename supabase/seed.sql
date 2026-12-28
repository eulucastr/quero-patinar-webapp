-- Quero Patinar: dados de exemplo para desenvolvimento local.
-- Roda depois das migrations, a cada `npm run db:reset`. Não rode no projeto do Supabase em produção.
-- Todas as contas usam a senha "senha123".

begin;

insert into auth.users (id, email, encrypted_password) values
  ('00000000-0000-4000-8000-000000000001', 'admin@queropatinar.dev', crypt('senha123', gen_salt('bf'))),
  ('00000000-0000-4000-8000-000000000002', 'ana@queropatinar.dev', crypt('senha123', gen_salt('bf'))),
  ('00000000-0000-4000-8000-000000000003', 'bruno@queropatinar.dev', crypt('senha123', gen_salt('bf'))),
  -- Conta nova, ainda sem perfil: serve para testar o cadastro.
  ('00000000-0000-4000-8000-000000000004', 'novo@queropatinar.dev', crypt('senha123', gen_salt('bf')));

-- Carla é superadmin: pode adicionar pessoas à equipe pelo app.
insert into public.admins (user_id, role) values ('00000000-0000-4000-8000-000000000001', 'superadmin');

-- Ana pede avisos de eventos novos até 25 km do CEP dela (o Rolê noturno do Bruno chega para ela).
insert into public.profiles_private (id, birth_date, gender, show_age, show_gender, cep, home_latitude, home_longitude, notify_nearby_km) values
  ('00000000-0000-4000-8000-000000000001', '1990-03-15', 'mulher', true, true, '04094050', -23.587, -46.658, null),
  ('00000000-0000-4000-8000-000000000002', '1998-07-02', 'mulher', true, false, '22250040', -22.947, -43.182, 25),
  ('00000000-0000-4000-8000-000000000003', '2001-11-20', 'homem', false, false, '30130010', -19.919, -43.938, null);

insert into public.profiles (id, username, name, city, skates, modalities, level, bio) values
  ('00000000-0000-4000-8000-000000000001', 'admin', 'Carla Admin', 'São Paulo', 'quad',
    array['passeio', 'danca'], 'avancado', 'Cuido da moderação do app.'),
  ('00000000-0000-4000-8000-000000000002', 'ana.patina', 'Ana Souza', 'Rio de Janeiro', 'inline',
    array['slalom', 'street'], 'intermediario', 'Slalom no Aterro todo domingo.'),
  ('00000000-0000-4000-8000-000000000003', 'bruno_rolls', 'Bruno Lima', 'Belo Horizonte', 'ambos',
    array['passeio'], 'iniciante', null);

insert into public.groups (id, name, city, description, latitude, longitude, created_by, status) values
  ('10000000-0000-4000-8000-000000000001', 'Patins no Ibirapuera', 'São Paulo',
    'Rolê de sábado de manhã, todos os níveis.', -23.5874, -46.6576,
    '00000000-0000-4000-8000-000000000001', 'approved'),
  ('10000000-0000-4000-8000-000000000002', 'Slalom Aterro', 'Rio de Janeiro',
    'Treino de slalom no Aterro do Flamengo.', -22.9330, -43.1730,
    '00000000-0000-4000-8000-000000000002', 'approved'),
  ('10000000-0000-4000-8000-000000000003', 'Iniciantes BH', 'Belo Horizonte',
    'Para quem está começando.', -19.9245, -43.9352,
    '00000000-0000-4000-8000-000000000003', 'pending');

insert into public.group_members (group_id, user_id) values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003');

insert into public.spots (name, description, latitude, longitude, modalities, created_by, status) values
  ('Marquise do Ibirapuera', 'Piso liso e coberto.', -23.5880, -46.6570,
    array['passeio', 'danca', 'slalom'], '00000000-0000-4000-8000-000000000001', 'approved'),
  ('Aterro do Flamengo', 'Ciclovia longa à beira-mar.', -22.9290, -43.1720,
    array['passeio', 'velocidade'], '00000000-0000-4000-8000-000000000002', 'approved'),
  ('Praça da Liberdade', null, -19.9320, -43.9380,
    array['passeio'], '00000000-0000-4000-8000-000000000003', 'pending');

-- Eventos: datas relativas a hoje (horário de Brasília), para estarem sempre no futuro.
insert into public.events (id, title, description, starts_at, place_name, city, latitude, longitude, modalities, group_id, created_by, status) values
  ('20000000-0000-4000-8000-000000000001', 'Treino de slalom no Aterro', 'Cones para todos os níveis. Traga água!',
    (date_trunc('day', now() at time zone 'America/Sao_Paulo') + interval '3 days 9 hours') at time zone 'America/Sao_Paulo',
    'Aterro do Flamengo, altura do Morro da Viúva', 'Rio de Janeiro', -22.9400, -43.1742, array['slalom'],
    '10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', 'approved'),
  ('20000000-0000-4000-8000-000000000002', 'Aula aberta de patins', 'Para quem está começando: a gente empresta equipamento.',
    (date_trunc('day', now() at time zone 'America/Sao_Paulo') + interval '9 days 8 hours') at time zone 'America/Sao_Paulo',
    'Marquise do Ibirapuera', 'São Paulo', -23.5878, -46.6572, array['passeio', 'danca'],
    '10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'approved'),
  ('20000000-0000-4000-8000-000000000003', 'Rolê noturno na orla', null,
    (date_trunc('day', now() at time zone 'America/Sao_Paulo') + interval '5 days 19 hours 30 minutes') at time zone 'America/Sao_Paulo',
    'Posto 6, Copacabana', 'Rio de Janeiro', -22.9862, -43.1896, array['passeio', 'velocidade'],
    null, '00000000-0000-4000-8000-000000000003', 'pending');

insert into public.event_attendees (event_id, user_id) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003'),
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002');

commit;
