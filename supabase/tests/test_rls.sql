-- Testes de permissões e gatilhos. Rodar após stub + migração.
\set ON_ERROR_STOP 0
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
grant select on atletas_publicos to anon;

insert into auth.users values ('00000000-0000-0000-0000-00000000000a','adm@x'),('00000000-0000-0000-0000-00000000000b','repa@x'),
 ('00000000-0000-0000-0000-00000000000c','repb@x'),('00000000-0000-0000-0000-00000000000d','volei@x');
insert into instituicoes(id,nome,sigla) values ('11111111-1111-1111-1111-111111111111','Univ A','UA'),('22222222-2222-2222-2222-222222222222','Univ B','UB');
insert into perfis(id,nome,email,papel,status,instituicao_id,modalidades_autorizadas) values
 ('00000000-0000-0000-0000-00000000000a','Admin','adm@x','admin_geral','ativo',null,'{}'),
 ('00000000-0000-0000-0000-00000000000b','Rep A','repa@x','representante','ativo','11111111-1111-1111-1111-111111111111','{}'),
 ('00000000-0000-0000-0000-00000000000c','Rep B','repb@x','representante','ativo','22222222-2222-2222-2222-222222222222','{}'),
 ('00000000-0000-0000-0000-00000000000d','Adm Vôlei','volei@x','admin_modalidade','ativo',null,(select array_agg(id) from modalidades where nome='Voleibol'));
insert into documentos(evento_id,instituicao_id,alvo,titulo,status) select id,'22222222-2222-2222-2222-222222222222','instituicao','Ofício B','enviado' from eventos;

create function t(ok boolean, msg text) returns void language plpgsql as $$ begin raise notice '% %', case when ok then 'PASS' else 'FAIL' end, msg; end $$;
grant execute on function t to authenticated;

-- ---- Rep A ----
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin insert into atletas(evento_id,instituicao_id,nome) select id,'11111111-1111-1111-1111-111111111111','Ana' from eventos; perform t(true,'rep insere atleta da própria instituição'); exception when others then perform t(false,'rep insere atleta própria: '||sqlerrm); end $$;
do $$ begin insert into atletas(evento_id,instituicao_id,nome) select id,'22222222-2222-2222-2222-222222222222','Intrusa' from eventos; perform t(false,'rep inseriu atleta de outra instituição'); exception when others then perform t(true,'rep bloqueado em outra instituição'); end $$;
select t((select count(*) from documentos)=0,'rep A não vê documentos da B');
do $$ begin update perfis set papel='admin_geral' where id=auth.uid(); perform t(false,'rep se promoveu'); exception when others then perform t(true,'rep não consegue se promover'); end $$;
do $$ begin update atletas set status='aprovada' where nome='Ana'; perform t((select status from atletas where nome='Ana')<>'aprovada','rep não aprova o próprio atleta'); exception when others then perform t(true,'rep não aprova o próprio atleta'); end $$;
reset role;

-- ---- prazo encerrado ----
update eventos set inscricoes_fim = now() - interval '1 day';
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin insert into atletas(evento_id,instituicao_id,nome) select id,'11111111-1111-1111-1111-111111111111','Tarde' from eventos; perform t(false,'rep inscreveu após o prazo'); exception when others then perform t(true,'inscrição bloqueada após o prazo'); end $$;
reset role; update eventos set inscricoes_fim = null;

-- ---- Admin de vôlei: cria competição de vôlei, não de futsal ----
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
do $$ begin insert into competicoes(evento_id,modalidade_id,naipe,nome,formato) select e.id,m.id,'feminino','Vôlei F','eliminatoria_simples' from eventos e, modalidades m where m.nome='Voleibol'; perform t(true,'admin de vôlei cria competição de vôlei'); exception when others then perform t(false,'admin vôlei: '||sqlerrm); end $$;
do $$ begin insert into competicoes(evento_id,modalidade_id,naipe,nome,formato) select e.id,m.id,'feminino','Futsal F','eliminatoria_simples' from eventos e, modalidades m where m.nome='Futsal'; perform t(false,'admin de vôlei criou futsal'); exception when others then perform t(true,'admin de vôlei bloqueado no futsal'); end $$;
reset role;

-- ---- avanço automático de chave ----
insert into equipes(id,evento_id,instituicao_id,modalidade_id,naipe,nome,status) select 'aaaaaaaa-0000-0000-0000-000000000001',e.id,'11111111-1111-1111-1111-111111111111',m.id,'feminino','UA Vôlei','aprovada' from eventos e, modalidades m where m.nome='Voleibol';
insert into equipes(id,evento_id,instituicao_id,modalidade_id,naipe,nome,status) select 'aaaaaaaa-0000-0000-0000-000000000002',e.id,'22222222-2222-2222-2222-222222222222',m.id,'feminino','UB Vôlei','aprovada' from eventos e, modalidades m where m.nome='Voleibol';
insert into partidas(id,competicao_id,rotulo_a,rotulo_b) select 'bbbbbbbb-0000-0000-0000-000000000003',id,'Vencedor J1','Vencedor J2' from competicoes;
insert into partidas(id,competicao_id,equipe_a_id,equipe_b_id,proxima_partida_id,proxima_vaga,perdedor_proxima_id,perdedor_vaga)
  select 'bbbbbbbb-0000-0000-0000-000000000001',id,'aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000003','a',null,null from competicoes;
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
update partidas set placar_a=1, placar_b=2, parciais='[{"a":25,"b":20},{"a":18,"b":25},{"a":12,"b":15}]', status='validada' where id='bbbbbbbb-0000-0000-0000-000000000001';
select t((select equipe_a_id from partidas where id='bbbbbbbb-0000-0000-0000-000000000003')='aaaaaaaa-0000-0000-0000-000000000002','vencedor avançou para a próxima partida');
select t((select vencedor from partidas where id='bbbbbbbb-0000-0000-0000-000000000001')='b','vencedor calculado pelo placar');
reset role;

-- ---- notificação e auditoria ----
update documentos set status='rejeitado', justificativa='Ilegível';
select t((select count(*) from notificacoes where instituicao_id='22222222-2222-2222-2222-222222222222')=1,'notificação criada ao rejeitar documento');
select t((select count(*) from historico where tabela='partidas' and usuario_nome='Adm Vôlei')>=1,'histórico registra quem alterou a partida');

-- ---- público (anon) ----
set role anon; reset request.jwt.claim.sub;
select t((select count(*) from atletas)=0,'anônimo não lê a tabela atletas (CPF protegido)');
select t((select count(*) from documentos)=0,'anônimo não lê documentos');
select t((select count(*) from partidas)>=1,'anônimo vê partidas publicadas');
reset role;
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin insert into inscricoes(atleta_id,modalidade_id) select a.id,m.id from atletas a, modalidades m where a.nome='Ana' and m.nome='Atletismo'; perform t(true,'rep inscreve atleta numa modalidade'); exception when others then perform t(false,'inscrição modalidade: '||sqlerrm); end $$;
select t((select count(*) from atletas)=1,'rep A vê só os próprios atletas');
reset role;
set role anon; select t((select count(*) from atletas_publicos)=0,'view pública não mostra atleta não aprovado'); reset role;
-- ---- primeiro acesso do atleta (senha = CPF) ----
insert into auth.users values ('00000000-0000-0000-0000-0000000000ee','12345678901@atleta.jogos','hash-cpf');
insert into perfis(id,nome,email,papel,status,atleta_id,troca_senha) select '00000000-0000-0000-0000-0000000000ee','Ana','12345678901@atleta.jogos','atleta','ativo',id,true from atletas where nome='Ana';
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ee';
select t((select count(*) from atletas)=0,'atleta sem trocar a senha não vê nem a própria ficha');
do $$ begin update perfis set troca_senha=false where id=auth.uid(); perform t(false,'atleta liberou a conta sem trocar a senha'); exception when others then perform t(true,'atleta não consegue pular a troca de senha'); end $$;
reset role;
update auth.users set encrypted_password='hash-nova' where id='00000000-0000-0000-0000-0000000000ee';
select t((select not troca_senha from perfis where id='00000000-0000-0000-0000-0000000000ee'),'troca de senha libera a conta');
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ee';
select t((select count(*) from atletas)=1 and (select nome from atletas)='Ana','atleta vê só a própria ficha');
do $$ begin insert into atletas(evento_id,instituicao_id,nome) select id,'11111111-1111-1111-1111-111111111111','X' from eventos; perform t(false,'atleta cadastrou atleta'); exception when others then perform t(true,'atleta não cadastra ninguém'); end $$;
reset role;
-- ---- só admin geral mexe no site ----
reset request.jwt.claim.sub; update perfis set papel='admin_aux' where id='00000000-0000-0000-0000-00000000000d';
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
update eventos set cor_primaria='#000000';
reset role;
select t((select cor_primaria from eventos)<>'#000000','admin auxiliar não altera cores/textos do site');
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
update eventos set fonte_titulo='Oswald';
reset role;
select t((select fonte_titulo from eventos)='Oswald','admin principal altera fontes do site');
-- ---- responsável limitado a uma modalidade ----
reset request.jwt.claim.sub; update perfis set modalidades_autorizadas=(select array_agg(id) from modalidades where nome='Futsal') where id='00000000-0000-0000-0000-00000000000b';
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin insert into equipes(evento_id,instituicao_id,modalidade_id,naipe,nome) select e.id,'11111111-1111-1111-1111-111111111111',m.id,'masculino','UA Basquete' from eventos e, modalidades m where m.nome='Basquetebol'; perform t(false,'responsável criou equipe fora da modalidade'); exception when others then perform t(true,'responsável bloqueado fora da sua modalidade'); end $$;
do $$ begin insert into equipes(evento_id,instituicao_id,modalidade_id,naipe,nome) select e.id,'11111111-1111-1111-1111-111111111111',m.id,'masculino','UA Futsal' from eventos e, modalidades m where m.nome='Futsal'; perform t(true,'responsável cria equipe na sua modalidade'); exception when others then perform t(false,'futsal: '||sqlerrm); end $$;
reset role;
