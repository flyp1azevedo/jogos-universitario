import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, msgErro, gerenciarUsuarios } from '../../lib/supabase';
import { useEvento, FONTES, type Evento } from '../../lib/evento';
import { useAuth, eAdminGeral } from '../../lib/auth';
import { fDataHora, STATUS_DOC, STATUS_INSCRICAO, NAIPES, rotNaipe, fData, fHora, STATUS_PARTIDA } from '../../lib/util';
import { relatorioPDF } from '../../lib/pdf';
import { useLista } from '../../lib/dados';
import { Crud, EditorCampo } from '../../components/Crud';
import { FotoUpload } from '../../components/Arquivos';
import { verificarCores } from '../../lib/contraste';
import { Botao, Campo, Carregando, Cartao, Entrada, Modal, Selecao, Selo, Tabela, Texto, Titulo, Vazio, useConfirmar, useToast } from '../../components/ui';

// ------------------------------------------------------------------ visão geral
export function Dashboard() {
  const { evento } = useEvento(); const { perfil } = useAuth();
  const [n, setN] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    if (!evento) return;
    const c = (t: string, f: (q: any) => any = q => q) => f(supabase.from(t).select('id', { count: 'exact', head: true })).then((r: any) => r.count ?? 0);
    const ev = (q: any) => q.eq('evento_id', evento.id);
    Promise.all([
      c('perfis', q => q.in('papel', ['admin_geral', 'admin_aux', 'admin_modalidade'])), c('perfis', q => q.eq('papel', 'representante')),
      c('instituicoes', q => q.eq('ativo', true)), c('equipes', ev), c('atletas', ev), c('modalidades', q => q.eq('ativo', true)),
      c('documentos', q => ev(q).in('status', ['enviado', 'em_analise'])), c('documentos', q => ev(q).eq('status', 'aprovado')), c('documentos', q => ev(q).in('status', ['rejeitado', 'necessita_correcao'])),
      c('partidas', q => q.in('status', ['agendada', 'adiada', 'em_andamento'])), c('partidas', q => q.in('status', ['finalizada', 'validada', 'wo'])), c('partidas', q => q.eq('status', 'validada')),
    ]).then(v => setN(Object.fromEntries(['Administradores', 'Responsáveis', 'Instituições participantes', 'Equipes inscritas', 'Atletas inscritos', 'Modalidades ativas', 'Documentos para analisar', 'Documentos aprovados', 'Documentos rejeitados', 'Partidas programadas', 'Partidas realizadas', 'Resultados validados'].map((k, i) => [k, v[i]]))));
  }, [evento]);
  return (
    <div>
      <Titulo sobre={evento?.nome}>Olá, {perfil?.nome?.split(' ')[0]}</Titulo>
      {!evento && <Vazio>Nenhum evento ativo. {eAdminGeral(perfil) && <Link to="/painel/evento" className="text-marca font-bold">Configure o evento</Link>}</Vazio>}
      {!n ? <Carregando /> : <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{Object.entries(n).map(([k, v]) => (
        <Cartao key={k}><div className="font-titulo text-4xl font-bold text-marca">{v}</div><div className="text-sm text-slate-600 font-semibold">{k}</div></Cartao>))}</div>}
      {evento && <Cartao className="mt-6"><div className="font-bold mb-2">Prazos</div><div className="grid sm:grid-cols-2 gap-1 text-sm">
        <div>Inscrições: {fDataHora(evento.inscricoes_inicio) || '—'} a {fDataHora(evento.inscricoes_fim) || '—'}</div><div>Documentos até: {fDataHora(evento.documentos_prazo) || '—'}</div>
        <div>Correções até: {fDataHora(evento.correcoes_prazo) || '—'}</div><div>Substituições até: {fDataHora(evento.substituicoes_prazo) || '—'}</div></div></Cartao>}
    </div>
  );
}

// ------------------------------------------------------------------ evento e site (só admin principal)
const SECOES_PUBLICAS: Record<string, string> = { programacao: 'Programação', resultados: 'Resultados', chaveamentos: 'Chaveamentos', classificacao: 'Classificação', instituicoes: 'Instituições', equipes: 'Equipes', galeria_equipes: 'Galeria de equipes', atletas: 'Atletas (nome e foto)', documentos: 'Documentos oficiais' };

export function EventoConfig() {
  const { evento, recarregar } = useEvento(); const toast = useToast(), confirmar = useConfirmar();
  const [f, setF] = useState<Evento | null>(null); const [edicoes, setEdicoes] = useState<any[]>([]); const [nova, setNova] = useState(false);
  const carregarEd = () => supabase.from('eventos').select('id, nome, edicao, ativo, finalizado, data_inicio').order('created_at', { ascending: false }).then(r => setEdicoes(r.data ?? []));
  useEffect(() => { setF(evento ? { ...evento } : null); carregarEd(); }, [evento]);
  if (!f) return <div><Titulo>Evento</Titulo><Vazio>Nenhum evento ativo.</Vazio><Botao className="mt-4" onClick={() => setNova(true)}>Criar edição</Botao><NovaEdicao aberto={nova} fechar={() => { setNova(false); recarregar(); carregarEd(); }} /></div>;
  const set = (k: string, v: any) => setF(x => ({ ...(x as Evento), [k]: v }));
  const setT = (k: string, v: string) => set('textos', { ...f.textos, [k]: v });
  const salvar = async () => {
    const ruins = verificarCores(f as any).filter(p => p.bloqueia);
    if (ruins.length) return toast('Cor do texto ilegível sobre fundo branco: escolha uma cor mais escura (contraste mínimo 4,5:1).', 'erro');
    const { id, ...d } = f as any;
    const { error } = await supabase.from('eventos').update(d).eq('id', id);
    if (error) return toast(msgErro(error), 'erro'); toast('Site atualizado'); recarregar();
  };
  const ativar = async (id: string) => {
    if (!(await confirmar('Tornar esta edição a ativa? O site passa a mostrar os dados dela.'))) return;
    await supabase.from('eventos').update({ ativo: false }).eq('ativo', true);
    const { error } = await supabase.from('eventos').update({ ativo: true }).eq('id', id);
    if (error) toast(msgErro(error), 'erro'); recarregar(); carregarEd();
  };
  const C = (k: keyof Evento, r: string, t: any = 'texto', extra: any = {}) => <EditorCampo c={{ k: k as string, rotulo: r, tipo: t, ...extra }} form={f} set={set} ops={{}} />;
  return (
    <div className="grid gap-6">
      <Titulo sobre="Somente o administrador principal" acoes={<Botao onClick={salvar}>Salvar alterações</Botao>}>Site: textos, cores e fontes</Titulo>
      <Cartao><h2 className="font-bold mb-3">Dados do evento</h2><div className="grid md:grid-cols-2 gap-4">
        {C('nome', 'Nome do evento')}{C('edicao', 'Edição (ex.: XXIX, 2027)')}{C('data_inicio', 'Início', 'data')}{C('data_fim', 'Fim', 'data')}{C('cidades', 'Cidades / locais')}{C('organizacao', 'Organização')}{C('descricao', 'Descrição', 'textarea', { largo: true })}
        <FotoUpload rotulo="Logotipo" valor={f.logo_url} onChange={u => set('logo_url', u)} pasta="evento" proporcao={1} />
        <FotoUpload rotulo="Imagem de fundo do topo" valor={f.banner_url} onChange={u => set('banner_url', u)} pasta="evento" proporcao={16 / 9} />
      </div></Cartao>
      <Cartao><h2 className="font-bold mb-3">Cores e fontes</h2><div className="grid md:grid-cols-3 gap-4">
        {C('cor_primaria', 'Cor principal', 'cor')}{C('cor_destaque', 'Cor de destaque', 'cor')}{C('cor_secundaria', 'Cor de apoio', 'cor')}
        {C('cor_titulo', 'Cor dos títulos', 'cor')}{C('cor_texto', 'Cor do texto', 'cor')}<div />
        <Campo rotulo="Fonte dos títulos"><Selecao value={f.fonte_titulo} onChange={e => set('fonte_titulo', e.target.value)}>{FONTES.map(x => <option key={x}>{x}</option>)}</Selecao></Campo>
        <Campo rotulo="Fonte do texto"><Selecao value={f.fonte_texto} onChange={e => set('fonte_texto', e.target.value)}>{FONTES.map(x => <option key={x}>{x}</option>)}</Selecao></Campo>
      </div>
        {(() => { const P = verificarCores(f as any); return <p role="status" aria-live="polite" className={'mt-4 rounded-lg px-3 py-2 text-sm font-semibold ' + (P.length ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800')}>
          {P.length ? 'Contraste insuficiente (WCAG AA): ' + P.map(p => `${p.onde} ${p.razao.toFixed(1)}:1, mínimo ${p.minimo}:1${p.bloqueia ? ' (impede salvar)' : ''}`).join('; ') + '.' : 'Contraste dentro do padrão WCAG AA.'}</p>; })()}
        <div className="mt-4 rounded-xl overflow-hidden border"><div className="p-5 text-white" style={{ background: f.cor_primaria }}><div style={{ fontFamily: `"${f.fonte_titulo}"` }} className="text-4xl font-bold">{f.nome}</div></div>
          <div className="p-5 bg-white"><div style={{ fontFamily: `"${f.fonte_titulo}"`, color: f.cor_titulo }} className="text-2xl font-bold">Prévia de título</div><p style={{ fontFamily: `"${f.fonte_texto}"`, color: f.cor_texto }}>Prévia do texto do site com a fonte e a cor escolhidas.</p><span className="inline-block mt-2 rounded px-3 py-1 text-white text-sm font-bold" style={{ background: f.cor_destaque }}>Destaque</span></div></div>
      </Cartao>
      <Cartao><h2 className="font-bold mb-3">Textos do site</h2><div className="grid md:grid-cols-2 gap-4">
        <Campo rotulo="Título da página inicial"><Entrada value={f.textos?.titulo ?? ''} onChange={e => setT('titulo', e.target.value)} /></Campo>
        <Campo rotulo="Chamada"><Entrada value={f.textos?.chamada ?? ''} onChange={e => setT('chamada', e.target.value)} /></Campo>
        <Campo rotulo="Sobre o evento" className="md:col-span-2"><Texto value={f.textos?.sobre ?? ''} onChange={e => setT('sobre', e.target.value)} /></Campo>
        <Campo rotulo="Rodapé" className="md:col-span-2"><Entrada value={f.textos?.rodape ?? ''} onChange={e => setT('rodape', e.target.value)} /></Campo>
      </div></Cartao>
      <Cartao><h2 className="font-bold mb-3">O que é público</h2><div className="grid sm:grid-cols-3 gap-2">{Object.entries(SECOES_PUBLICAS).map(([k, r]) => (
        <label key={k} className="flex gap-2 items-center"><input type="checkbox" className="w-5 h-5" checked={f.publico?.[k] !== false} onChange={e => set('publico', { ...f.publico, [k]: e.target.checked })} />{r}</label>))}</div></Cartao>
      <Cartao><h2 className="font-bold mb-3">Prazos e arquivos</h2><div className="grid md:grid-cols-3 gap-4">
        {C('inscricoes_inicio', 'Abertura das inscrições', 'datahora')}{C('inscricoes_fim', 'Encerramento das inscrições', 'datahora')}{C('documentos_prazo', 'Prazo de documentos', 'datahora')}
        {C('correcoes_prazo', 'Prazo de correções', 'datahora')}{C('substituicoes_prazo', 'Prazo de substituição de atletas', 'datahora')}{C('tamanho_max_arquivo_mb', 'Tamanho máximo por arquivo (MB)', 'numero')}
      </div><p className="text-xs text-slate-500 mt-2">Depois do encerramento, o banco bloqueia alterações dos responsáveis. O admin continua podendo editar.</p></Cartao>
      <Cartao><h2 className="font-bold mb-3">Pontuação da classificação geral</h2><div className="grid md:grid-cols-2 gap-4">
        {C('pontos_colocacao', 'Pontos por colocação (JSON: {"1":13,"2":10,...})', 'json')}{C('pontos_medalha', 'Bônus por medalha (JSON: {"ouro":0,"prata":0,"bronze":0})', 'json')}</div></Cartao>
      <div className="flex justify-end"><Botao onClick={() => {
        const ok = ['pontos_colocacao', 'pontos_medalha'].every(k => { const v: any = (f as any)[k]; if (typeof v !== 'string') return true; try { (f as any)[k] = JSON.parse(v); return true; } catch { return false; } });
        if (!ok) return toast('Pontuação: JSON inválido', 'erro'); salvar();
      }}>Salvar alterações</Botao></div>
      <Cartao><div className="flex justify-between items-center mb-3"><h2 className="font-bold">Edições dos jogos</h2><Botao variante="secundario" onClick={() => setNova(true)}>+ Nova edição</Botao></div>
        <Tabela colunas={['Edição', 'Início', 'Situação', '']}>{edicoes.map(e => <tr key={e.id}><td className="px-3 py-2 font-semibold">{e.nome} {e.edicao}</td><td className="px-3 py-2">{fData(e.data_inicio)}</td><td className="px-3 py-2">{e.ativo ? <Selo status="ativo" rotulo="Ativa" /> : e.finalizado ? <Selo status="desativado" rotulo="Finalizada" /> : ''}</td>
          <td className="px-3 py-2 text-right">{!e.ativo && <Botao variante="secundario" onClick={() => ativar(e.id)}>Tornar ativa</Botao>}{e.ativo && <Botao variante="secundario" onClick={async () => { await supabase.from('eventos').update({ finalizado: !e.finalizado }).eq('id', e.id); carregarEd(); }}>{e.finalizado ? 'Reabrir' : 'Marcar finalizada'}</Botao>}</td></tr>)}</Tabela>
        <p className="text-xs text-slate-500 mt-2">Edições anteriores ficam guardadas com todos os dados. Nada é apagado automaticamente.</p></Cartao>
      <NovaEdicao aberto={nova} fechar={() => { setNova(false); carregarEd(); }} />
    </div>
  );
}
function NovaEdicao({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  const toast = useToast(); const [nome, setNome] = useState(''), [ed, setEd] = useState('');
  return <Modal aberto={aberto} titulo="Nova edição" onFechar={fechar}><form className="grid gap-4" onSubmit={async e => {
    e.preventDefault(); const { error } = await supabase.from('eventos').insert({ nome, edicao: ed, ativo: false }); if (error) return toast(msgErro(error), 'erro'); toast('Edição criada. Use "Tornar ativa" quando for a hora.'); fechar();
  }}><Campo rotulo="Nome"><Entrada required value={nome} onChange={e => setNome(e.target.value)} /></Campo><Campo rotulo="Edição"><Entrada value={ed} onChange={e => setEd(e.target.value)} /></Campo><Botao>Criar</Botao></form></Modal>;
}

// ------------------------------------------------------------------ locais e documentos oficiais
export function Locais() {
  return <div><Titulo sobre="Cadastro">Locais e quadras</Titulo><Crud tabela="locais" titulo="Local" ordem={{ col: 'nome' }} campos={[
    { k: 'nome', rotulo: 'Nome', obrigatorio: true, lista: true }, { k: 'cidade', rotulo: 'Cidade', lista: true }, { k: 'endereco', rotulo: 'Endereço', largo: true },
    { k: 'quadras', rotulo: 'Quadras (separe por vírgula)', render: r => (r.quadras ?? []).join(', '), lista: true },
  ]} transformar={f => ({ ...f, quadras: typeof f.quadras === 'string' ? f.quadras.split(',').map((s: string) => s.trim()).filter(Boolean) : f.quadras ?? [] })} /></div>;
}
export function DocumentosOficiais() {
  const { evento } = useEvento();
  return <div><Titulo sobre="Área pública">Documentos oficiais</Titulo>{evento && <Crud tabela="documentos_oficiais" titulo="Documento" filtro={{ evento_id: evento.id }} ordem={{ col: 'ordem' }} padroes={{ publicado: true, ordem: 0 }} campos={[
    { k: 'categoria', rotulo: 'Categoria', tipo: 'select', obrigatorio: true, lista: true, opcoes: Object.fromEntries(['Regulamento geral', 'Regulamentos específicos', 'Programação', 'Resultados', 'Comunicados', 'Editais', 'Relatórios', 'Documentos oficiais'].map(x => [x, x])) },
    { k: 'titulo', rotulo: 'Título', obrigatorio: true, lista: true }, { k: 'descricao', rotulo: 'Descrição', tipo: 'textarea', largo: true },
    { k: 'arquivo_url', rotulo: 'Arquivo (PDF, JPG, PNG)', tipo: 'arquivo', largo: true }, { k: 'data_publicacao', rotulo: 'Data', tipo: 'data', lista: true },
    { k: 'ordem', rotulo: 'Ordem', tipo: 'numero' }, { k: 'publicado', rotulo: 'Publicado', tipo: 'bool', lista: true },
  ]} />}</div>;
}

// ------------------------------------------------------------------ histórico
export function Historico() {
  const [L, setL] = useState<any[] | null>(null), [t, setT] = useState(''), [ver, setVer] = useState<any>(null), [lim, setLim] = useState(100);
  useEffect(() => { let q = supabase.from('historico').select('*').order('em', { ascending: false }).limit(lim); if (t) q = q.eq('tabela', t); q.then(r => setL(r.data ?? [])); }, [t, lim]);
  const dif = (a: any, b: any) => Object.keys({ ...(a ?? {}), ...(b ?? {}) }).filter(k => JSON.stringify(a?.[k]) !== JSON.stringify(b?.[k]));
  return (
    <div><Titulo sobre="Auditoria">Histórico de alterações</Titulo>
      <Selecao value={t} onChange={e => setT(e.target.value)} className="max-w-xs mb-3"><option value="">Todas as áreas</option>{['eventos', 'perfis', 'instituicoes', 'modalidades', 'equipes', 'atletas', 'inscricoes', 'documentos', 'competicoes', 'partidas', 'provas', 'resultados_prova', 'classificacoes', 'documentos_oficiais'].map(x => <option key={x}>{x}</option>)}</Selecao>
      {!L ? <Carregando /> : <Tabela colunas={['Quando', 'Quem', 'Área', 'Ação', 'Campos alterados', '']}>{L.map(h => (
        <tr key={h.id}><td className="px-3 py-2 whitespace-nowrap">{fDataHora(h.em)}</td><td className="px-3 py-2">{h.usuario_nome ?? 'sistema'}</td><td className="px-3 py-2">{h.tabela}</td><td className="px-3 py-2">{h.operacao}</td>
          <td className="px-3 py-2 text-xs">{h.operacao === 'UPDATE' ? dif(h.antes, h.depois).join(', ') : ''}</td><td className="px-3 py-2"><Botao variante="fantasma" onClick={() => setVer(h)}>Ver</Botao></td></tr>))}</Tabela>}
      {L && L.length === lim && <Botao variante="secundario" className="mt-3" onClick={() => setLim(lim + 200)}>Carregar mais</Botao>}
      <Modal aberto={!!ver} titulo="Detalhe da alteração" onFechar={() => setVer(null)} largo>{ver && <div className="grid md:grid-cols-2 gap-3 text-xs"><div><b>Antes</b><pre className="bg-slate-50 p-2 rounded overflow-auto max-h-96">{JSON.stringify(ver.antes, null, 2)}</pre></div><div><b>Depois</b><pre className="bg-slate-50 p-2 rounded overflow-auto max-h-96">{JSON.stringify(ver.depois, null, 2)}</pre></div></div>}</Modal>
    </div>
  );
}

// ------------------------------------------------------------------ relatórios
export function Relatorios() {
  const { evento } = useEvento(); const toast = useToast();
  if (!evento) return <Vazio>Sem evento ativo.</Vazio>;
  const cor = evento.cor_primaria, nome = `${evento.nome} ${evento.edicao ?? ''}`;
  const R: [string, () => Promise<void>][] = [
    ['Atletas inscritos', async () => { const { data } = await supabase.from('atletas').select('nome, nome_esportivo, data_nascimento, matricula, numero_inscricao, status, instituicoes(sigla)').eq('evento_id', evento.id).order('nome');
      relatorioPDF('Atletas inscritos', nome, cor, ['Nome', 'Instituição', 'Nascimento', 'Matrícula', 'Nº', 'Situação'], (data ?? []).map((a: any) => [a.nome, a.instituicoes?.sigla, fData(a.data_nascimento), a.matricula, a.numero_inscricao, STATUS_INSCRICAO[a.status]]), true); }],
    ['Equipes inscritas', async () => { const { data } = await supabase.from('equipes').select('nome, naipe, tecnico, status, instituicoes(sigla), modalidades(nome)').eq('evento_id', evento.id).order('nome');
      relatorioPDF('Equipes inscritas', nome, cor, ['Equipe', 'Instituição', 'Modalidade', 'Naipe', 'Técnico', 'Situação'], (data ?? []).map((e: any) => [e.nome, e.instituicoes?.sigla, e.modalidades?.nome, rotNaipe(e.naipe), e.tecnico, STATUS_INSCRICAO[e.status]])); }],
    ['Pendências de documentos', async () => { const { data } = await supabase.from('documentos').select('titulo, status, justificativa, instituicoes(sigla)').eq('evento_id', evento.id).neq('status', 'aprovado').order('status');
      relatorioPDF('Pendências de documentos', nome, cor, ['Instituição', 'Documento', 'Situação', 'Justificativa'], (data ?? []).map((d: any) => [d.instituicoes?.sigla, d.titulo, STATUS_DOC[d.status], d.justificativa ?? ''])); }],
    ['Programação geral', async () => { const { data } = await supabase.from('partidas').select('data, hora, quadra, status, rotulo_a, rotulo_b, a:equipes!partidas_equipe_a_id_fkey(nome), b:equipes!partidas_equipe_b_id_fkey(nome), competicoes(nome, modalidades(nome)), locais(nome)').order('data').order('hora');
      relatorioPDF('Programação geral', nome, cor, ['Data', 'Hora', 'Modalidade', 'Confronto', 'Local', 'Situação'], (data ?? []).map((p: any) => [fData(p.data), fHora(p.hora), `${p.competicoes?.modalidades?.nome} · ${p.competicoes?.nome}`, `${p.a?.nome ?? p.rotulo_a ?? '?'} x ${p.b?.nome ?? p.rotulo_b ?? '?'}`, `${p.locais?.nome ?? ''} ${p.quadra ?? ''}`, STATUS_PARTIDA[p.status]]), true); }],
    ['Resultados', async () => { const { data } = await supabase.from('partidas').select('data, placar_a, placar_b, a:equipes!partidas_equipe_a_id_fkey(nome), b:equipes!partidas_equipe_b_id_fkey(nome), competicoes(nome, modalidades(nome)), fases(nome)').in('status', ['finalizada', 'validada', 'wo']).order('data');
      relatorioPDF('Resultados', nome, cor, ['Data', 'Modalidade', 'Fase', 'Resultado'], (data ?? []).map((p: any) => [fData(p.data), `${p.competicoes?.modalidades?.nome} · ${p.competicoes?.nome}`, p.fases?.nome ?? '', `${p.a?.nome} ${p.placar_a} x ${p.placar_b} ${p.b?.nome}`])); }],
  ];
  return <div><Titulo sobre="PDF">Relatórios</Titulo><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{R.map(([t, fn]) => <Cartao key={t}><div className="font-bold mb-3">{t}</div><Botao onClick={() => fn().catch(e => toast(msgErro(e), 'erro'))}>Gerar PDF</Botao></Cartao>)}</div></div>;
}

// ------------------------------------------------------------------ acessos dos atletas (login por CPF)
export function AcessosAtletas() {
  const { evento } = useEvento(); const toast = useToast(), confirmar = useConfirmar();
  const [L, setL] = useState<any[] | null>(null), [q, setQ] = useState('');
  const carregar = async () => {
    if (!evento) return;
    const [{ data: at }, { data: pf }] = await Promise.all([
      supabase.from('atletas').select('id, nome, documento, status, instituicoes(sigla)').eq('evento_id', evento.id).order('nome'),
      supabase.from('perfis').select('id, atleta_id, status, troca_senha').eq('papel', 'atleta'),
    ]);
    setL((at ?? []).map((a: any) => ({ ...a, conta: (pf ?? []).find((p: any) => p.atleta_id === a.id) })));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar(); }, [evento]);
  const rodar = async (body: any, msg: string, pergunta?: string) => {
    if (pergunta && !(await confirmar(pergunta))) return;
    try { await gerenciarUsuarios(body); toast(msg); carregar(); } catch (e) { toast(msgErro(e), 'erro'); }
  };
  const cpfOk = (d?: string) => (d ?? '').replace(/\D/g, '').length === 11;
  const lista = (L ?? []).filter(a => !q || `${a.nome} ${a.instituicoes?.sigla}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div><Titulo sobre="Login por CPF">Acessos dos atletas</Titulo>
      <p className="text-sm text-slate-600 mb-4">O atleta entra com o CPF cadastrado. No primeiro acesso a senha é o próprio CPF e o sistema obriga a criar uma senha nova antes de mostrar qualquer dado.</p>
      <Entrada placeholder="Buscar atleta…" value={q} onChange={e => setQ(e.target.value)} className="max-w-xs mb-3" />
      {!L ? <Carregando /> : <Tabela colunas={['Atleta', 'Instituição', 'CPF', 'Acesso', '']}>{lista.map(a => (
        <tr key={a.id}><td className="px-3 py-2 font-semibold">{a.nome}</td><td className="px-3 py-2">{a.instituicoes?.sigla}</td><td className="px-3 py-2">{cpfOk(a.documento) ? '•••.' + a.documento.replace(/\D/g, '').slice(3, 6) + '.•••-••' : <span className="text-red-700">sem CPF válido</span>}</td>
          <td className="px-3 py-2">{!a.conta ? '—' : a.conta.troca_senha ? <Selo status="pendente" rotulo="Aguardando 1º acesso" /> : <Selo status={a.conta.status} rotulo={a.conta.status === 'ativo' ? 'Ativo' : a.conta.status} />}</td>
          <td className="px-3 py-2"><div className="flex gap-1 justify-end flex-wrap">
            {!a.conta ? <Botao disabled={!cpfOk(a.documento)} onClick={() => rodar({ acao: 'criar_atleta', atleta_id: a.id }, 'Acesso criado: login e senha inicial = CPF')}>Criar acesso</Botao> : <>
              <Botao variante="secundario" onClick={() => rodar({ acao: 'redefinir_senha', id: a.conta.id }, 'Senha voltou a ser o CPF', `Redefinir a senha de ${a.nome}? Volta a ser o CPF, com troca obrigatória.`)}>Redefinir senha</Botao>
              {a.conta.status === 'ativo' ? <Botao variante="secundario" onClick={() => rodar({ acao: 'status', id: a.conta.id, status: 'bloqueado' }, 'Acesso bloqueado', `Bloquear o acesso de ${a.nome}?`)}>Bloquear</Botao>
                : <Botao variante="secundario" onClick={() => rodar({ acao: 'status', id: a.conta.id, status: 'ativo' }, 'Acesso reativado')}>Reativar</Botao>}
              <Botao variante="perigo" onClick={() => rodar({ acao: 'excluir', id: a.conta.id }, 'Acesso excluído', `Excluir o acesso de ${a.nome}? A ficha do atleta continua.`)}>Excluir acesso</Botao></>}
          </div></td></tr>))}</Tabela>}
    </div>
  );
}
