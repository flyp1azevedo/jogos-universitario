import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useEvento } from '../../lib/evento';
import { SEL_PARTIDA, SEL_PROVA, anexarAtletas, normalizarPartida, useCompeticao, useLista } from '../../lib/dados';
import { fData, fHora, NAIPES, rotNaipe, STATUS_PARTIDA, iniciais } from '../../lib/util';
import { classificacaoGeral, colocacoesMataMata, rankingProva, tabela, FORMATOS } from '../../lib/competicao';
import { ChaveVisual, type PartidaV } from '../../components/Chave';
import { Carregando, Cartao, Selecao, Selo, Tabela, Vazio, cx } from '../../components/ui';

const Faixa = ({ sobre, titulo }: { sobre: string; titulo: string }) => (
  <div className="bg-gradient-to-r from-marca to-marca2 text-white"><div className="max-w-7xl mx-auto px-4 py-10"><div className="text-sm font-bold opacity-85">{sobre}</div><h1 className="font-titulo text-5xl font-bold">{titulo}</h1></div></div>
);
const Pagina = ({ children }: { children: React.ReactNode }) => <div className="max-w-7xl mx-auto px-4 py-8">{children}</div>;
const Oculto = () => <Pagina><Vazio>Esta seção não está disponível no momento.</Vazio></Pagina>;

// ------------------------------------------------------------------ cartões
export function ItemPartida({ p }: { p: any }) {
  const pt = normalizarPartida(p) as PartidaV & any;
  const tem = pt.placar_a != null && pt.placar_b != null && ['finalizada', 'validada', 'wo'].includes(pt.status);
  const fem = pt.competicoes?.naipe === 'feminino';
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-bold text-marca">{pt.competicoes?.modalidades?.icone} {pt.competicoes?.modalidades?.nome}{pt.fases?.nome ? ` · ${pt.fases.nome}` : ''}</div>
      <div className="justify-self-end flex gap-1"><span className={cx('rounded-full px-2.5 py-0.5 text-xs font-bold', fem ? 'bg-pink-100 text-pink-800' : 'bg-blue-100 text-blue-800')}>{pt.competicoes?.nome}</span>{['adiada', 'cancelada', 'em_andamento', 'wo'].includes(pt.status) && <Selo status={pt.status} rotulo={STATUS_PARTIDA[pt.status]} />}</div>
      <div className="flex items-center gap-3 flex-wrap font-titulo text-2xl font-bold">
        <span>{pt.a?.instituicoes?.sigla ?? pt.a?.nome ?? pt.rotulo_a ?? 'A definir'}</span>
        {tem && <span className="bg-marca text-white rounded-md min-w-[38px] h-[38px] grid place-items-center px-1">{pt.placar_a}</span>}
        <span className="text-slate-400 text-base">x</span>
        {tem && <span className="bg-marca text-white rounded-md min-w-[38px] h-[38px] grid place-items-center px-1">{pt.placar_b}</span>}
        <span>{pt.b?.instituicoes?.sigla ?? pt.b?.nome ?? pt.rotulo_b ?? 'A definir'}</span>
      </div>
      <div className="row-span-2 self-center text-right text-sm font-bold text-marca max-w-[220px]">{pt.locais?.nome}{pt.quadra ? ` · ${pt.quadra}` : ''}{pt.locais?.cidade ? ` | ${pt.locais.cidade}` : ''}</div>
      {tem && pt.parciais?.length > 0 && <div className="text-sm bg-slate-50 rounded px-2 py-1"><b>Parciais:</b> {pt.parciais.map((s: any) => `${s.a}×${s.b}`).join(', ')}</div>}
      <div className="text-sm text-slate-500 font-semibold">{fData(pt.data)}{pt.hora ? ` - ${fHora(pt.hora)}` : ''}</div>
    </div>
  );
}

function ItemProva({ pr }: { pr: any }) {
  const res = rankingProva((pr.resultados_prova ?? []).map((r: any) => ({ ...r, id: r.id })), pr.maior_melhor).filter(r => r.colocacao && r.colocacao <= 3);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-bold text-marca">{pr.competicoes?.modalidades?.icone} {pr.competicoes?.modalidades?.nome} · {pr.nome} · {pr.etapa}{pr.bateria ? ` (bateria ${pr.bateria})` : ''}</div>
      <span className="justify-self-end rounded-full px-2.5 py-0.5 text-xs font-bold bg-blue-100 text-blue-800">{pr.competicoes?.nome}</span>
      <div className="grid gap-0.5">{res.length ? res.map((r: any) => <div key={r.id} className="font-semibold">{['🥇', '🥈', '🥉'][r.colocacao - 1]} {r.atletas?.nome_esportivo ?? r.atletas?.nome ?? r.equipes?.nome} <span className="text-slate-500 text-sm">({r.atletas?.instituicoes?.sigla})</span> · {r.marca} {pr.unidade}</div>) : <span className="text-slate-500">{(pr.resultados_prova ?? []).length} inscritos</span>}</div>
      <div className="row-span-2 self-center text-right text-sm font-bold text-marca">{pr.locais?.nome}</div>
      <div className="text-sm text-slate-500 font-semibold">{fData(pr.data)}{pr.hora ? ` - ${fHora(pr.hora)}` : ''}</div>
    </div>
  );
}

// ------------------------------------------------------------------ início
export function Inicio() {
  const { evento } = useEvento();
  const [prox, setProx] = useState<any[] | null>(null), [ult, setUlt] = useState<any[] | null>(null);
  const docs = useLista('documentos_oficiais', 'id, titulo, categoria, arquivo_url, data_publicacao', { publicado: true }, 'ordem');
  const stats = useStats();
  useEffect(() => {
    supabase.from('partidas').select(SEL_PARTIDA).in('status', ['agendada', 'em_andamento', 'adiada']).order('data').order('hora').limit(6).then(r => setProx(r.data ?? []));
    supabase.from('partidas').select(SEL_PARTIDA).in('status', ['finalizada', 'validada', 'wo']).order('data', { ascending: false }).order('hora', { ascending: false }).limit(6).then(r => setUlt(r.data ?? []));
  }, []);
  const t = evento?.textos ?? {};
  return (
    <div>
      <section className="relative text-white overflow-hidden" style={{ background: evento?.banner_url ? `linear-gradient(90deg, rgb(var(--cor-primaria)) 35%, rgb(var(--cor-primaria) / .35)), url(${JSON.stringify(evento.banner_url)}) center/cover` : 'linear-gradient(135deg, #031a40, rgb(var(--cor-primaria)))' }}>
        <div className="max-w-7xl mx-auto px-4 py-16 md:py-24">
          {evento?.logo_url && <img src={evento.logo_url} alt="" className="h-20 mb-6" />}
          <div className="font-titulo text-3xl font-bold opacity-90">{evento?.edicao}</div>
          <h1 className="font-titulo text-6xl md:text-8xl font-bold leading-none">{t.titulo || evento?.nome}</h1>
          <div className="flex flex-wrap gap-x-6 gap-y-1 mt-5 font-semibold opacity-90">
            {evento?.data_inicio && <span>📅 {fData(evento.data_inicio)} a {fData(evento.data_fim)}</span>}{evento?.cidades && <span>📍 {evento.cidades}</span>}{evento?.organizacao && <span>🏛 {evento.organizacao}</span>}
          </div>
          {t.chamada && <p className="mt-4 max-w-2xl text-lg opacity-90">{t.chamada}</p>}
          <div className="flex flex-wrap gap-3 mt-8">
            <Link to="/programacao" className="min-h-[46px] inline-flex items-center px-5 rounded-lg bg-white text-marca font-bold">Ver programação →</Link>
            <Link to="/resultados" className="min-h-[46px] inline-flex items-center px-5 rounded-lg border-2 border-white/70 font-bold">Resultados →</Link>
            <Link to="/documentos" className="min-h-[46px] inline-flex items-center px-5 rounded-lg border-2 border-white/70 font-bold">Documentos oficiais →</Link>
          </div>
        </div>
      </section>
      <Pagina>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 -mt-14 relative">
          {stats.map(([n, r]) => <Cartao key={r}><div className="font-titulo text-4xl font-bold text-marca">{n}</div><div className="text-sm text-slate-500 font-semibold">{r}</div></Cartao>)}
        </div>
        {t.sobre && <Cartao className="mt-8"><p className="whitespace-pre-line">{t.sobre}</p></Cartao>}
        <div className="grid lg:grid-cols-2 gap-8 mt-10">
          <div><h2 className="font-titulo text-3xl font-bold mb-3">Próximos jogos</h2>{!prox ? <Carregando /> : prox.length ? <div className="grid gap-3">{prox.map(p => <ItemPartida key={p.id} p={p} />)}</div> : <Vazio>Nenhum jogo agendado.</Vazio>}</div>
          <div><h2 className="font-titulo text-3xl font-bold mb-3">Últimos resultados</h2>{!ult ? <Carregando /> : ult.length ? <div className="grid gap-3">{ult.map(p => <ItemPartida key={p.id} p={p} />)}</div> : <Vazio>Ainda sem resultados.</Vazio>}</div>
        </div>
        {!!docs?.length && <><h2 className="font-titulo text-3xl font-bold mt-10 mb-3">Documentos recentes</h2><div className="grid md:grid-cols-3 gap-3">{docs.slice(0, 6).map((d: any) => <a key={d.id} href={d.arquivo_url} target="_blank" rel="noreferrer" className="rounded-xl border bg-white p-4 hover:border-marca"><div className="text-xs font-bold text-marca">{d.categoria}</div><div className="font-semibold">{d.titulo}</div></a>)}</div></>}
      </Pagina>
    </div>
  );
}
function useStats() {
  const { evento } = useEvento(); const [s, setS] = useState<[number, string][]>([]);
  useEffect(() => {
    if (!evento) return;
    const c = (t: string, f?: (q: any) => any) => { let q = supabase.from(t).select('id', { count: 'exact', head: true }); if (f) q = f(q); return q.then((r: any) => r.count ?? 0); };
    Promise.all([c('instituicoes', q => q.eq('ativo', true)), c('modalidades', q => q.eq('ativo', true)), c('equipes', q => q.eq('evento_id', evento.id).eq('status', 'aprovada')), c('atletas_publicos', q => q.eq('evento_id', evento.id)), c('partidas', q => q.in('status', ['finalizada', 'validada', 'wo']))])
      .then(([i, m, e, a, p]) => setS([[i, 'instituições'], [m, 'modalidades'], [e, 'equipes'], [a, 'atletas'], [p, 'resultados']]));
  }, [evento]);
  return s;
}

// ------------------------------------------------------------------ modalidades
export function Modalidades() {
  const L = useLista('modalidades', '*', { ativo: true }, 'ordem');
  return (<><Faixa sobre="Esportes do evento" titulo="Modalidades" /><Pagina>
    {!L ? <Carregando /> : <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{L.map((m: any) => (
      <Link key={m.id} to={`/modalidades/${m.id}`} className="rounded-2xl border bg-white overflow-hidden hover:border-marca">
        {m.foto_url ? <img src={m.foto_url} alt="" className="h-40 w-full object-cover" /> : <div className="h-40 grid place-items-center text-6xl bg-marca/10">{m.icone}</div>}
        <div className="p-4"><div className="font-titulo text-2xl font-bold">{m.icone} {m.nome}</div><div className="text-sm text-slate-500">{m.tipo === 'coletiva' ? 'Coletiva' : 'Individual'} · {(m.naipes ?? []).map((n: string) => rotNaipe(n)).join(', ')}</div></div>
      </Link>))}</div>}
  </Pagina></>);
}
export function ModalidadeDetalhe() {
  const { id } = useParams(); const [m, setM] = useState<any>(null);
  const comps = useLista('competicoes', 'id, nome, formato, naipe', { modalidade_id: id, publicado: true }, 'nome');
  useEffect(() => { supabase.from('modalidades').select('*').eq('id', id).single().then(r => setM(r.data)); }, [id]);
  if (!m) return <Carregando />;
  return (<><Faixa sobre="Modalidade" titulo={`${m.icone ?? ''} ${m.nome}`} /><Pagina>
    <div className="grid lg:grid-cols-[2fr_1fr] gap-6">
      <Cartao>{m.foto_url && <img src={m.foto_url} alt="" className="rounded-xl mb-4 max-h-80 w-full object-cover" />}<p className="whitespace-pre-line">{m.descricao || 'Sem descrição.'}</p>
        {m.regulamento && <><h2 className="font-titulo text-2xl font-bold mt-6 mb-2">Regulamento específico</h2><p className="whitespace-pre-line text-sm">{m.regulamento}</p></>}
        {m.regulamento_url && <a href={m.regulamento_url} target="_blank" rel="noreferrer" className="inline-block mt-3 text-marca font-bold underline">Baixar regulamento</a>}</Cartao>
      <Cartao><h2 className="font-titulo text-2xl font-bold mb-3">Disputas</h2>{comps?.length ? <div className="grid gap-2">{comps.map((c: any) => <Link key={c.id} to={`/chaveamentos?c=${c.id}`} className="rounded-lg border p-3 hover:border-marca"><div className="font-semibold">{c.nome}</div><div className="text-xs text-slate-500">{FORMATOS[c.formato as keyof typeof FORMATOS]}</div></Link>)}</div> : <p className="text-slate-500 text-sm">As tabelas ainda não foram publicadas.</p>}</Cartao>
    </div>
  </Pagina></>);
}

// ------------------------------------------------------------------ programação / resultados
export function ListaJogos({ resultados }: { resultados?: boolean }) {
  const { visivel } = useEvento();
  const [ps, setPs] = useState<any[] | null>(null), [provas, setProvas] = useState<any[]>([]);
  const [mod, setMod] = useState(''), [dia, setDia] = useState(''), [inst, setInst] = useState(''), [loc, setLoc] = useState('');
  const mods = useLista('modalidades', 'id, nome, icone', { ativo: true }, 'ordem');
  const insts = useLista('instituicoes', 'id, sigla, nome', { ativo: true }, 'sigla');
  const locais = useLista('locais', 'id, nome', undefined, 'nome');
  useEffect(() => {
    const st = resultados ? ['finalizada', 'validada', 'wo'] : ['agendada', 'em_andamento', 'adiada', 'finalizada', 'validada', 'wo', 'cancelada'];
    (async () => {
      const [a, b] = await Promise.all([
        supabase.from('partidas').select(SEL_PARTIDA + ', ia:equipes!partidas_equipe_a_id_fkey(instituicao_id), ib:equipes!partidas_equipe_b_id_fkey(instituicao_id)').in('status', st).order('data').order('hora'),
        supabase.from('provas').select(SEL_PROVA).order('data').order('hora'),
      ]);
      await anexarAtletas(a.data ?? [], b.data ?? []);
      setProvas(b.data ?? []); setPs(a.data ?? []);
    })();
  }, [resultados]);
  const itens = useMemo(() => {
    if (!ps) return null;
    const L = [...ps.map(p => ({ k: 'p', d: p })), ...provas.filter(p => !resultados || (p.resultados_prova ?? []).some((r: any) => r.marca)).map(p => ({ k: 'r', d: p }))];
    return L.filter(({ k, d }) => (!mod || d.competicoes?.modalidade_id === mod) && (!dia || d.data === dia) && (!loc || d.local_id === loc)
      && (!inst || (k === 'p' ? [d.ia?.instituicao_id, d.ib?.instituicao_id].includes(inst) : (d.resultados_prova ?? []).some((r: any) => r.atletas?.instituicao_id === inst))))
      .sort((a, b) => ((a.d.data ?? '') + (a.d.hora ?? '')).localeCompare((b.d.data ?? '') + (b.d.hora ?? '')) * (resultados ? -1 : 1));
  }, [ps, provas, mod, dia, inst, loc, resultados]);
  if (!visivel(resultados ? 'resultados' : 'programacao')) return <Oculto />;
  const dias = [...new Set([...(ps ?? []), ...provas].map(p => p.data).filter(Boolean))].sort();
  const cont = (id: string) => (ps ?? []).filter(p => p.competicoes?.modalidade_id === id).length + provas.filter(p => p.competicoes?.modalidade_id === id).length;
  return (<><Faixa sobre={resultados ? 'Resultados oficiais' : 'Agenda oficial'} titulo={resultados ? 'Resultados' : 'Programação'} /><Pagina>
    <div className="grid lg:grid-cols-[250px_minmax(0,1fr)] gap-6">
      <aside className="bg-white rounded-2xl border p-3 self-start flex lg:block gap-2 overflow-x-auto">
        <div className="hidden lg:block text-xs font-bold text-marca px-2 mb-2">MODALIDADES</div>
        {[{ id: '', nome: resultados ? 'Todos os resultados' : 'Programação completa', icone: '' }, ...(mods ?? [])].map((m: any) => (
          <button key={m.id} onClick={() => setMod(m.id)} className={cx('flex-none lg:w-full flex items-center gap-2 text-left rounded-lg border px-3 py-2.5 mb-1.5 font-semibold text-sm', mod === m.id ? 'border-marca bg-marca/5' : 'border-slate-200')}>{m.icone} {m.nome}{m.id && <span className="ml-auto text-xs bg-slate-100 rounded-full px-2">{cont(m.id)}</span>}</button>))}
      </aside>
      <div>
        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <label className="text-xs font-bold text-slate-500">Dia<Selecao value={dia} onChange={e => setDia(e.target.value)}><option value="">Todos os dias</option>{dias.map(d => <option key={d} value={d}>{fData(d)}</option>)}</Selecao></label>
          <label className="text-xs font-bold text-slate-500">Instituição<Selecao value={inst} onChange={e => setInst(e.target.value)}><option value="">Todas</option>{(insts ?? []).map((i: any) => <option key={i.id} value={i.id}>{i.sigla}</option>)}</Selecao></label>
          <label className="text-xs font-bold text-slate-500">Local<Selecao value={loc} onChange={e => setLoc(e.target.value)}><option value="">Todos</option>{(locais ?? []).map((l: any) => <option key={l.id} value={l.id}>{l.nome}</option>)}</Selecao></label>
        </div>
        {!itens ? <Carregando /> : itens.length ? <div className="grid gap-3">{itens.map(i => i.k === 'p' ? <ItemPartida key={i.d.id} p={i.d} /> : <ItemProva key={i.d.id} pr={i.d} />)}</div> : <Vazio>Nada encontrado com esses filtros.</Vazio>}
      </div>
    </div>
  </Pagina></>);
}

// ------------------------------------------------------------------ chaveamentos
function useCompeticaoDaUrl() {
  const comps = useLista('competicoes', 'id, nome, formato, naipe, modalidades(nome, icone, ordem)', { publicado: true }, 'nome');
  const [sel, setSel] = useState(new URLSearchParams(location.search).get('c') ?? '');
  useEffect(() => { if (!sel && comps?.length) setSel(comps[0].id); }, [comps, sel]);
  return { comps, sel, setSel };
}
function SeletorCompeticao({ comps, sel, setSel }: ReturnType<typeof useCompeticaoDaUrl>) {
  return <Selecao value={sel} onChange={e => setSel(e.target.value)} className="max-w-md mb-5" aria-label="Disputa">{(comps ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.modalidades?.icone} {c.modalidades?.nome} · {c.nome}</option>)}</Selecao>;
}

export function Chaveamentos() {
  const { visivel } = useEvento(); const s = useCompeticaoDaUrl(); const d = useCompeticao(s.sel || null);
  if (!visivel('chaveamentos')) return <Oculto />;
  return (<><Faixa sobre="Chaves e tabelas" titulo="Chaveamentos" /><Pagina>
    <SeletorCompeticao {...s} />
    {!s.comps ? <Carregando /> : !s.comps.length ? <Vazio>Nenhum chaveamento publicado ainda.</Vazio> : !d ? <Carregando /> :
      ['marcas_tempos', 'pontuacao_acumulada'].includes(d.comp?.formato) ? <RankingProvas provas={d.provas} /> :
        <ChaveVisual titulo={`${d.comp?.modalidades?.nome} · ${d.comp?.nome}`} fases={d.fases} partidas={d.partidas} grupos={d.grupos} pts={d.comp?.modalidades?.regras?.pontos} criterios={d.comp?.config?.desempate} />}
  </Pagina></>);
}
function RankingProvas({ provas }: { provas: any[] }) {
  if (!provas.length) return <Vazio>Nenhuma prova cadastrada.</Vazio>;
  return <div className="grid gap-6">{provas.map(pr => {
    const R = rankingProva(pr.resultados_prova ?? [], pr.maior_melhor);
    return <div key={pr.id}><h3 className="font-titulo text-2xl font-bold mb-2">{pr.nome} · {pr.etapa}{pr.bateria ? ` · bateria ${pr.bateria}` : ''}</h3>
      <Tabela colunas={['Col.', 'Atleta', 'Instituição', 'Marca', 'Obs.']}>{R.map((r: any) => <tr key={r.id}><td className="px-3 py-2 font-bold">{r.colocacao ? `${r.colocacao}º` : '—'}</td><td className="px-3 py-2">{r.atletas?.nome_esportivo ?? r.atletas?.nome ?? r.equipes?.nome}</td><td className="px-3 py-2">{r.atletas?.instituicoes?.sigla}</td><td className="px-3 py-2">{r.marca ? `${r.marca} ${pr.unidade}` : ''}</td><td className="px-3 py-2">{r.observacao}</td></tr>)}</Tabela></div>;
  })}</div>;
}

// ------------------------------------------------------------------ classificação
export function Classificacao() {
  const { visivel, evento } = useEvento(); const s = useCompeticaoDaUrl(); const d = useCompeticao(s.sel || null);
  const [aba, setAba] = useState<'geral' | 'disputa'>('geral');
  const [geral, setGeral] = useState<any[] | null>(null);
  useEffect(() => {
    if (!evento) return;
    (async () => {
      const { data: cl } = await supabase.from('classificacoes').select('colocacao, pontos_override, instituicao_id, competicoes!inner(evento_id, publicado)').eq('competicoes.evento_id', evento.id).eq('competicoes.publicado', true);
      const { data: ins } = await supabase.from('instituicoes').select('id, nome, sigla, logo_url');
      const R = classificacaoGeral((cl ?? []).map((c: any) => ({ instituicao: c.instituicao_id, colocacao: c.colocacao, pontosOverride: c.pontos_override })), evento.pontos_colocacao ?? {}, evento.pontos_medalha ?? { ouro: 0, prata: 0, bronze: 0 });
      setGeral(R.map(r => ({ ...r, inst: (ins ?? []).find((i: any) => i.id === r.instituicao) })));
    })();
  }, [evento]);
  if (!visivel('classificacao')) return <Oculto />;
  return (<><Faixa sobre="Tabelas e pontuação" titulo="Classificação" /><Pagina>
    <div className="flex gap-2 mb-5">{(['geral', 'disputa'] as const).map(a => <button key={a} onClick={() => setAba(a)} className={cx('min-h-[42px] px-4 rounded-full border font-bold text-sm', aba === a ? 'bg-marca text-white border-marca' : 'bg-white')}>{a === 'geral' ? 'Geral das instituições' : 'Por modalidade'}</button>)}</div>
    {aba === 'geral' ? (!geral ? <Carregando /> : !geral.length ? <Vazio>A classificação geral aparece quando as disputas tiverem colocações finais.</Vazio> :
      <Tabela colunas={['#', 'Instituição', 'Pontos', '🥇', '🥈', '🥉']}>{geral.map((r, i) => <tr key={r.instituicao}><td className="px-3 py-2 font-bold">{i + 1}</td><td className="px-3 py-2 font-semibold">{r.inst?.sigla} <span className="text-slate-500 font-normal">{r.inst?.nome}</span></td><td className="px-3 py-2 font-bold">{r.pontos}</td><td className="px-3 py-2">{r.ouro}</td><td className="px-3 py-2">{r.prata}</td><td className="px-3 py-2">{r.bronze}</td></tr>)}</Tabela>)
      : <><SeletorCompeticao {...s} />{!d ? <Carregando /> : <ClassificacaoDisputa d={d} />}</>}
  </Pagina></>);
}
export function ClassificacaoDisputa({ d }: { d: NonNullable<ReturnType<typeof useCompeticao>> }) {
  if (['marcas_tempos', 'pontuacao_acumulada'].includes(d.comp?.formato)) return <RankingProvas provas={d.provas} />;
  const pts = d.comp?.modalidades?.regras?.pontos, crit = d.comp?.config?.desempate;
  const conv = (ps: PartidaV[]) => ps.map(p => ({ a: p.equipe_a_id, b: p.equipe_b_id, placarA: p.placar_a, placarB: p.placar_b, parciais: p.parciais, status: p.status, vencedor: p.vencedor as any }));
  const nomes = new Map(d.partidas.flatMap(p => [[p.equipe_a_id, p.a?.nome], [p.equipe_b_id, p.b?.nome]] as [string | null, string | undefined][]));
  const blocos = d.grupos.length ? d.grupos.map(g => ({ nome: g.nome, ids: g.equipes.map(e => e.id), ps: d.partidas.filter(p => p.grupo_id === g.id) }))
    : [{ nome: 'Tabela', ids: [...new Set(d.partidas.flatMap(p => [p.equipe_a_id, p.equipe_b_id]).filter(Boolean) as string[])], ps: d.partidas.filter(p => !p.fase_id || d.fases.find(f => f.id === p.fase_id)?.tipo !== 'mata_mata') }];
  const ult = d.fases.filter(f => f.tipo === 'mata_mata').sort((a, b) => b.ordem - a.ordem);
  const fin = ult.find(f => /^final|grande final/i.test(f.nome)), ter = ult.find(f => /3º/.test(f.nome));
  const cm = colocacoesMataMata(...[fin, ter].map(f => { const p = f && d.partidas.find(x => x.fase_id === f.id); return p ? conv([p])[0] : undefined; }) as [any, any]);
  return (
    <div className="grid gap-6">
      {cm.length > 0 && <Cartao><h3 className="font-titulo text-2xl font-bold mb-2">Pódio</h3>{cm.map(c => <div key={c.id} className="font-semibold">{['🥇', '🥈', '🥉', '4º'][c.colocacao - 1]} {nomes.get(c.id)}</div>)}</Cartao>}
      {blocos.filter(b => b.ps.length).map(b => {
        const T = tabela(b.ids, conv(b.ps), pts, crit);
        return <div key={b.nome}><h3 className="font-titulo text-2xl font-bold mb-2">{b.nome}</h3><Tabela colunas={['#', 'Equipe', 'P', 'J', 'V', 'E', 'D', 'Pró', 'Contra', 'Saldo']}>{T.map((r, i) => <tr key={r.id}><td className="px-3 py-2">{i + 1}</td><td className="px-3 py-2 font-semibold">{nomes.get(r.id) ?? d.grupos.flatMap(g => g.equipes).find(e => e.id === r.id)?.nome}</td><td className="px-3 py-2 font-bold">{r.pts}</td><td className="px-3 py-2">{r.j}</td><td className="px-3 py-2">{r.v}</td><td className="px-3 py-2">{r.e}</td><td className="px-3 py-2">{r.d}</td><td className="px-3 py-2">{r.pro}</td><td className="px-3 py-2">{r.contra}</td><td className="px-3 py-2">{r.saldo}</td></tr>)}</Tabela></div>;
      })}
    </div>
  );
}

// ------------------------------------------------------------------ instituições, equipes, atletas
export function Instituicoes() {
  const { visivel } = useEvento(); const L = useLista('instituicoes', 'id, nome, sigla, logo_url, cidade, estado', { ativo: true }, 'sigla');
  if (!visivel('instituicoes')) return <Oculto />;
  return (<><Faixa sobre="Participantes" titulo="Instituições" /><Pagina>{!L ? <Carregando /> : <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{L.map((i: any) => (
    <Link key={i.id} to={`/instituicoes/${i.id}`} className="rounded-2xl border bg-white p-5 flex gap-4 items-center hover:border-marca">
      {i.logo_url ? <img src={i.logo_url} alt="" className="w-16 h-16 object-contain" /> : <span className="w-16 h-16 rounded-xl bg-marca/10 text-marca font-titulo text-2xl font-bold grid place-items-center">{i.sigla?.slice(0, 4)}</span>}
      <div><div className="font-titulo text-2xl font-bold">{i.sigla}</div><div className="text-sm text-slate-500">{i.nome}</div></div></Link>))}</div>}</Pagina></>);
}
export function InstituicaoDetalhe() {
  const { id } = useParams(); const { evento, visivel } = useEvento(); const [i, setI] = useState<any>(null);
  const eqs = useLista('equipes', 'id, nome, naipe, foto_url, modalidades(nome, icone)', evento ? { instituicao_id: id, evento_id: evento.id, status: 'aprovada' } : { id: '00000000-0000-0000-0000-000000000000' }, 'nome');
  useEffect(() => { supabase.from('instituicoes').select('*').eq('id', id).single().then(r => setI(r.data)); }, [id]);
  if (!i) return <Carregando />;
  return (<><Faixa sobre={i.nome} titulo={i.sigla} /><Pagina>
    <Cartao className="mb-6 flex gap-5 items-center flex-wrap">{i.logo_url && <img src={i.logo_url} alt="" className="w-24 h-24 object-contain" />}<div><div className="font-semibold">{i.nome}</div><div className="text-slate-500 text-sm">{[i.cidade, i.estado].filter(Boolean).join(' / ')}</div></div></Cartao>
    {visivel('equipes') && <><h2 className="font-titulo text-3xl font-bold mb-3">Equipes</h2><GradeEquipes L={eqs} /></>}
  </Pagina></>);
}
function GradeEquipes({ L }: { L: any[] | null }) {
  if (!L) return <Carregando />; if (!L.length) return <Vazio>Nenhuma equipe aprovada.</Vazio>;
  return <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{L.map((e: any) => (
    <Link key={e.id} to={`/equipes/${e.id}`} className="rounded-2xl border bg-white overflow-hidden hover:border-marca">
      {e.foto_url ? <img src={e.foto_url} alt="" className="h-48 w-full object-cover" /> : <div className="h-48 grid place-items-center bg-marca/10 text-5xl">{e.modalidades?.icone}</div>}
      <div className="p-4"><div className="font-titulo text-2xl font-bold">{e.nome}</div><div className="text-sm text-slate-500">{e.instituicoes?.sigla ? `${e.instituicoes.sigla} · ` : ''}{e.modalidades?.nome} · {rotNaipe(e.naipe)}</div></div></Link>))}</div>;
}
export function Equipes() {
  const { evento, visivel } = useEvento(); const [mod, setMod] = useState('');
  const mods = useLista('modalidades', 'id, nome', { ativo: true, tipo: 'coletiva' }, 'ordem');
  const L = useLista('equipes', 'id, nome, naipe, foto_url, modalidade_id, modalidades(nome, icone), instituicoes(sigla)', evento ? { evento_id: evento.id, status: 'aprovada', ...(mod ? { modalidade_id: mod } : {}) } : { id: '00000000-0000-0000-0000-000000000000' }, 'nome');
  if (!visivel('equipes') || !visivel('galeria_equipes')) return <Oculto />;
  return (<><Faixa sobre="Galeria" titulo="Equipes" /><Pagina>
    <Selecao value={mod} onChange={e => setMod(e.target.value)} className="max-w-xs mb-5" aria-label="Modalidade"><option value="">Todas as modalidades</option>{(mods ?? []).map((m: any) => <option key={m.id} value={m.id}>{m.nome}</option>)}</Selecao>
    <GradeEquipes L={L} />
  </Pagina></>);
}
export function EquipeDetalhe() {
  const { id } = useParams(); const { visivel } = useEvento(); const [e, setE] = useState<any>(null); const [atl, setAtl] = useState<any[]>([]);
  useEffect(() => {
    supabase.from('equipes').select('*, modalidades(nome, icone), instituicoes(nome, sigla, logo_url), categorias(nome)').eq('id', id).single().then(r => setE(r.data));
    supabase.from('inscricoes').select('atleta_id').eq('equipe_id', id).then(async r => {
      const ids = (r.data ?? []).map((x: any) => x.atleta_id); if (!ids.length) return setAtl([]);
      const { data } = await supabase.from('atletas_publicos').select('*').in('id', ids).order('nome'); setAtl(data ?? []);
    });
  }, [id]);
  if (!e) return <Carregando />;
  return (<><Faixa sobre={`${e.instituicoes?.sigla} · ${e.modalidades?.nome} · ${rotNaipe(e.naipe)}`} titulo={e.nome} /><Pagina>
    <div className="grid lg:grid-cols-[3fr_2fr] gap-6">
      <Cartao>{e.foto_url ? <img src={e.foto_url} alt={`Foto oficial ${e.nome}`} className="rounded-xl w-full" /> : <Vazio>Sem foto oficial.</Vazio>}</Cartao>
      <Cartao><dl className="grid grid-cols-[110px_1fr] gap-2 text-sm mb-4"><dt className="font-semibold">Instituição</dt><dd>{e.instituicoes?.nome}</dd><dt className="font-semibold">Categoria</dt><dd>{e.categorias?.nome}</dd><dt className="font-semibold">Técnico</dt><dd>{e.tecnico}</dd><dt className="font-semibold">Capitão</dt><dd>{e.capitao}</dd></dl>
        {visivel('atletas') && <><h2 className="font-titulo text-2xl font-bold mb-2">Atletas</h2><GradeAtletas L={atl} compacto /></>}</Cartao>
    </div>
  </Pagina></>);
}
function GradeAtletas({ L, compacto }: { L: any[] | null; compacto?: boolean }) {
  if (!L) return <Carregando />; if (!L.length) return <Vazio>Nenhum atleta para mostrar.</Vazio>;
  return <div className={cx('grid gap-3', compacto ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-6')}>{L.map((a: any) => (
    <div key={a.id} className="rounded-xl border bg-white overflow-hidden text-center">
      {a.foto_url ? <img src={a.foto_url} alt="" className="aspect-[3/4] w-full object-cover" /> : <div className="aspect-[3/4] grid place-items-center bg-marca/10 text-marca font-titulo text-3xl font-bold">{iniciais(a.nome)}</div>}
      <div className="p-2 text-sm font-semibold leading-tight">{a.nome_esportivo}{a.numero_inscricao && <div className="text-xs text-slate-500">nº {a.numero_inscricao}</div>}</div></div>))}</div>;
}
export function Atletas() {
  const { evento, visivel } = useEvento(); const [inst, setInst] = useState('');
  const insts = useLista('instituicoes', 'id, sigla', { ativo: true }, 'sigla');
  const L = useLista('atletas_publicos', '*', evento ? { evento_id: evento.id, ...(inst ? { instituicao_id: inst } : {}) } : { id: '00000000-0000-0000-0000-000000000000' }, 'nome');
  if (!visivel('atletas')) return <Oculto />;
  return (<><Faixa sobre="Galeria" titulo="Atletas" /><Pagina>
    <Selecao value={inst} onChange={e => setInst(e.target.value)} className="max-w-xs mb-5" aria-label="Instituição"><option value="">Todas as instituições</option>{(insts ?? []).map((i: any) => <option key={i.id} value={i.id}>{i.sigla}</option>)}</Selecao>
    <GradeAtletas L={L} />
  </Pagina></>);
}

// ------------------------------------------------------------------ documentos
export function Documentos() {
  const { visivel } = useEvento(); const L = useLista('documentos_oficiais', '*', { publicado: true }, 'ordem');
  if (!visivel('documentos')) return <Oculto />;
  const cats = [...new Set((L ?? []).map((d: any) => d.categoria))];
  return (<><Faixa sobre="Publicações" titulo="Documentos oficiais" /><Pagina>{!L ? <Carregando /> : !L.length ? <Vazio>Nenhum documento publicado.</Vazio> :
    cats.map(c => <div key={c} className="mb-8"><h2 className="font-titulo text-3xl font-bold mb-3">{c}</h2><div className="grid md:grid-cols-2 gap-3">{L.filter((d: any) => d.categoria === c).map((d: any) => (
      <a key={d.id} href={d.arquivo_url ?? '#'} target="_blank" rel="noreferrer" className="rounded-xl border bg-white p-4 hover:border-marca flex justify-between gap-3"><div><div className="font-semibold">{d.titulo}</div>{d.descricao && <div className="text-sm text-slate-500">{d.descricao}</div>}</div><div className="text-xs text-slate-500 whitespace-nowrap">{fData(d.data_publicacao)}</div></a>))}</div></div>)}</Pagina></>);
}
