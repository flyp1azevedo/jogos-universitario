-- =====================================================================
-- Sistema de Gestão de Jogos Universitários — esquema completo
-- Supabase / PostgreSQL. Rodar uma vez no SQL Editor (ou `supabase db push`).
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- tipos ----------
create type papel_usuario as enum ('admin_geral','admin_aux','admin_modalidade','representante','consulta','atleta');
create type status_conta as enum ('pendente','ativo','bloqueado','desativado');
create type status_inscricao as enum ('rascunho','enviada','em_analise','aprovada','rejeitada','necessita_correcao');
create type status_documento as enum ('pendente_envio','enviado','em_analise','aprovado','rejeitado','necessita_correcao');
create type tipo_documento_alvo as enum ('atleta','equipe','instituicao');
-- Naipe da modalidade: masculino, feminino, misto ou texto livre (ex.: "Paralímpico", "Sub-20 misto").
-- Guardado sempre em minúsculas e sem espaços sobrando, para as comparações entre atleta, equipe e disputa funcionarem.
create domain naipe as text check (char_length(value) between 1 and 40 and value = lower(btrim(regexp_replace(value, '\s+', ' ', 'g'))));
create type tipo_modalidade as enum ('coletiva','individual');
create type formato_disputa as enum (
  'eliminatoria_simples','eliminatoria_dupla','fase_grupos','todos_contra_todos',
  'grupos_semi_final','grupos_quartas_semi_final','pontuacao_acumulada',
  'marcas_tempos','suico','personalizado');
create type status_partida as enum ('agendada','em_andamento','finalizada','validada','adiada','cancelada','wo');
create type chave_lado as enum ('principal','perdedores','final');

-- ---------- eventos (edições) ----------
create table eventos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  edicao text,
  descricao text,
  data_inicio date,
  data_fim date,
  cidades text,
  organizacao text,
  logo_url text,
  banner_url text,
  cor_primaria text not null default '#0047AB',
  cor_secundaria text not null default '#FFFFFF',
  cor_destaque text not null default '#1E6BFF',
  cor_texto text not null default '#0F172A',
  cor_titulo text not null default '#0F172A',
  fonte_titulo text not null default 'Barlow Condensed',
  fonte_texto text not null default 'Inter',
  textos jsonb not null default '{}'::jsonb,           -- textos livres do site (título, chamada, rodapé...)
  publico jsonb not null default '{"programacao":true,"resultados":true,"chaveamentos":true,"classificacao":true,"instituicoes":true,"equipes":true,"atletas":true,"galeria_equipes":true,"documentos":true}'::jsonb,
  inscricoes_inicio timestamptz,
  inscricoes_fim timestamptz,
  documentos_prazo timestamptz,
  correcoes_prazo timestamptz,
  substituicoes_prazo timestamptz,
  tamanho_max_arquivo_mb int not null default 5,
  pontos_colocacao jsonb not null default '{"1":13,"2":10,"3":8,"4":7,"5":5,"6":4,"7":3,"8":2}'::jsonb,
  pontos_medalha jsonb not null default '{"ouro":0,"prata":0,"bronze":0}'::jsonb,
  ativo boolean not null default false,
  finalizado boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index eventos_um_ativo on eventos ((ativo)) where ativo;

-- ---------- instituições ----------
create table instituicoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  sigla text not null,
  logo_url text,
  cidade text, estado text, endereco text,
  responsavel text, email text, telefone text,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- perfis (usuários do sistema) ----------
create table perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  documento text,                         -- CPF ou identificador institucional
  email text not null,
  telefone text,
  usuario text unique,
  cargo text,
  papel papel_usuario not null default 'consulta',
  status status_conta not null default 'pendente',
  instituicao_id uuid references instituicoes(id) on delete set null,
  modalidades_autorizadas uuid[] not null default '{}',
  instituicoes_autorizadas uuid[] not null default '{}',
  permissoes jsonb not null default '{}'::jsonb,   -- ajustes finos: {"criar_confrontos":true,...}
  atleta_id uuid,                                   -- conta de atleta (login por CPF)
  troca_senha boolean not null default false,       -- true = precisa trocar a senha antes de qualquer acesso
  ultimo_acesso timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- modalidades / categorias / locais ----------
create table modalidades (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  descricao text,
  icone text,
  foto_url text,
  tipo tipo_modalidade not null default 'coletiva',
  naipes naipe[] not null default '{masculino,feminino}',
  formato_padrao formato_disputa not null default 'fase_grupos',
  atletas_min int, atletas_max int,
  equipes_max int,
  regulamento text,
  regulamento_url text,
  regras jsonb not null default '{}'::jsonb,       -- {"sets":true,"periodos":4,"unidade":"s","maior_melhor":false,"pontos":{"v":3,"e":1,"d":0}}
  ativo boolean not null default true,
  ordem int not null default 0
);

create table categorias (
  id uuid primary key default gen_random_uuid(),
  modalidade_id uuid not null references modalidades(id) on delete cascade,
  nome text not null,                      -- "Livre", "Sub-23"...
  naipe naipe not null,
  ativo boolean not null default true,
  unique (modalidade_id, nome, naipe)
);

create table locais (
  id uuid primary key default gen_random_uuid(),
  nome text not null, endereco text, cidade text, quadras text[] not null default '{}'
);

-- ---------- equipes e atletas ----------
create table equipes (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references eventos(id) on delete cascade,
  instituicao_id uuid not null references instituicoes(id) on delete restrict,
  modalidade_id uuid not null references modalidades(id) on delete restrict,
  categoria_id uuid references categorias(id) on delete set null,
  naipe naipe not null,
  nome text not null,
  tecnico text, capitao text,
  foto_url text,
  status status_inscricao not null default 'rascunho',
  observacao_admin text,
  created_at timestamptz not null default now()
);

create table atletas (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references eventos(id) on delete cascade,
  instituicao_id uuid not null references instituicoes(id) on delete restrict,
  nome text not null,
  nome_esportivo text,
  data_nascimento date,
  documento text,
  matricula text,
  naipe naipe,
  numero_inscricao text,
  foto_url text,
  status status_inscricao not null default 'rascunho',
  observacao_admin text,
  created_at timestamptz not null default now()
);

-- vínculo atleta ↔ equipe/modalidade/categoria (um atleta pode estar em várias)
create table inscricoes (
  id uuid primary key default gen_random_uuid(),
  atleta_id uuid not null references atletas(id) on delete cascade,
  equipe_id uuid references equipes(id) on delete cascade,
  modalidade_id uuid not null references modalidades(id) on delete restrict,
  categoria_id uuid references categorias(id) on delete set null,
  status status_inscricao not null default 'enviada',
  created_at timestamptz not null default now(),
  unique (atleta_id, modalidade_id, categoria_id)
);

-- ---------- documentos de inscrição ----------
create table tipos_documento (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  alvo tipo_documento_alvo not null,
  obrigatorio boolean not null default true,
  descricao text,
  ativo boolean not null default true
);

create table documentos (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references eventos(id) on delete cascade,
  instituicao_id uuid not null references instituicoes(id) on delete cascade,
  tipo_id uuid references tipos_documento(id) on delete set null,
  alvo tipo_documento_alvo not null,
  atleta_id uuid references atletas(id) on delete cascade,
  equipe_id uuid references equipes(id) on delete cascade,
  titulo text not null,
  arquivo_path text,                        -- caminho no bucket privado "documentos"
  mime text, tamanho_bytes bigint,
  status status_documento not null default 'pendente_envio',
  justificativa text,
  enviado_por uuid references perfis(id),
  enviado_em timestamptz,
  analisado_por uuid references perfis(id),
  analisado_em timestamptz,
  created_at timestamptz not null default now()
);

create table notificacoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references perfis(id) on delete cascade,
  instituicao_id uuid references instituicoes(id) on delete cascade,
  titulo text not null, mensagem text,
  lida boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- competição ----------
create table competicoes (                 -- uma chave/tabela por modalidade+naipe+categoria
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references eventos(id) on delete cascade,
  modalidade_id uuid not null references modalidades(id) on delete restrict,
  categoria_id uuid references categorias(id) on delete set null,
  naipe naipe not null,
  nome text not null,
  formato formato_disputa not null,
  config jsonb not null default '{}'::jsonb,  -- {"grupos":2,"classificados":2,"desempate":["pontos","vitorias","saldo","pro","confronto"]}
  publicado boolean not null default false,
  created_at timestamptz not null default now()
);

create table grupos (
  id uuid primary key default gen_random_uuid(),
  competicao_id uuid not null references competicoes(id) on delete cascade,
  nome text not null, ordem int not null default 0
);

create table grupo_equipes (
  grupo_id uuid not null references grupos(id) on delete cascade,
  equipe_id uuid not null references equipes(id) on delete cascade,
  cabeca_chave boolean not null default false,
  primary key (grupo_id, equipe_id)
);

create table fases (
  id uuid primary key default gen_random_uuid(),
  competicao_id uuid not null references competicoes(id) on delete cascade,
  nome text not null,                       -- "Fase de grupos", "Quartas", "Semifinal", "Final"...
  ordem int not null default 0,
  tipo text not null default 'mata_mata'     -- 'grupos' | 'mata_mata' | 'rodadas'
);

create table partidas (
  id uuid primary key default gen_random_uuid(),
  competicao_id uuid not null references competicoes(id) on delete cascade,
  fase_id uuid references fases(id) on delete set null,
  grupo_id uuid references grupos(id) on delete set null,
  rodada int, ordem int not null default 0,
  lado chave_lado not null default 'principal',
  equipe_a_id uuid references equipes(id) on delete set null,
  equipe_b_id uuid references equipes(id) on delete set null,
  atleta_a_id uuid references atletas(id) on delete set null,   -- xadrez / individuais em confronto
  atleta_b_id uuid references atletas(id) on delete set null,
  rotulo_a text, rotulo_b text,             -- "Vencedor J3", "1º Grupo A"
  placar_a numeric, placar_b numeric,
  parciais jsonb not null default '[]'::jsonb,    -- [{"a":25,"b":18}, ...] sets/períodos
  vencedor text check (vencedor in ('a','b','empate')),
  proxima_partida_id uuid references partidas(id) on delete set null,
  proxima_vaga text check (proxima_vaga in ('a','b')),
  perdedor_proxima_id uuid references partidas(id) on delete set null,
  perdedor_vaga text check (perdedor_vaga in ('a','b')),
  data date, hora time,
  local_id uuid references locais(id) on delete set null,
  quadra text,
  status status_partida not null default 'agendada',
  observacao text,
  publicado boolean not null default true,
  created_at timestamptz not null default now()
);

create table provas (                       -- atletismo, natação: prova/série/final
  id uuid primary key default gen_random_uuid(),
  competicao_id uuid not null references competicoes(id) on delete cascade,
  nome text not null,                       -- "100m rasos"
  etapa text not null default 'Final',      -- "Eliminatória", "Série 1", "Final"
  bateria int,
  data date, hora time,
  local_id uuid references locais(id) on delete set null,
  unidade text not null default 's',
  maior_melhor boolean not null default false,
  status status_partida not null default 'agendada',
  publicado boolean not null default true
);

create table resultados_prova (
  id uuid primary key default gen_random_uuid(),
  prova_id uuid not null references provas(id) on delete cascade,
  atleta_id uuid references atletas(id) on delete cascade,
  equipe_id uuid references equipes(id) on delete cascade,
  raia int,
  marca text,                               -- "11.21", "1:02.34", "6.42"
  marca_valor numeric,                      -- valor numérico para ordenar
  colocacao int,
  observacao text,                          -- DNF, DQ, DNS
  unique (prova_id, atleta_id)
);

-- classificação final manual/ajustada por competição (usada na classificação geral)
create table classificacoes (
  id uuid primary key default gen_random_uuid(),
  competicao_id uuid not null references competicoes(id) on delete cascade,
  equipe_id uuid references equipes(id) on delete cascade,
  instituicao_id uuid not null references instituicoes(id) on delete cascade,
  colocacao int not null,
  pontos_override numeric,
  unique (competicao_id, instituicao_id, colocacao)
);

-- ---------- documentos oficiais e fotos ----------
create table documentos_oficiais (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid references eventos(id) on delete cascade,
  categoria text not null,                  -- Regulamento geral, Comunicado, Edital...
  titulo text not null,
  descricao text,
  arquivo_url text,
  publicado boolean not null default true,
  data_publicacao date default current_date,
  ordem int not null default 0
);

-- ---------- histórico / auditoria ----------
create table historico (
  id bigint generated always as identity primary key,
  tabela text not null,
  operacao text not null,
  registro_id text,
  usuario_id uuid,
  usuario_nome text,
  antes jsonb, depois jsonb,
  em timestamptz not null default now()
);

-- =====================================================================
-- Funções auxiliares de permissão (SECURITY DEFINER: leem perfis sem RLS)
-- =====================================================================
create or replace function meu_perfil() returns perfis
language sql stable security definer set search_path = public as
$$ select * from perfis where id = auth.uid() and status = 'ativo' and not troca_senha $$;

create or replace function e_admin_geral() returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from perfis where id = auth.uid() and status='ativo' and not troca_senha and papel='admin_geral') $$;

create or replace function e_admin() returns boolean   -- geral ou auxiliar
language sql stable security definer set search_path = public as
$$ select exists(select 1 from perfis where id = auth.uid() and status='ativo' and not troca_senha and papel in ('admin_geral','admin_aux')) $$;

create or replace function pode_modalidade(m uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select e_admin() or exists(select 1 from perfis where id = auth.uid() and status='ativo'
     and not troca_senha and papel='admin_modalidade' and m = any(modalidades_autorizadas)) $$;

create or replace function minha_instituicao() returns uuid
language sql stable security definer set search_path = public as
$$ select instituicao_id from perfis where id = auth.uid() and status='ativo' and not troca_senha and papel='representante' $$;

-- responsável de equipe pode ser limitado a modalidades (lista vazia = todas da instituição)
create or replace function rep_pode_modalidade(m uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from perfis where id = auth.uid() and status='ativo' and not troca_senha and papel='representante'
     and (cardinality(modalidades_autorizadas) = 0 or m = any(modalidades_autorizadas))) $$;

create or replace function meu_atleta() returns uuid
language sql stable security definer set search_path = public as
$$ select atleta_id from perfis where id = auth.uid() and status='ativo' and not troca_senha and papel='atleta' $$;

create or replace function tem_permissao(chave text) returns boolean
language sql stable security definer set search_path = public as
$$ select e_admin_geral() or coalesce((select (permissoes->>chave)::boolean from perfis where id=auth.uid() and status='ativo' and not troca_senha), false) $$;

create or replace function inscricoes_abertas(ev uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from eventos where id = ev
     and (inscricoes_inicio is null or now() >= inscricoes_inicio)
     and (inscricoes_fim is null or now() <= inscricoes_fim)) $$;

create or replace function documentos_abertos(ev uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from eventos where id = ev
     and (coalesce(correcoes_prazo, documentos_prazo, inscricoes_fim) is null
          or now() <= coalesce(correcoes_prazo, documentos_prazo, inscricoes_fim))) $$;

create or replace function atleta_instituicao(a uuid) returns uuid
language sql stable security definer set search_path = public as
$$ select instituicao_id from atletas where id = a $$;

create or replace function atleta_evento(a uuid) returns uuid
language sql stable security definer set search_path = public as
$$ select evento_id from atletas where id = a $$;

create or replace function atleta_em_minhas_modalidades(a uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from inscricoes i where i.atleta_id = a and pode_modalidade(i.modalidade_id)) $$;

create or replace function competicao_modalidade(c uuid) returns uuid
language sql stable security definer set search_path = public as
$$ select modalidade_id from competicoes where id = c $$;

-- =====================================================================
-- Proteção contra autopromoção
-- =====================================================================
create or replace function trg_perfis_protege() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or current_setting('app.troca_ok', true) = '1' then return new; end if;  -- service role / gatilho de senha
  if e_admin_geral() then
    if new.id = auth.uid() and (new.papel <> old.papel or new.status <> old.status) then
      raise exception 'Você não pode alterar o próprio papel ou status.';
    end if;
    return new;
  end if;
  if new.papel <> old.papel or new.status <> old.status or new.permissoes <> old.permissoes
     or new.modalidades_autorizadas <> old.modalidades_autorizadas
     or new.instituicoes_autorizadas <> old.instituicoes_autorizadas
     or new.instituicao_id is distinct from old.instituicao_id
     or new.atleta_id is distinct from old.atleta_id or new.troca_senha <> old.troca_senha
     or new.email <> old.email then
    raise exception 'Somente o administrador geral altera papéis e permissões.';
  end if;
  return new;
end $$;
create trigger perfis_protege before update on perfis for each row execute function trg_perfis_protege();
alter table perfis add constraint perfis_atleta_fk foreign key (atleta_id) references atletas(id) on delete cascade;

-- quando a senha muda no Supabase Auth, libera a conta (fim do "primeiro acesso")
create or replace function trg_senha_trocada() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    perform set_config('app.troca_ok', '1', true);
    update public.perfis set troca_senha = false where id = new.id and troca_senha;
    perform set_config('app.troca_ok', '', true);
  end if;
  return new;
end $$;
create trigger auth_senha_trocada after update of encrypted_password on auth.users for each row execute function trg_senha_trocada();

-- =====================================================================
-- Auditoria genérica
-- =====================================================================
create or replace function trg_auditoria() returns trigger
language plpgsql security definer set search_path = public as $$
declare nome text;
begin
  select p.nome into nome from perfis p where p.id = auth.uid();
  insert into historico(tabela, operacao, registro_id, usuario_id, usuario_nome, antes, depois)
  values (tg_table_name, tg_op,
          coalesce((case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id', ''),
          auth.uid(), nome,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['eventos','instituicoes','perfis','modalidades','categorias','locais','equipes','atletas',
    'inscricoes','tipos_documento','documentos','competicoes','grupos','grupo_equipes','fases','partidas','provas',
    'resultados_prova','classificacoes','documentos_oficiais']
  loop execute format('create trigger %I_auditoria after insert or update or delete on %I for each row execute function trg_auditoria()', t, t);
  end loop; end $$;

-- =====================================================================
-- Avanço automático na chave ao validar/finalizar resultado
-- =====================================================================
create or replace function trg_partida_avanca() returns trigger
language plpgsql security definer set search_path = public as $$
declare ven uuid; per uuid; vena uuid; pera uuid;
begin
  if new.status not in ('finalizada','validada','wo') then return new; end if;
  -- define vencedor pelo placar quando não informado
  if new.vencedor is null and new.placar_a is not null and new.placar_b is not null then
    new.vencedor := case when new.placar_a > new.placar_b then 'a' when new.placar_b > new.placar_a then 'b' else 'empate' end;
  end if;
  if new.vencedor not in ('a','b') then return new; end if;
  ven  := case new.vencedor when 'a' then new.equipe_a_id else new.equipe_b_id end;
  per  := case new.vencedor when 'a' then new.equipe_b_id else new.equipe_a_id end;
  vena := case new.vencedor when 'a' then new.atleta_a_id else new.atleta_b_id end;
  pera := case new.vencedor when 'a' then new.atleta_b_id else new.atleta_a_id end;
  if new.proxima_partida_id is not null then
    if new.proxima_vaga = 'a' then update partidas set equipe_a_id = ven, atleta_a_id = vena where id = new.proxima_partida_id;
    else update partidas set equipe_b_id = ven, atleta_b_id = vena where id = new.proxima_partida_id; end if;
  end if;
  if new.perdedor_proxima_id is not null then
    if new.perdedor_vaga = 'a' then update partidas set equipe_a_id = per, atleta_a_id = pera where id = new.perdedor_proxima_id;
    else update partidas set equipe_b_id = per, atleta_b_id = pera where id = new.perdedor_proxima_id; end if;
  end if;
  return new;
end $$;
create trigger partidas_avanca before update of status, placar_a, placar_b, vencedor on partidas
  for each row execute function trg_partida_avanca();

-- =====================================================================
-- Notificação ao representante quando um documento é analisado
-- =====================================================================
create or replace function trg_documento_notifica() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('aprovado','rejeitado','necessita_correcao') then
    insert into notificacoes(instituicao_id, titulo, mensagem)
    values (new.instituicao_id,
            'Documento ' || case new.status when 'aprovado' then 'aprovado' when 'rejeitado' then 'rejeitado' else 'precisa de correção' end,
            new.titulo || coalesce(' — ' || new.justificativa, ''));
  end if;
  return new;
end $$;
create trigger documentos_notifica after update on documentos for each row execute function trg_documento_notifica();

-- =====================================================================
-- RLS
-- =====================================================================
alter table eventos enable row level security;
alter table instituicoes enable row level security;
alter table perfis enable row level security;
alter table modalidades enable row level security;
alter table categorias enable row level security;
alter table locais enable row level security;
alter table equipes enable row level security;
alter table atletas enable row level security;
alter table inscricoes enable row level security;
alter table tipos_documento enable row level security;
alter table documentos enable row level security;
alter table notificacoes enable row level security;
alter table competicoes enable row level security;
alter table grupos enable row level security;
alter table grupo_equipes enable row level security;
alter table fases enable row level security;
alter table partidas enable row level security;
alter table provas enable row level security;
alter table resultados_prova enable row level security;
alter table classificacoes enable row level security;
alter table documentos_oficiais enable row level security;
alter table historico enable row level security;

-- leitura pública (site): dados não sensíveis
create policy pub_eventos on eventos for select using (true);
create policy pub_inst on instituicoes for select using (ativo or e_admin());
create policy pub_mod on modalidades for select using (ativo or e_admin());
create policy pub_cat on categorias for select using (true);
create policy pub_loc on locais for select using (true);
create policy pub_tipos on tipos_documento for select using (true);
create policy pub_comp on competicoes for select using (publicado or pode_modalidade(modalidade_id));
create policy pub_grupos on grupos for select using (true);
create policy pub_ge on grupo_equipes for select using (true);
create policy pub_fases on fases for select using (true);
create policy pub_partidas on partidas for select using (publicado or pode_modalidade(competicao_modalidade(competicao_id)));
create policy pub_provas on provas for select using (publicado or pode_modalidade(competicao_modalidade(competicao_id)));
create policy pub_resprova on resultados_prova for select using (true);
create policy pub_class on classificacoes for select using (true);
create policy pub_docof on documentos_oficiais for select using (publicado or e_admin());
create policy atl_self on atletas for select using (id = meu_atleta());
create policy atl_docs on documentos for select using (atleta_id is not null and atleta_id = meu_atleta());
-- equipes e atletas: o público vê só aprovados; donos e admins veem tudo.
create policy pub_equipes on equipes for select using (status = 'aprovada' or e_admin() or pode_modalidade(modalidade_id) or instituicao_id = minha_instituicao());
-- documento/CPF do atleta nunca saem pela view pública (ver atletas_publicos)
create policy sel_atletas on atletas for select using (e_admin() or instituicao_id = minha_instituicao() or atleta_em_minhas_modalidades(id));
create policy sel_insc on inscricoes for select using (true);

-- escrita: administradores
create policy adm_eventos on eventos for all using (e_admin_geral()) with check (e_admin_geral());
create policy adm_inst on instituicoes for all using (e_admin()) with check (e_admin());
create policy rep_inst on instituicoes for update using (id = minha_instituicao()) with check (id = minha_instituicao());
create policy adm_mod on modalidades for all using (e_admin()) with check (e_admin());
create policy modadm_mod on modalidades for update using (pode_modalidade(id)) with check (pode_modalidade(id));
create policy adm_cat on categorias for all using (pode_modalidade(modalidade_id)) with check (pode_modalidade(modalidade_id));
create policy adm_loc on locais for all using (e_admin()) with check (e_admin());
create policy adm_tipos on tipos_documento for all using (e_admin()) with check (e_admin());

create policy adm_equipes on equipes for all using (e_admin()) with check (e_admin());
create policy rep_equipes_ins on equipes for insert with check (instituicao_id = minha_instituicao() and rep_pode_modalidade(modalidade_id) and inscricoes_abertas(evento_id) and status in ('rascunho','enviada'));
create policy rep_equipes_upd on equipes for update using (instituicao_id = minha_instituicao() and rep_pode_modalidade(modalidade_id) and (inscricoes_abertas(evento_id) or status = 'necessita_correcao'))
  with check (instituicao_id = minha_instituicao() and rep_pode_modalidade(modalidade_id) and status in ('rascunho','enviada'));
create policy rep_equipes_del on equipes for delete using (instituicao_id = minha_instituicao() and rep_pode_modalidade(modalidade_id) and inscricoes_abertas(evento_id) and status in ('rascunho','enviada'));

create policy adm_atletas on atletas for all using (e_admin()) with check (e_admin());
create policy rep_atletas_ins on atletas for insert with check (instituicao_id = minha_instituicao() and inscricoes_abertas(evento_id) and status in ('rascunho','enviada'));
create policy rep_atletas_upd on atletas for update using (instituicao_id = minha_instituicao() and (inscricoes_abertas(evento_id) or status = 'necessita_correcao'))
  with check (instituicao_id = minha_instituicao() and status in ('rascunho','enviada'));
create policy rep_atletas_del on atletas for delete using (instituicao_id = minha_instituicao() and inscricoes_abertas(evento_id) and status in ('rascunho','enviada'));

create policy adm_insc on inscricoes for all using (e_admin() or pode_modalidade(modalidade_id)) with check (e_admin() or pode_modalidade(modalidade_id));
create policy rep_insc on inscricoes for all
  using (atleta_instituicao(atleta_id) = minha_instituicao() and inscricoes_abertas(atleta_evento(atleta_id)))
  with check (atleta_instituicao(atleta_id) = minha_instituicao() and rep_pode_modalidade(modalidade_id) and inscricoes_abertas(atleta_evento(atleta_id)));

-- documentos: representante só vê/edita os da própria instituição
create policy adm_docs on documentos for all using (e_admin()) with check (e_admin());
create policy rep_docs_sel on documentos for select using (instituicao_id = minha_instituicao());
create policy rep_docs_ins on documentos for insert with check (instituicao_id = minha_instituicao() and documentos_abertos(evento_id) and status in ('pendente_envio','enviado'));
create policy rep_docs_upd on documentos for update using (instituicao_id = minha_instituicao() and status in ('pendente_envio','enviado','rejeitado','necessita_correcao') and documentos_abertos(evento_id))
  with check (instituicao_id = minha_instituicao() and status in ('pendente_envio','enviado'));

create policy notif_sel on notificacoes for select using (usuario_id = auth.uid() or instituicao_id = minha_instituicao() or e_admin());
create policy notif_upd on notificacoes for update using (usuario_id = auth.uid() or instituicao_id = minha_instituicao()) with check (true);
create policy notif_adm on notificacoes for all using (e_admin()) with check (e_admin());

-- competição: admin geral/aux ou admin da modalidade
create policy w_comp on competicoes for all using (pode_modalidade(modalidade_id)) with check (pode_modalidade(modalidade_id));
create policy w_grupos on grupos for all using (pode_modalidade(competicao_modalidade(competicao_id))) with check (pode_modalidade(competicao_modalidade(competicao_id)));
create policy w_ge on grupo_equipes for all using (exists(select 1 from grupos g where g.id = grupo_id and pode_modalidade(competicao_modalidade(g.competicao_id))))
  with check (exists(select 1 from grupos g where g.id = grupo_id and pode_modalidade(competicao_modalidade(g.competicao_id))));
create policy w_fases on fases for all using (pode_modalidade(competicao_modalidade(competicao_id))) with check (pode_modalidade(competicao_modalidade(competicao_id)));
create policy w_partidas on partidas for all using (pode_modalidade(competicao_modalidade(competicao_id))) with check (pode_modalidade(competicao_modalidade(competicao_id)));
create policy w_provas on provas for all using (pode_modalidade(competicao_modalidade(competicao_id))) with check (pode_modalidade(competicao_modalidade(competicao_id)));
create policy w_resprova on resultados_prova for all
  using (exists(select 1 from provas p where p.id = prova_id and pode_modalidade(competicao_modalidade(p.competicao_id))))
  with check (exists(select 1 from provas p where p.id = prova_id and pode_modalidade(competicao_modalidade(p.competicao_id))));
create policy w_class on classificacoes for all using (pode_modalidade(competicao_modalidade(competicao_id))) with check (pode_modalidade(competicao_modalidade(competicao_id)));
create policy w_docof on documentos_oficiais for all using (e_admin()) with check (e_admin());

-- perfis: cada um lê o seu; admins leem todos; só admin geral altera papéis (gatilho)
create policy perf_self on perfis for select using (id = auth.uid() or e_admin());
create policy perf_upd_self on perfis for update using (id = auth.uid()) with check (id = auth.uid());
create policy perf_adm on perfis for all using (e_admin_geral()) with check (e_admin_geral());

create policy hist_sel on historico for select using (e_admin());

-- view pública de atletas (sem documento, matrícula ou data de nascimento)
create view atletas_publicos with (security_invoker = false) as
  select a.id, a.evento_id, a.instituicao_id, a.nome, coalesce(a.nome_esportivo, a.nome) as nome_esportivo,
         a.naipe, a.numero_inscricao, a.foto_url
  from atletas a
  where a.status = 'aprovada'
    and coalesce((select (e.publico->>'atletas')::boolean from eventos e where e.id = a.evento_id), true);
grant select on atletas_publicos to anon, authenticated;

-- =====================================================================
-- Storage: fotos (públicas), documentos (privados), oficiais (públicos)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('fotos','fotos', true, 5242880, array['image/jpeg','image/png']),
  ('documentos','documentos', false, 10485760, array['application/pdf','image/jpeg','image/png']),
  ('oficiais','oficiais', true, 20971520, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;

-- caminho dos arquivos: <instituicao_id>/<...>
create policy fotos_ler on storage.objects for select using (bucket_id = 'fotos');
create policy fotos_admin on storage.objects for all using (bucket_id = 'fotos' and e_admin()) with check (bucket_id = 'fotos' and e_admin());
create policy fotos_rep on storage.objects for all
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = minha_instituicao()::text)
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = minha_instituicao()::text);

create policy docs_admin on storage.objects for all using (bucket_id = 'documentos' and e_admin()) with check (bucket_id = 'documentos' and e_admin());
create policy docs_rep on storage.objects for all
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = minha_instituicao()::text)
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = minha_instituicao()::text);

create policy of_ler on storage.objects for select using (bucket_id = 'oficiais');
create policy of_admin on storage.objects for all using (bucket_id = 'oficiais' and e_admin()) with check (bucket_id = 'oficiais' and e_admin());
-- admins de modalidade podem enviar fotos de modalidade (pasta "modalidades/")
create policy fotos_modadm on storage.objects for insert with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = 'modalidades' and exists(select 1 from perfis where id = auth.uid() and status='ativo' and papel='admin_modalidade'));

-- =====================================================================
-- Dados iniciais
-- =====================================================================
insert into eventos (nome, edicao, ativo, textos) values
  ('Jogos Universitários', '1ª edição', true,
   '{"titulo":"Jogos Universitários","chamada":"Programação, resultados e chaveamentos oficiais","rodape":"Organização dos Jogos Universitários"}');

insert into modalidades (nome, icone, tipo, naipes, formato_padrao, regras, ordem) values
  ('Voleibol',    '🏐', 'coletiva',   '{masculino,feminino}', 'grupos_semi_final', '{"sets":true,"sets_vencer":2,"pontos":{"v":3,"e":0,"d":0}}', 1),
  ('Futsal',      '⚽', 'coletiva',   '{masculino,feminino}', 'grupos_semi_final', '{"pontos":{"v":3,"e":1,"d":0}}', 2),
  ('Basquetebol', '🏀', 'coletiva',   '{masculino,feminino}', 'grupos_semi_final', '{"periodos":4,"pontos":{"v":2,"e":0,"d":1}}', 3),
  ('Handebol',    '🤾', 'coletiva',   '{masculino,feminino}', 'grupos_semi_final', '{"pontos":{"v":3,"e":1,"d":0}}', 4),
  ('Natação',     '🏊', 'individual', '{masculino,feminino}', 'marcas_tempos',     '{"unidade":"s","maior_melhor":false}', 5),
  ('Atletismo',   '🏃', 'individual', '{masculino,feminino}', 'marcas_tempos',     '{"unidade":"s","maior_melhor":false}', 6),
  ('Xadrez masculino', '♞', 'individual', '{masculino}', 'suico', '{"pontos":{"v":1,"e":0.5,"d":0}}', 7),
  ('Xadrez feminino',  '♛', 'individual', '{feminino}',  'suico', '{"pontos":{"v":1,"e":0.5,"d":0}}', 8);

insert into categorias (modalidade_id, nome, naipe)
  select m.id, 'Livre', n from modalidades m, unnest(m.naipes) n;

insert into tipos_documento (nome, alvo) values
  ('Documento de identificação', 'atleta'),
  ('Comprovante de vínculo institucional', 'atleta'),
  ('Ficha de inscrição individual', 'atleta'),
  ('Relação nominal de atletas', 'equipe'),
  ('Ficha coletiva de inscrição', 'equipe'),
  ('Ofício de indicação de representante', 'instituicao'),
  ('Declaração institucional', 'instituicao');
