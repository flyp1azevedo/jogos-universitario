# Sistema de Gestão de Jogos Universitários

Portal público + painel administrativo para organizar competições universitárias, nos moldes do JOSUEPAR, com identidade própria (azul royal e branco, editável pelo painel).

**Tecnologia:** React 18 + TypeScript + Tailwind CSS + Supabase (PostgreSQL, Auth, Storage, Row Level Security, Edge Function) + jsPDF.

---

## O que o sistema faz

| Área | Recursos |
|---|---|
| **Site público** | Início, Modalidades, Programação, Resultados, Chaveamentos (chave gráfica), Classificação (geral e por modalidade), Instituições, Equipes (galeria com foto oficial), Atletas (foto do rosto), Documentos oficiais. O admin principal escolhe o que fica público. |
| **Administrador principal** | Único que cria e gerencia **todos os acessos** (administradores, responsáveis das equipes e atletas), e único que altera **dados do site, textos, cores, fontes, logotipo, prazos e pontuação**. Vê tudo. |
| **Administrador auxiliar** | Cadastra, salva e edita instituições, equipes, atletas, modalidades, documentos, chaves, programação e resultados. Não mexe em acessos nem no visual do site. |
| **Administrador de modalidade** | Só as modalidades liberadas: chaves, programação, resultados e classificação delas. |
| **Responsável da equipe** (representante) | Área própria: dados e logotipo da instituição, cadastro de equipes (com foto oficial), atletas (com foto do rosto e recorte), inscrições, envio/substituição de documentos, pendências, notificações. Só vê e altera a **própria instituição** e, se o admin limitar, **só as modalidades liberadas**. Bloqueado após o prazo. |
| **Atleta** | Entra com o **CPF**. No primeiro acesso a senha é o próprio CPF e o sistema **obriga** a criar uma senha nova antes de mostrar qualquer dado. Vê a própria ficha, modalidades e documentos; baixa a ficha em PDF. |
| **Chaveamentos** | Eliminatória simples (com byes e 3º lugar), eliminatória dupla (4/8/16/32), fase de grupos, todos contra todos (turno e returno), grupos + semi + final, grupos + quartas + semi + final, pontuação acumulada, marcas e tempos, sistema suíço (xadrez, com próxima rodada automática) e personalizado. Geração automática com cabeças de chave ou sorteio; edição manual de confrontos, fases, grupos, links de avanço, datas e quadras. Exporta a chave em PNG e PDF. |
| **Resultados** | Placar, parciais (sets no vôlei, períodos no basquete — com soma/contagem automática), W.O., vencedor em empate eliminatório, validação. Ao validar, **o vencedor avança sozinho** para o próximo jogo (e o perdedor para a repescagem/3º lugar). Provas com raia, marca (11.21 · 1:02.34 · 6,42), DNF/DQ e colocação calculada. |
| **Classificação** | Tabelas com critérios de desempate configuráveis (pontos, vitórias, saldo, pró, confronto direto, saldo de sets, Buchholz). Colocações finais por disputa (cálculo automático + ajuste manual) e classificação geral das instituições com pontos por colocação e bônus por medalha. |
| **Documentação** | Tipos de documento exigidos (por atleta, equipe ou instituição), envio em PDF/JPG/PNG com limite de tamanho configurável, status (pendente, enviado, em análise, aprovado, rejeitado, necessita correção), justificativa, notificação automática ao responsável, tela de pendências. Arquivos em bucket **privado**, abertos só por link temporário. |
| **Auditoria** | Toda inclusão, alteração e exclusão em todas as tabelas fica no **histórico** (quem, quando, antes e depois). Edições antigas nunca são apagadas automaticamente; várias edições dos jogos no mesmo sistema. |
| **Relatórios** | PDFs de atletas, equipes, pendências, programação e resultados; ficha individual do atleta com foto. |
| **Naipe da modalidade** | Masculino, Feminino, Misto ou texto livre escrito pelo admin (ex.: "paralímpico"). O banco guarda em minúsculas e sem espaços sobrando, para atleta, equipe e disputa sempre baterem. |
| **Acessibilidade** | Barra em todas as páginas: aumentar/diminuir texto (90% a 160%), alto contraste, fonte legível (Atkinson Hyperlegible), sublinhar links, parar animações, restaurar. Link "Pular para o conteúdo", foco no título ao trocar de página, menus com nome para leitor de tela, avisos lidos em voz alta. No painel do site, a cor do texto só é salva se tiver contraste mínimo de 4,5:1 (WCAG AA); as outras cores mostram aviso. Não inclui VLibras: se precisar de Libras, adicione o widget oficial do governo (vlibras.gov.br) no `index.html`. |

---

## Segurança

A segurança está no **banco**, não só na tela: mesmo quem tentar chamar a API direto é barrado.

- **RLS em todas as tabelas.** Responsável só lê/escreve a própria instituição; atleta só lê a própria ficha; admin de modalidade só as modalidades dele; público só o que está aprovado e publicado.
- **CPF e documentos nunca saem para o público.** O site lê atletas pela view `atletas_publicos` (sem CPF, matrícula ou nascimento).
- **Sem autopromoção.** Um gatilho impede qualquer usuário de mudar o próprio papel, status, permissões, instituição ou o aviso de troca de senha. Só o admin principal altera isso.
- **Troca de senha obrigatória** no primeiro acesso (atletas e contas criadas com senha inicial): enquanto não trocar, todas as funções de permissão retornam "sem acesso". A liberação acontece por gatilho no próprio Supabase Auth quando a senha muda: não dá para burlar pela API.
- **Criação de contas só pela Edge Function**, que usa a chave de serviço (nunca vai para o navegador) e confere se quem pede é o admin principal.
- **Prazos** aplicados no banco: depois do encerramento, responsáveis não incluem nem alteram.
- **Uploads validados** no navegador e no Storage (tipo e tamanho), em pastas por instituição.

Testes automatizados de permissão: `supabase/tests/test_rls.sql` (27 verificações, todas passando num PostgreSQL 16).

### Configurações obrigatórias no painel do Supabase

1. **Authentication → Sign In / Providers → Email:** desligue **"Allow new users to sign up"** (as contas só nascem pelo admin).
2. **Authentication → Policies (Password):** mínimo de **10 caracteres**, exigir letras e números; ligue **"Leaked password protection"** (planos pagos).
3. **Authentication → Rate Limits:** mantenha os limites padrão de login e de e-mail.
4. **Authentication → URL Configuration:** em *Site URL* coloque o endereço publicado (ex.: `https://jogos.suaorg.com.br`) e em *Redirect URLs* adicione `https://jogos.suaorg.com.br/nova-senha`.
5. **Authentication → SMTP:** configure um SMTP próprio (o do Supabase envia poucos e-mails por hora) para convites e recuperação de senha.
6. Opcional e recomendado: **Attack Protection → CAPTCHA** (hCaptcha/Turnstile).

---

## Instalação passo a passo

### 1. Criar o projeto no Supabase
1. Crie uma conta em https://supabase.com e um projeto novo (região São Paulo).
2. Em **SQL Editor**, cole e rode o arquivo `supabase/migrations/0001_schema.sql` inteiro.
3. Crie o seu usuário em **Authentication → Users → Add user** (marque *Auto Confirm*).
4. Edite o e-mail em `supabase/primeiro_admin.sql` e rode no SQL Editor. Esse é o **administrador principal**.

### 2. Publicar a função de usuários
Instale a CLI do Supabase (https://supabase.com/docs/guides/cli) e, na pasta do projeto:
```bash
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase functions deploy gerenciar-usuarios
```
As variáveis `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` já existem nas funções. Opcional: `supabase secrets set DOMINIO_ATLETA=atleta.jogos` (precisa ser igual ao `DOMINIO_ATLETA` em `src/lib/auth.tsx`).

### 3. Rodar o site
```bash
npm install
cp .env.example .env        # preencha com Project Settings > API (URL e anon key)
npm run dev                 # abre em http://localhost:5173
npm test                    # testes de chaveamento e classificação
```

### 4. Publicar (Vercel ou Netlify)
- **Vercel:** importe o repositório, framework *Vite*, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` em *Environment Variables*. O `vercel.json` já trata as rotas.
- **Netlify:** build `npm run build`, pasta `dist`, mesmas variáveis. O `public/_redirects` já trata as rotas.
- Depois de publicar, atualize a *Site URL* do Supabase (item 4 da seção de segurança).

---

## Primeiro uso (roteiro do administrador principal)

1. **Painel → Site: textos, cores e fontes:** nome, edição, datas, logotipo, imagem do topo, cores (azul royal `#0047AB` já vem como padrão), cor e fonte de títulos e textos, o que é público, prazos, tamanho máximo dos arquivos, pontuação.
2. **Locais** (ginásios e quadras) e **Instituições**.
3. **Modalidades:** já vêm Voleibol, Futsal, Basquetebol, Handebol, Natação, Atletismo, Xadrez masculino e feminino. Ajuste categorias, regras e regulamentos; adicione outras sem limite.
4. **Responsáveis das equipes:** crie o acesso de cada um (convite por e-mail ou senha inicial com troca obrigatória), vincule à instituição e, se quiser, limite as modalidades.
5. **Documentação → Documentos exigidos:** revise a lista.
6. Os responsáveis cadastram equipes, atletas (com CPF e foto) e documentos. Você aprova em **Equipes/Atletas** (situação "Aprovada") e em **Documentação**.
7. **Acessos dos atletas:** com o CPF cadastrado, clique em *Criar acesso*. O atleta entra com CPF e senha = CPF, e cria a própria senha.
8. **Chaveamentos:** crie uma disputa por modalidade + naipe + categoria, gere a chave, ajuste o que precisar e publique.
9. **Programação** (datas, quadras, adiar/cancelar) → **Resultados** (lançar e validar) → **Classificação** (calcular colocações finais).

---

## Estrutura

```
supabase/
  migrations/0001_schema.sql   banco completo: tabelas, RLS, gatilhos, storage, dados iniciais
  functions/gerenciar-usuarios Edge Function de contas (só admin principal)
  primeiro_admin.sql           cria o administrador principal
  tests/                       testes de permissão (rodam num PostgreSQL local)
src/
  lib/competicao.ts            geradores de chave e cálculos de classificação (+ testes)
  lib/auth.tsx, evento.tsx     sessão, papéis, permissões, tema dinâmico (cores/fontes)
  components/                  UI, CRUD genérico, upload com recorte, chave gráfica
  pages/publico/               site público
  pages/admin/                 painel administrativo
  pages/rep/                   área do responsável e do atleta
```

## Limites conhecidos (honestos)

- **E-mail de notificação:** a notificação de documento aprovado/rejeitado aparece dentro do sistema. E-mail sai só para convite e recuperação de senha (via SMTP do Supabase). Para enviar e-mail a cada análise, é preciso ligar um serviço (ex.: Resend) a um *Database Webhook*.
- **Eliminatória dupla automática:** 4, 8, 16 ou 32 participantes, sem jogo-desempate na grande final. Outros números: formato personalizado (manual).
- **Login de atleta por CPF** usa um e-mail técnico interno (`CPF@atleta.jogos`), que não recebe mensagens: a recuperação de senha do atleta é feita pelo admin (volta para o CPF).
- O código foi verificado por checagem de tipos e pelos testes automatizados (lógica de chaves e permissões no banco). A interface não foi aberta num navegador conectado a um Supabase real neste ambiente: faça o roteiro de primeiro uso acima antes do evento.
