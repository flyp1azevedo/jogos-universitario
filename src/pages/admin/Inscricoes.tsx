import { useEffect, useState } from 'react';
import { supabase, msgErro } from '../../lib/supabase';
import { useEvento, inscricoesAbertas } from '../../lib/evento';
import { useAuth, eAdmin, podeModalidade, pode } from '../../lib/auth';
import { NAIPES, rotNaipe, STATUS_DOC, STATUS_INSCRICAO, enviarArquivo, urlAssinada, fDataHora, TIPOS_ACEITOS } from '../../lib/util';
import { FORMATOS } from '../../lib/competicao';
import { fichaAtletaPDF } from '../../lib/pdf';
import { useLista } from '../../lib/dados';
import { Crud, type CampoDef } from '../../components/Crud';
import { FotoUpload } from '../../components/Arquivos';
import { Botao, Campo, Carregando, Cartao, Entrada, Modal, Selecao, Selo, Tabela, Texto, Titulo, Vazio, useConfirmar, useToast } from '../../components/ui';

const opNaipe = NAIPES;
const opStatus = STATUS_INSCRICAO;

// ------------------------------------------------------------------ modalidades
export function Modalidades() {
  const { perfil } = useAuth(); const [cats, setCats] = useState<any>(null);
  const admin = eAdmin(perfil);
  return (<div><Titulo sobre="Cadastro dinâmico">Modalidades</Titulo>
    <Crud tabela="modalidades" titulo="Modalidade" ordem={{ col: 'ordem' }} podeCriar={admin} podeExcluir={admin} podeEditar={r => podeModalidade(perfil, r.id)}
      padroes={{ ativo: true, tipo: 'coletiva', naipes: ['masculino', 'feminino'], formato_padrao: 'fase_grupos', regras: { pontos: { v: 3, e: 1, d: 0 } }, ordem: 0 }}
      campos={[
        { k: 'foto_url', rotulo: 'Fotografia', tipo: 'foto', proporcao: 16 / 9, fotoPasta: () => 'modalidades', lista: true },
        { k: 'icone', rotulo: 'Ícone (emoji)', lista: true }, { k: 'nome', rotulo: 'Nome', obrigatorio: true, lista: true },
        { k: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: { coletiva: 'Coletiva', individual: 'Individual' }, lista: true },
        { k: 'naipes', rotulo: 'Naipes', tipo: 'multiselect', opcoes: opNaipe, render: r => (r.naipes ?? []).map(rotNaipe).join(', '), lista: true },
        { k: 'formato_padrao', rotulo: 'Formato de disputa padrão', tipo: 'select', opcoes: FORMATOS },
        { k: 'atletas_min', rotulo: 'Atletas por equipe (mín.)', tipo: 'numero' }, { k: 'atletas_max', rotulo: 'Atletas por equipe (máx.)', tipo: 'numero' },
        { k: 'equipes_max', rotulo: 'Máximo de equipes', tipo: 'numero' }, { k: 'ordem', rotulo: 'Ordem no site', tipo: 'numero' },
        { k: 'descricao', rotulo: 'Descrição', tipo: 'textarea', largo: true }, { k: 'regulamento', rotulo: 'Regulamento específico (texto)', tipo: 'textarea', largo: true },
        { k: 'regulamento_url', rotulo: 'Regulamento (arquivo)', tipo: 'arquivo', largo: true },
        { k: 'regras', rotulo: 'Regras de pontuação (JSON)', tipo: 'json', largo: true, ajuda: 'Ex.: {"pontos":{"v":3,"e":1,"d":0},"sets":true,"periodos":4,"unidade":"s","maior_melhor":false}' },
        { k: 'ativo', rotulo: 'Ativa', tipo: 'bool', lista: true },
      ]}
      acoes={r => <Botao variante="secundario" onClick={() => setCats(r)}>Categorias</Botao>} />
    <Modal aberto={!!cats} titulo={`Categorias · ${cats?.nome ?? ''}`} onFechar={() => setCats(null)} largo>
      {cats && <Crud tabela="categorias" titulo="Categoria" filtro={{ modalidade_id: cats.id }} ordem={{ col: 'nome' }} padroes={{ ativo: true }} podeCriar={podeModalidade(perfil, cats.id)}
        campos={[{ k: 'nome', rotulo: 'Nome (ex.: Livre, Sub-23)', obrigatorio: true, lista: true }, { k: 'naipe', rotulo: 'Naipe da modalidade', tipo: 'sugestao', opcoes: opNaipe, obrigatorio: true, lista: true }, { k: 'ativo', rotulo: 'Ativa', tipo: 'bool', lista: true }]} />}
    </Modal>
  </div>);
}

// ------------------------------------------------------------------ equipes (admin e responsável)
export function Equipes({ rep }: { rep?: boolean }) {
  const { evento } = useEvento(); const { perfil } = useAuth(); const [ver, setVer] = useState<any>(null);
  const [mod, setMod] = useState('');
  if (!evento) return <Vazio>Sem evento ativo.</Vazio>;
  const inst = rep ? perfil?.instituicao_id : undefined;
  const aberto = inscricoesAbertas(evento);
  const filtro: any = { evento_id: evento.id, ...(inst ? { instituicao_id: inst } : {}), ...(mod ? { modalidade_id: mod } : {}) };
  const limiteMods = rep && perfil?.modalidades_autorizadas?.length ? perfil.modalidades_autorizadas : null;
  const campos: CampoDef[] = [
    { k: 'foto_url', rotulo: 'Fotografia oficial da equipe', tipo: 'foto', proporcao: 4 / 3, fotoPasta: f => f.instituicao_id ?? inst ?? 'geral', lista: true, largo: true },
    { k: 'nome', rotulo: 'Nome da equipe', obrigatorio: true, lista: true },
    ...(rep ? [] : [{ k: 'instituicao_id', rotulo: 'Instituição', tipo: 'ref' as const, ref: { tabela: 'instituicoes', rotulo: 'sigla' }, obrigatorio: true, lista: true }]),
    { k: 'modalidade_id', rotulo: 'Modalidade', tipo: 'ref', ref: { tabela: 'modalidades', rotulo: 'nome', filtro: { ativo: true, tipo: 'coletiva' } }, obrigatorio: true, lista: true },
    { k: 'naipe', rotulo: 'Naipe da modalidade', tipo: 'sugestao', opcoes: opNaipe, obrigatorio: true, lista: true },
    { k: 'categoria_id', rotulo: 'Categoria', tipo: 'ref', ref: { tabela: 'categorias', rotulo: 'nome' } },
    { k: 'tecnico', rotulo: 'Técnico ou responsável' }, { k: 'capitao', rotulo: 'Capitão' },
    ...(rep ? [{ k: 'status', rotulo: 'Situação', lista: true, render: (r: any) => <Selo status={r.status} rotulo={opStatus[r.status]} />, oculto: () => true } as CampoDef]
      : [{ k: 'status', rotulo: 'Situação da inscrição', tipo: 'select' as const, opcoes: opStatus, lista: true, render: (r: any) => <Selo status={r.status} rotulo={opStatus[r.status]} /> },
        { k: 'observacao_admin', rotulo: 'Observação para o responsável', tipo: 'textarea' as const, largo: true }]),
  ];
  return (<div>
    <Titulo sobre={rep ? 'Minha instituição' : 'Inscrições'}>Equipes</Titulo>
    {rep && !aberto && <p className="mb-3 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm">Inscrições encerradas. Só equipes marcadas como "necessita correção" podem ser alteradas.</p>}
    {rep && limiteMods && <p className="mb-3 text-sm text-slate-600">Você gerencia apenas as modalidades liberadas pelo administrador.</p>}
    <Crud tabela="equipes" titulo="Equipe" filtro={filtro} ordem={{ col: 'nome' }}
      select="*, modalidades(nome), instituicoes(sigla)" busca={['nome', 'instituicoes.sigla', 'modalidades.nome']}
      topo={<FiltroModalidade valor={mod} onChange={setMod} somente={limiteMods} />}
      campos={campos} padroes={{ status: rep ? 'enviada' : 'aprovada', ...(inst ? { instituicao_id: inst } : {}) }}
      transformar={f => (rep ? { ...f, status: 'enviada', instituicao_id: inst } : f)}
      podeCriar={!rep || aberto}
      podeEditar={r => (rep ? aberto || r.status === 'necessita_correcao' : podeModalidade(perfil, r.modalidade_id) || eAdmin(perfil))}
      podeExcluir={r => (rep ? aberto && ['rascunho', 'enviada'].includes(r.status) : eAdmin(perfil))}
      acoes={r => <Botao variante="secundario" onClick={() => setVer(r)}>Atletas</Botao>} maxMb={evento.tamanho_max_arquivo_mb} />
    <Modal aberto={!!ver} titulo={`Atletas · ${ver?.nome ?? ''}`} onFechar={() => setVer(null)} largo>{ver && <AtletasDaEquipe equipe={ver} editar={rep ? aberto : true} />}</Modal>
  </div>);
}
function FiltroModalidade({ valor, onChange, somente }: { valor: string; onChange: (v: string) => void; somente?: string[] | null }) {
  const L = useLista('modalidades', 'id, nome', { ativo: true }, 'ordem');
  return <Selecao value={valor} onChange={e => onChange(e.target.value)} className="max-w-[220px]" aria-label="Modalidade"><option value="">Todas as modalidades</option>{(L ?? []).filter((m: any) => !somente || somente.includes(m.id)).map((m: any) => <option key={m.id} value={m.id}>{m.nome}</option>)}</Selecao>;
}

/** Lista nominal da equipe: inscreve atletas da mesma instituição. */
function AtletasDaEquipe({ equipe, editar }: { equipe: any; editar: boolean }) {
  const toast = useToast(); const [ins, setIns] = useState<any[] | null>(null); const [sel, setSel] = useState('');
  const atletas = useLista('atletas', 'id, nome', { instituicao_id: equipe.instituicao_id, evento_id: equipe.evento_id }, 'nome');
  const carregar = () => supabase.from('inscricoes').select('id, atleta_id, atletas(nome, foto_url)').eq('equipe_id', equipe.id).then(r => setIns(r.data ?? []));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar(); }, [equipe.id]);
  const add = async () => {
    if (!sel) return;
    const { error } = await supabase.from('inscricoes').insert({ atleta_id: sel, equipe_id: equipe.id, modalidade_id: equipe.modalidade_id, categoria_id: equipe.categoria_id, status: 'enviada' });
    if (error) return toast(msgErro(error), 'erro'); setSel(''); carregar();
  };
  const rem = async (id: string) => { const { error } = await supabase.from('inscricoes').delete().eq('id', id); if (error) return toast(msgErro(error), 'erro'); carregar(); };
  if (!ins) return <Carregando />;
  return (<div>
    {editar && <div className="flex gap-2 mb-3"><Selecao value={sel} onChange={e => setSel(e.target.value)}><option value="">Escolha um atleta da instituição…</option>{(atletas ?? []).filter((a: any) => !ins.some(i => i.atleta_id === a.id)).map((a: any) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Selecao><Botao onClick={add}>Incluir</Botao></div>}
    {!ins.length ? <Vazio>Nenhum atleta nesta equipe.</Vazio> : <div className="grid gap-2">{ins.map(i => (
      <div key={i.id} className="flex items-center gap-3 rounded-lg border p-2">{i.atletas?.foto_url ? <img src={i.atletas.foto_url} alt="" className="w-9 h-12 object-cover rounded" /> : <span className="w-9 h-12 rounded bg-slate-100" />}<span className="flex-1 font-semibold">{i.atletas?.nome}</span>{editar && <Botao variante="perigo" onClick={() => rem(i.id)}>Remover</Botao>}</div>))}</div>}
    <p className="text-xs text-slate-500 mt-3">{ins.length} atleta(s){equipe.modalidades?.nome ? ` · ${equipe.modalidades.nome}` : ''}</p>
  </div>);
}

// ------------------------------------------------------------------ atletas (admin e responsável)
export function Atletas({ rep }: { rep?: boolean }) {
  const { evento } = useEvento(); const { perfil } = useAuth(); const toast = useToast(); const [ins, setIns] = useState<any>(null); const [inst, setInst] = useState('');
  if (!evento) return <Vazio>Sem evento ativo.</Vazio>;
  const minha = rep ? perfil?.instituicao_id : undefined;
  const aberto = inscricoesAbertas(evento);
  const filtro: any = { evento_id: evento.id, ...(minha ? { instituicao_id: minha } : inst ? { instituicao_id: inst } : {}) };
  const ficha = async (a: any) => {
    const [{ data: i }, { data: d }] = await Promise.all([
      supabase.from('inscricoes').select('status, modalidades(nome), categorias(nome), equipes(nome)').eq('atleta_id', a.id),
      supabase.from('documentos').select('titulo, status').eq('atleta_id', a.id),
    ]);
    await fichaAtletaPDF(a, (i ?? []).map((x: any) => ({ modalidade: x.modalidades?.nome ?? '', categoria: x.categorias?.nome ?? '', equipe: x.equipes?.nome ?? 'Individual', status: STATUS_INSCRICAO[x.status] })),
      (d ?? []).map((x: any) => ({ titulo: x.titulo, status: STATUS_DOC[x.status] })), `${evento.nome} ${evento.edicao ?? ''}`, evento.cor_primaria).catch(e => toast(msgErro(e), 'erro'));
  };
  return (<div>
    <Titulo sobre={rep ? 'Minha instituição' : 'Inscrições'}>Atletas</Titulo>
    {rep && !aberto && <p className="mb-3 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm">Inscrições encerradas. Só atletas marcados como "necessita correção" podem ser alterados.</p>}
    <Crud tabela="atletas" titulo="Atleta" filtro={filtro} ordem={{ col: 'nome' }} select="*, instituicoes(sigla, nome)" busca={['nome', 'nome_esportivo', 'matricula', 'instituicoes.sigla']}
      topo={!rep && <FiltroInstituicao valor={inst} onChange={setInst} />}
      padroes={{ status: rep ? 'enviada' : 'aprovada', ...(minha ? { instituicao_id: minha } : {}) }}
      transformar={f => (rep ? { ...f, status: 'enviada', instituicao_id: minha } : f)}
      podeCriar={!rep || aberto}
      podeEditar={r => (rep ? aberto || r.status === 'necessita_correcao' : true)}
      podeExcluir={r => (rep ? aberto && ['rascunho', 'enviada'].includes(r.status) : eAdmin(perfil))}
      maxMb={evento.tamanho_max_arquivo_mb}
      campos={[
        { k: 'foto_url', rotulo: 'Foto do rosto (3×4)', tipo: 'foto', proporcao: 3 / 4, fotoPasta: f => `${f.instituicao_id ?? minha ?? 'geral'}/atletas`, lista: true, largo: true },
        { k: 'nome', rotulo: 'Nome completo', obrigatorio: true, lista: true }, { k: 'nome_esportivo', rotulo: 'Nome esportivo' },
        ...(rep ? [] : [{ k: 'instituicao_id', rotulo: 'Instituição', tipo: 'ref' as const, ref: { tabela: 'instituicoes', rotulo: 'sigla' }, obrigatorio: true, lista: true }]),
        { k: 'data_nascimento', rotulo: 'Data de nascimento', tipo: 'data' }, { k: 'documento', rotulo: 'CPF', ajuda: 'Usado também como login do atleta.', obrigatorio: true },
        { k: 'matricula', rotulo: 'Número de matrícula', lista: true }, { k: 'naipe', rotulo: 'Naipe da modalidade', tipo: 'sugestao', opcoes: opNaipe },
        { k: 'numero_inscricao', rotulo: 'Número de inscrição', bloqueado: () => !!rep },
        ...(rep ? [{ k: 'status', rotulo: 'Situação', lista: true, oculto: () => true, render: (r: any) => <Selo status={r.status} rotulo={opStatus[r.status]} /> } as CampoDef]
          : [{ k: 'status', rotulo: 'Situação da inscrição', tipo: 'select' as const, opcoes: opStatus, lista: true, render: (r: any) => <Selo status={r.status} rotulo={opStatus[r.status]} /> },
            { k: 'observacao_admin', rotulo: 'Observação para o responsável', tipo: 'textarea' as const, largo: true }]),
      ]}
      acoes={r => <><Botao variante="secundario" onClick={() => setIns(r)}>Modalidades</Botao><Botao variante="secundario" onClick={() => ficha(r)}>Ficha PDF</Botao></>} />
    <Modal aberto={!!ins} titulo={`Modalidades · ${ins?.nome ?? ''}`} onFechar={() => setIns(null)} largo>{ins && <ModalidadesDoAtleta atleta={ins} editar={!rep || aberto} rep={!!rep} />}</Modal>
    {!rep && pode(perfil, 'gerenciar_inscricoes') && <p className="text-xs text-slate-500 mt-3">Dica: mude a "Situação da inscrição" para Aprovada para o atleta aparecer no site público.</p>}
  </div>);
}
function FiltroInstituicao({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  const L = useLista('instituicoes', 'id, sigla', { ativo: true }, 'sigla');
  return <Selecao value={valor} onChange={e => onChange(e.target.value)} className="max-w-[200px]" aria-label="Instituição"><option value="">Todas as instituições</option>{(L ?? []).map((i: any) => <option key={i.id} value={i.id}>{i.sigla}</option>)}</Selecao>;
}
/** Inscrição do atleta em modalidades individuais (ou coletivas sem equipe definida). */
function ModalidadesDoAtleta({ atleta, editar, rep }: { atleta: any; editar: boolean; rep: boolean }) {
  const toast = useToast(); const { perfil } = useAuth(); const [L, setL] = useState<any[] | null>(null); const [m, setM] = useState(''), [c, setC] = useState('');
  const mods = useLista('modalidades', 'id, nome, tipo', { ativo: true }, 'ordem');
  const cats = useLista('categorias', 'id, nome, naipe', m ? { modalidade_id: m } : { modalidade_id: '00000000-0000-0000-0000-000000000000' }, 'nome');
  const carregar = () => supabase.from('inscricoes').select('id, status, modalidades(nome), categorias(nome, naipe), equipes(nome)').eq('atleta_id', atleta.id).then(r => setL(r.data ?? []));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar(); }, [atleta.id]);
  const limite = rep && perfil?.modalidades_autorizadas?.length ? perfil.modalidades_autorizadas : null;
  return (<div>
    {editar && <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2 mb-3">
      <Selecao value={m} onChange={e => { setM(e.target.value); setC(''); }}><option value="">Modalidade…</option>{(mods ?? []).filter((x: any) => !limite || limite.includes(x.id)).map((x: any) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao>
      <Selecao value={c} onChange={e => setC(e.target.value)}><option value="">Categoria…</option>{(cats ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.nome} · {rotNaipe(x.naipe)}</option>)}</Selecao>
      <Botao onClick={async () => { if (!m) return; const { error } = await supabase.from('inscricoes').insert({ atleta_id: atleta.id, modalidade_id: m, categoria_id: c || null, status: 'enviada' }); if (error) return toast(msgErro(error), 'erro'); carregar(); }}>Inscrever</Botao></div>}
    {!L ? <Carregando /> : !L.length ? <Vazio>Sem inscrições.</Vazio> : <Tabela colunas={['Modalidade', 'Categoria', 'Equipe', 'Situação', '']}>{L.map(i => <tr key={i.id}><td className="px-3 py-2">{i.modalidades?.nome}</td><td className="px-3 py-2">{i.categorias ? `${i.categorias.nome} · ${rotNaipe(i.categorias.naipe)}` : ''}</td><td className="px-3 py-2">{i.equipes?.nome ?? 'Individual'}</td><td className="px-3 py-2"><Selo status={i.status} rotulo={STATUS_INSCRICAO[i.status]} /></td>
      <td className="px-3 py-2 text-right">{editar && <Botao variante="perigo" onClick={async () => { const { error } = await supabase.from('inscricoes').delete().eq('id', i.id); if (error) return toast(msgErro(error), 'erro'); carregar(); }}>Remover</Botao>}</td></tr>)}</Tabela>}
  </div>);
}

// ------------------------------------------------------------------ documentação
interface Exigido { chave: string; alvo: 'atleta' | 'equipe' | 'instituicao'; tipo: any; instituicao_id: string; atleta_id?: string; equipe_id?: string; nome: string; doc?: any }

/** Cruza tipos obrigatórios com instituições/equipes/atletas e documentos enviados. */
export async function calcularExigidos(eventoId: string, instituicaoId?: string): Promise<Exigido[]> {
  const f = (q: any) => (instituicaoId ? q.eq('instituicao_id', instituicaoId) : q);
  const [{ data: tipos }, { data: insts }, { data: eqs }, { data: ats }, { data: docs }] = await Promise.all([
    supabase.from('tipos_documento').select('*').eq('ativo', true).eq('obrigatorio', true),
    instituicaoId ? supabase.from('instituicoes').select('id, sigla, nome').eq('id', instituicaoId) : supabase.from('instituicoes').select('id, sigla, nome').eq('ativo', true),
    f(supabase.from('equipes').select('id, nome, instituicao_id').eq('evento_id', eventoId)),
    f(supabase.from('atletas').select('id, nome, instituicao_id').eq('evento_id', eventoId)),
    f(supabase.from('documentos').select('*').eq('evento_id', eventoId)),
  ]);
  const out: Exigido[] = [];
  const achar = (t: any, k: string, id: string) => (docs ?? []).find((d: any) => d.tipo_id === t.id && d[k] === id);
  for (const t of tipos ?? []) {
    if (t.alvo === 'instituicao') for (const i of insts ?? []) out.push({ chave: `${t.id}:${i.id}`, alvo: 'instituicao', tipo: t, instituicao_id: i.id, nome: i.sigla, doc: (docs ?? []).find((d: any) => d.tipo_id === t.id && d.alvo === 'instituicao' && d.instituicao_id === i.id) });
    if (t.alvo === 'equipe') for (const e of eqs ?? []) out.push({ chave: `${t.id}:${e.id}`, alvo: 'equipe', tipo: t, instituicao_id: e.instituicao_id, equipe_id: e.id, nome: e.nome, doc: achar(t, 'equipe_id', e.id) });
    if (t.alvo === 'atleta') for (const a of ats ?? []) out.push({ chave: `${t.id}:${a.id}`, alvo: 'atleta', tipo: t, instituicao_id: a.instituicao_id, atleta_id: a.id, nome: a.nome, doc: achar(t, 'atleta_id', a.id) });
  }
  return out;
}

export function Documentacao() {
  const { evento } = useEvento(); const toast = useToast();
  const [aba, setAba] = useState<'analise' | 'pendencias' | 'tipos'>('analise');
  const [L, setL] = useState<any[] | null>(null), [st, setSt] = useState('enviado'), [an, setAn] = useState<any>(null), [just, setJust] = useState('');
  const [pend, setPend] = useState<Exigido[] | null>(null); const insts = useLista('instituicoes', 'id, sigla', undefined, 'sigla');
  const carregar = () => { if (!evento) return; let q = supabase.from('documentos').select('*, instituicoes(sigla), atletas(nome), equipes(nome)').eq('evento_id', evento.id).order('enviado_em', { ascending: false }); if (st) q = q.eq('status', st); q.then(r => setL(r.data ?? [])); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar(); }, [evento, st]);
  useEffect(() => { if (aba === 'pendencias' && evento) calcularExigidos(evento.id).then(x => setPend(x.filter(e => !e.doc || e.doc.status !== 'aprovado'))); }, [aba, evento]);
  if (!evento) return <Vazio>Sem evento ativo.</Vazio>;
  const decidir = async (status: string) => {
    if (status !== 'aprovado' && !just.trim()) return toast('Escreva a justificativa para o responsável.', 'erro');
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from('documentos').update({ status, justificativa: just || null, analisado_por: u.user?.id, analisado_em: new Date().toISOString() }).eq('id', an.id);
    if (error) return toast(msgErro(error), 'erro'); toast('Análise registrada. O responsável foi notificado.'); setAn(null); setJust(''); carregar();
  };
  const abrir = async (d: any) => { try { window.open(await urlAssinada(d.arquivo_path), '_blank', 'noopener'); } catch (e) { toast(msgErro(e), 'erro'); } };
  const sigla = (id: string) => (insts ?? []).find((i: any) => i.id === id)?.sigla;
  return (<div>
    <Titulo sobre="Documentação e inscrições">Documentos enviados</Titulo>
    <div className="flex gap-2 mb-4 flex-wrap">{([['analise', 'Análise'], ['pendencias', 'Pendências'], ['tipos', 'Documentos exigidos']] as const).map(([k, r]) => <Botao key={k} variante={aba === k ? 'primario' : 'secundario'} onClick={() => setAba(k)}>{r}</Botao>)}</div>
    {aba === 'analise' && <>
      <Selecao value={st} onChange={e => setSt(e.target.value)} className="max-w-xs mb-3"><option value="">Todos</option>{Object.entries(STATUS_DOC).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</Selecao>
      {!L ? <Carregando /> : !L.length ? <Vazio>Nenhum documento nesta situação.</Vazio> : <Tabela colunas={['Instituição', 'Documento', 'De', 'Enviado em', 'Situação', '']}>{L.map(d => (
        <tr key={d.id}><td className="px-3 py-2 font-semibold">{d.instituicoes?.sigla}</td><td className="px-3 py-2">{d.titulo}</td><td className="px-3 py-2">{d.atletas?.nome ?? d.equipes?.nome ?? 'Instituição'}</td><td className="px-3 py-2 whitespace-nowrap">{fDataHora(d.enviado_em)}</td><td className="px-3 py-2"><Selo status={d.status} rotulo={STATUS_DOC[d.status]} /></td>
          <td className="px-3 py-2"><div className="flex gap-1 justify-end">{d.arquivo_path && <Botao variante="secundario" onClick={() => abrir(d)}>Ver / baixar</Botao>}<Botao onClick={() => { setAn(d); setJust(d.justificativa ?? ''); }}>Analisar</Botao></div></td></tr>))}</Tabela>}
    </>}
    {aba === 'pendencias' && (!pend ? <Carregando /> : !pend.length ? <Vazio>Nenhuma pendência. 🎉</Vazio> :
      <Tabela colunas={['Instituição', 'Documento exigido', 'Referente a', 'Situação']}>{pend.map(p => <tr key={p.chave}><td className="px-3 py-2 font-semibold">{sigla(p.instituicao_id)}</td><td className="px-3 py-2">{p.tipo.nome}</td><td className="px-3 py-2">{p.nome}</td><td className="px-3 py-2"><Selo status={p.doc?.status ?? 'pendente_envio'} rotulo={STATUS_DOC[p.doc?.status ?? 'pendente_envio']} /></td></tr>)}</Tabela>)}
    {aba === 'tipos' && <Crud tabela="tipos_documento" titulo="Documento exigido" ordem={{ col: 'nome' }} padroes={{ obrigatorio: true, ativo: true }} campos={[
      { k: 'nome', rotulo: 'Nome', obrigatorio: true, lista: true }, { k: 'alvo', rotulo: 'Exigido de', tipo: 'select', opcoes: { atleta: 'Cada atleta', equipe: 'Cada equipe', instituicao: 'Cada instituição' }, obrigatorio: true, lista: true },
      { k: 'obrigatorio', rotulo: 'Obrigatório', tipo: 'bool', lista: true }, { k: 'ativo', rotulo: 'Ativo', tipo: 'bool', lista: true }, { k: 'descricao', rotulo: 'Orientação', tipo: 'textarea', largo: true }]} />}
    <Modal aberto={!!an} titulo={`Analisar · ${an?.titulo ?? ''}`} onFechar={() => setAn(null)}>
      {an && <div className="grid gap-4">
        <div className="text-sm">{an.instituicoes?.sigla} · {an.atletas?.nome ?? an.equipes?.nome ?? 'Instituição'} · enviado em {fDataHora(an.enviado_em)}</div>
        {an.arquivo_path && <Botao variante="secundario" onClick={() => abrir(an)}>Abrir arquivo</Botao>}
        <Campo rotulo="Justificativa (obrigatória para rejeitar ou pedir correção)"><Texto value={just} onChange={e => setJust(e.target.value)} /></Campo>
        <div className="flex gap-2 flex-wrap justify-end"><Botao variante="secundario" onClick={() => decidir('em_analise')}>Marcar em análise</Botao><Botao variante="secundario" onClick={() => decidir('necessita_correcao')}>Solicitar correção</Botao><Botao variante="perigo" onClick={() => decidir('rejeitado')}>Rejeitar</Botao><Botao onClick={() => decidir('aprovado')}>Aprovar</Botao></div>
      </div>}
    </Modal>
  </div>);
}

/** Área do responsável: envia ou substitui cada documento exigido. */
export function DocumentosRep() {
  const { evento } = useEvento(); const { perfil } = useAuth(); const toast = useToast(); const confirmar = useConfirmar();
  const [L, setL] = useState<Exigido[] | null>(null), [env, setEnv] = useState('');
  const carregar = () => { if (evento && perfil?.instituicao_id) calcularExigidos(evento.id, perfil.instituicao_id).then(setL); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar(); }, [evento, perfil]);
  if (!evento || !perfil?.instituicao_id) return <Vazio>Sem evento ativo.</Vazio>;
  const enviar = async (x: Exigido, f?: File) => {
    if (!f) return;
    if (!TIPOS_ACEITOS.includes(f.type)) return toast('Formato não permitido. Use PDF, JPG ou PNG.', 'erro');
    if (x.doc?.status === 'aprovado' && !(await confirmar('Este documento já foi aprovado. Enviar outro volta para análise. Continuar?'))) return;
    setEnv(x.chave);
    try {
      const caminho = await enviarArquivo('documentos', perfil.instituicao_id!, f, `${x.tipo.nome}-${x.nome}`, evento.tamanho_max_arquivo_mb);
      const dados = { evento_id: evento.id, instituicao_id: perfil.instituicao_id, tipo_id: x.tipo.id, alvo: x.alvo, atleta_id: x.atleta_id ?? null, equipe_id: x.equipe_id ?? null, titulo: `${x.tipo.nome} · ${x.nome}`, arquivo_path: caminho, mime: f.type, tamanho_bytes: f.size, status: 'enviado', enviado_por: perfil.id, enviado_em: new Date().toISOString() };
      const { error } = x.doc ? await supabase.from('documentos').update(dados).eq('id', x.doc.id) : await supabase.from('documentos').insert(dados);
      if (error) throw error;
      if (x.doc?.arquivo_path) await supabase.storage.from('documentos').remove([x.doc.arquivo_path]);
      toast('Documento enviado'); carregar();
    } catch (e) { toast(msgErro(e), 'erro'); } finally { setEnv(''); }
  };
  const grupos: [string, Exigido[]][] = [['Documentos institucionais', (L ?? []).filter(x => x.alvo === 'instituicao')], ['Documentos das equipes', (L ?? []).filter(x => x.alvo === 'equipe')], ['Documentos individuais', (L ?? []).filter(x => x.alvo === 'atleta')]];
  return (<div>
    <Titulo sobre={`Formatos: PDF, JPG ou PNG · até ${evento.tamanho_max_arquivo_mb} MB`}>Documentos</Titulo>
    {!L ? <Carregando /> : grupos.map(([t, G]) => G.length > 0 && <div key={t} className="mb-6"><h2 className="font-titulo text-2xl font-bold mb-2">{t}</h2>
      <Tabela colunas={['Documento', 'Referente a', 'Situação', 'Observação', '']}>{G.map(x => (
        <tr key={x.chave}><td className="px-3 py-2 font-semibold">{x.tipo.nome}</td><td className="px-3 py-2">{x.nome}</td><td className="px-3 py-2"><Selo status={x.doc?.status ?? 'pendente_envio'} rotulo={STATUS_DOC[x.doc?.status ?? 'pendente_envio']} /></td><td className="px-3 py-2 text-xs text-red-700">{['rejeitado', 'necessita_correcao'].includes(x.doc?.status) ? x.doc.justificativa : ''}</td>
          <td className="px-3 py-2 text-right"><label className="inline-flex items-center min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white font-semibold text-sm cursor-pointer hover:bg-slate-50">{env === x.chave ? 'Enviando…' : x.doc?.arquivo_path ? 'Substituir' : 'Enviar'}<input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png" disabled={!!env} onChange={e => { enviar(x, e.target.files?.[0]); e.target.value = ''; }} /></label></td></tr>))}</Tabela></div>)}
  </div>);
}

export function MinhaInstituicao() {
  const { perfil } = useAuth(); const toast = useToast(); const [f, setF] = useState<any>(null);
  useEffect(() => { if (perfil?.instituicao_id) supabase.from('instituicoes').select('*').eq('id', perfil.instituicao_id).single().then(r => setF(r.data)); }, [perfil]);
  if (!f) return <Carregando />;
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  return (<div><Titulo sobre="Dados cadastrais">{f.sigla}</Titulo><Cartao><form className="grid md:grid-cols-2 gap-4" onSubmit={async e => {
    e.preventDefault(); const { id, created_at, ativo, ...d } = f; void created_at; void ativo;
    const { error } = await supabase.from('instituicoes').update(d).eq('id', id); if (error) return toast(msgErro(error), 'erro'); toast('Dados salvos');
  }}>
    <div className="md:col-span-2"><FotoUpload rotulo="Logotipo" valor={f.logo_url} onChange={u => set('logo_url', u)} pasta={f.id} proporcao={1} /></div>
    {[['nome', 'Nome completo'], ['sigla', 'Sigla'], ['cidade', 'Cidade'], ['estado', 'Estado'], ['endereco', 'Endereço'], ['responsavel', 'Responsável'], ['email', 'E-mail'], ['telefone', 'Telefone']].map(([k, r]) => <Campo key={k} rotulo={r}><Entrada value={f[k] ?? ''} onChange={e => set(k, e.target.value)} /></Campo>)}
    <div className="md:col-span-2 flex justify-end"><Botao>Salvar</Botao></div></form></Cartao></div>);
}
