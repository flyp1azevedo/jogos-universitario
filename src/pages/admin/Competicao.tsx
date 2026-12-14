import { useEffect, useMemo, useState } from 'react';
import { supabase, msgErro } from '../../lib/supabase';
import { useEvento } from '../../lib/evento';
import { useAuth, podeModalidade, pode, eAdmin } from '../../lib/auth';
import { CRITERIOS, FORMATOS, gerarChave, parearSuico, rankingProva, tabela, classificacaoGeral, colocacoesMataMata, marcaParaNumero, type Criterio, type Formato } from '../../lib/competicao';
import { NAIPES, rotNaipe, normNaipe, STATUS_PARTIDA, fData, fHora } from '../../lib/util';
import { SEL_PARTIDA, normalizarPartida, useCompeticao, useLista } from '../../lib/dados';
import { ChaveVisual } from '../../components/Chave';
import { Crud } from '../../components/Crud';
import { Botao, Campo, Carregando, Cartao, Entrada, Modal, Selecao, Selo, Tabela, Texto, Titulo, Vazio, cx, useConfirmar, useToast } from '../../components/ui';

const uuid = () => crypto.randomUUID();
const FIM = ['finalizada', 'validada', 'wo'];

function useCompeticoes(versao: number) {
  const { evento } = useEvento(); const { perfil } = useAuth(); const [L, setL] = useState<any[] | null>(null);
  useEffect(() => {
    if (!evento) return;
    supabase.from('competicoes').select('*, modalidades(id, nome, icone, tipo, regras), categorias(nome)').eq('evento_id', evento.id).order('nome')
      .then(r => setL((r.data ?? []).filter((c: any) => podeModalidade(perfil, c.modalidade_id) || perfil?.papel === 'consulta')));
  }, [evento, perfil, versao]);
  return L;
}

// ------------------------------------------------------------------ chaveamentos e tabelas
export function Chaveamentos() {
  const { perfil } = useAuth(); const [v, setV] = useState(0); const L = useCompeticoes(v);
  const [sel, setSel] = useState(''); const [nova, setNova] = useState<any>(null);
  useEffect(() => { if (!sel && L?.length) setSel(L[0].id); }, [L, sel]);
  const podeCriar = eAdmin(perfil) || (perfil?.papel === 'admin_modalidade' && pode(perfil, 'criar_confrontos'));
  return (<div>
    <Titulo sobre="Chaveamentos e tabelas" acoes={podeCriar && <Botao onClick={() => setNova({ formato: 'grupos_semi_final', naipe: 'masculino', config: { grupos: 2, classificados: 2, terceiro: true, returno: false, desempate: ['pontos', 'vitorias', 'saldo', 'pro', 'confronto'] }, publicado: false })}>+ Nova disputa</Botao>}>Disputas</Titulo>
    {!L ? <Carregando /> : !L.length ? <Vazio>Nenhuma disputa criada. Crie uma para cada modalidade + naipe + categoria.</Vazio> : <>
      <div className="flex gap-2 flex-wrap mb-5">{L.map(c => <button key={c.id} onClick={() => setSel(c.id)} className={cx('min-h-[42px] px-4 rounded-full border text-sm font-bold', sel === c.id ? 'bg-marca text-white border-marca' : 'bg-white')}>{c.modalidades?.icone} {c.modalidades?.nome} · {c.nome}</button>)}</div>
      {sel && <PainelDisputa key={sel} id={sel} aoMudar={() => setV(v + 1)} editar={c => setNova({ ...c })} />}
    </>}
    <FormDisputa f={nova} setF={setNova} aoSalvar={id => { setNova(null); setV(v + 1); setSel(id); }} />
  </div>);
}

function FormDisputa({ f, setF, aoSalvar }: { f: any; setF: (x: any) => void; aoSalvar: (id: string) => void }) {
  const { evento } = useEvento(); const { perfil } = useAuth(); const toast = useToast();
  const mods = useLista('modalidades', 'id, nome, tipo, naipes, formato_padrao, regras', { ativo: true }, 'ordem');
  const cats = useLista('categorias', 'id, nome, naipe', f?.modalidade_id ? { modalidade_id: f.modalidade_id } : { modalidade_id: '00000000-0000-0000-0000-000000000000' }, 'nome');
  if (!f) return null;
  const set = (k: string, v: any) => setF({ ...f, [k]: v }); const setC = (k: string, v: any) => setF({ ...f, config: { ...f.config, [k]: v } });
  const crit: Criterio[] = f.config?.desempate ?? [];
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.modalidade_id || !f.nome) return toast('Escolha a modalidade e dê um nome.', 'erro');
    const d = { evento_id: evento!.id, modalidade_id: f.modalidade_id, categoria_id: f.categoria_id || null, naipe: normNaipe(f.naipe), nome: f.nome, formato: f.formato, config: f.config, publicado: !!f.publicado };
    const r = f.id ? await supabase.from('competicoes').update(d).eq('id', f.id).select().single() : await supabase.from('competicoes').insert(d).select().single();
    if (r.error) return toast(msgErro(r.error), 'erro'); toast('Disputa salva'); aoSalvar(r.data.id);
  };
  return (
    <Modal aberto titulo={f.id ? 'Editar disputa' : 'Nova disputa'} onFechar={() => setF(null)} largo>
      <form onSubmit={salvar} className="grid md:grid-cols-2 gap-4">
        <Campo rotulo="Modalidade *"><Selecao value={f.modalidade_id ?? ''} onChange={e => { const m = (mods ?? []).find((x: any) => x.id === e.target.value); setF({ ...f, modalidade_id: e.target.value, formato: m?.formato_padrao ?? f.formato, categoria_id: '' }); }}><option value="">—</option>{(mods ?? []).filter((m: any) => podeModalidade(perfil, m.id)).map((m: any) => <option key={m.id} value={m.id}>{m.nome}</option>)}</Selecao></Campo>
        <Campo rotulo="Naipe da modalidade"><Entrada list="dl-naipe-comp" maxLength={40} value={f.naipe ?? ''} onChange={e => set('naipe', e.target.value)} onBlur={e => set('naipe', normNaipe(e.target.value))} placeholder="Escolha ou escreva" /><datalist id="dl-naipe-comp">{Object.entries(NAIPES).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</datalist></Campo>
        <Campo rotulo="Categoria"><Selecao value={f.categoria_id ?? ''} onChange={e => set('categoria_id', e.target.value)}><option value="">—</option>{(cats ?? []).filter((c: any) => c.naipe === f.naipe).map((c: any) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
        <Campo rotulo="Nome exibido *" ajuda="Ex.: Masculino · Livre"><Entrada value={f.nome ?? ''} onChange={e => set('nome', e.target.value)} /></Campo>
        <Campo rotulo="Formato de disputa" className="md:col-span-2"><Selecao value={f.formato} onChange={e => set('formato', e.target.value)}>{Object.entries(FORMATOS).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</Selecao></Campo>
        {['fase_grupos', 'grupos_semi_final', 'grupos_quartas_semi_final'].includes(f.formato) && <>
          <Campo rotulo="Quantidade de grupos"><Entrada type="number" min={1} value={f.config.grupos ?? 2} onChange={e => setC('grupos', +e.target.value)} /></Campo>
          <Campo rotulo="Classificados por grupo"><Entrada type="number" min={1} value={f.config.classificados ?? 2} onChange={e => setC('classificados', +e.target.value)} /></Campo></>}
        {['fase_grupos', 'todos_contra_todos', 'grupos_semi_final', 'grupos_quartas_semi_final'].includes(f.formato) && <label className="flex gap-2 items-center text-sm font-semibold"><input type="checkbox" checked={!!f.config.returno} onChange={e => setC('returno', e.target.checked)} />Turno e returno</label>}
        {['eliminatoria_simples', 'grupos_semi_final', 'grupos_quartas_semi_final'].includes(f.formato) && <label className="flex gap-2 items-center text-sm font-semibold"><input type="checkbox" checked={f.config.terceiro !== false} onChange={e => setC('terceiro', e.target.checked)} />Disputa de 3º lugar</label>}
        {f.formato === 'suico' && <Campo rotulo="Número de rodadas"><Entrada type="number" min={1} value={f.config.rodadas ?? 5} onChange={e => setC('rodadas', +e.target.value)} /></Campo>}
        <Campo rotulo="Critérios de desempate (na ordem)" className="md:col-span-2">
          <div className="grid gap-1">{crit.map((c, i) => <div key={c} className="flex items-center gap-2 rounded border px-2 py-1 text-sm"><b>{i + 1}.</b>{CRITERIOS[c]}<span className="ml-auto" />
            <button type="button" disabled={!i} onClick={() => { const x = [...crit]; [x[i - 1], x[i]] = [x[i], x[i - 1]]; setC('desempate', x); }} aria-label="Subir">▲</button>
            <button type="button" onClick={() => setC('desempate', crit.filter(y => y !== c))} aria-label="Remover">✕</button></div>)}
            <Selecao value="" onChange={e => e.target.value && setC('desempate', [...crit, e.target.value])}><option value="">+ adicionar critério…</option>{(Object.keys(CRITERIOS) as Criterio[]).filter(c => !crit.includes(c)).map(c => <option key={c} value={c}>{CRITERIOS[c]}</option>)}</Selecao></div>
        </Campo>
        <label className="flex gap-2 items-center text-sm font-semibold"><input type="checkbox" checked={!!f.publicado} onChange={e => set('publicado', e.target.checked)} />Publicar no site</label>
        <div className="md:col-span-2 flex justify-end gap-2 border-t pt-3"><Botao type="button" variante="secundario" onClick={() => setF(null)}>Cancelar</Botao><Botao>Salvar</Botao></div>
      </form>
    </Modal>
  );
}

function PainelDisputa({ id, aoMudar, editar }: { id: string; aoMudar: () => void; editar: (c: any) => void }) {
  const toast = useToast(), confirmar = useConfirmar(); const { perfil } = useAuth();
  const [v, setV] = useState(0); const d = useCompeticao(id, v);
  const [aba, setAba] = useState<'participantes' | 'confrontos' | 'chave'>('chave');
  const recarregar = () => { setV(v + 1); aoMudar(); };
  if (!d?.comp) return <Carregando />;
  const c = d.comp, individual = c.modalidades?.tipo === 'individual';
  const pd = pode(perfil, 'criar_confrontos') || eAdmin(perfil);
  const semConfronto = ['marcas_tempos', 'pontuacao_acumulada'].includes(c.formato);

  const apagarTudo = async () => {
    await supabase.from('partidas').delete().eq('competicao_id', id);
    await supabase.from('grupos').delete().eq('competicao_id', id);
    await supabase.from('fases').delete().eq('competicao_id', id);
  };
  /** Grava o plano gerado: fases, grupos, partidas com links de avanço. */
  const gravar = async (participantes: string[]) => {
    const plano = gerarChave({ formato: c.formato as Formato, equipes: participantes, grupos: c.config?.grupos, classificados: c.config?.classificados, terceiro: c.config?.terceiro, returno: c.config?.returno });
    if (plano.avisos.length && !plano.partidas.length) return toast(plano.avisos.join(' '), 'erro');
    if (d.partidas.length && !(await confirmar('Já existem confrontos nesta disputa. Gerar de novo apaga os confrontos e resultados atuais (o histórico guarda o que havia). Continuar?'))) return;
    try {
      await apagarTudo();
      const fid = new Map(plano.fases.map(f => [f.key, uuid()])), gid = new Map(plano.grupos.map(g => [g.key, uuid()])), pid = new Map(plano.partidas.map(p => [p.key, uuid()]));
      if (plano.fases.length) { const r = await supabase.from('fases').insert(plano.fases.map(f => ({ id: fid.get(f.key), competicao_id: id, nome: f.nome, ordem: f.ordem, tipo: f.tipo }))); if (r.error) throw r.error; }
      if (plano.grupos.length) {
        let r = await supabase.from('grupos').insert(plano.grupos.map((g, i) => ({ id: gid.get(g.key), competicao_id: id, nome: g.nome, ordem: i }))); if (r.error) throw r.error;
        if (!individual) { r = await supabase.from('grupo_equipes').insert(plano.grupos.flatMap(g => g.equipes.map((e, i) => ({ grupo_id: gid.get(g.key), equipe_id: e, cabeca_chave: i === 0 })))); if (r.error) throw r.error; }
      }
      const lados = (x: string | null) => (individual ? { atleta: x, equipe: null } : { atleta: null, equipe: x });
      const linhas = plano.partidas.map(p => ({
        id: pid.get(p.key), competicao_id: id, fase_id: fid.get(p.fase) ?? null, grupo_id: p.grupo ? gid.get(p.grupo) : null, rodada: p.rodada ?? null, ordem: p.ordem, lado: p.lado,
        equipe_a_id: lados(p.a).equipe, equipe_b_id: lados(p.b).equipe, atleta_a_id: lados(p.a).atleta, atleta_b_id: lados(p.b).atleta,
        rotulo_a: p.rotuloA?.replace(/(mm\d+j\d+|wb\d+j\d+|lb\d+j\d+|terceiro|gf)/, k => `J${plano.partidas.findIndex(x => x.key === k) + 1}`) ?? null,
        rotulo_b: p.rotuloB?.replace(/(mm\d+j\d+|wb\d+j\d+|lb\d+j\d+|terceiro|gf)/, k => `J${plano.partidas.findIndex(x => x.key === k) + 1}`) ?? null,
        status: p.b === null && p.a && c.formato === 'suico' ? 'wo' : 'agendada', vencedor: p.b === null && p.a && c.formato === 'suico' ? 'a' : null,
      }));
      // insere sem links (FK para partidas ainda inexistentes) e depois liga
      let r = await supabase.from('partidas').insert(linhas); if (r.error) throw r.error;
      for (const p of plano.partidas) if (p.prox || p.perdProx) {
        r = await supabase.from('partidas').update({ proxima_partida_id: p.prox ? pid.get(p.prox.key) : null, proxima_vaga: p.prox?.vaga ?? null, perdedor_proxima_id: p.perdProx ? pid.get(p.perdProx.key) : null, perdedor_vaga: p.perdProx?.vaga ?? null }).eq('id', pid.get(p.key)!);
        if (r.error) throw r.error;
      }
      toast(`Chave gerada: ${plano.partidas.length} confrontos.${plano.avisos.length ? ' ' + plano.avisos.join(' ') : ''}`); recarregar(); setAba('chave');
    } catch (e) { toast(msgErro(e), 'erro'); }
  };

  /** Preenche o mata-mata com os classificados dos grupos (rótulos "1º Grupo A"). */
  const classificarGrupos = async () => {
    const abertos = d.partidas.filter(p => p.grupo_id && !FIM.includes(p.status));
    if (abertos.length && !(await confirmar(`Ainda há ${abertos.length} jogo(s) de grupo sem resultado. Classificar mesmo assim?`))) return;
    const pos = new Map<string, string>();
    for (const g of d.grupos) {
      const T = tabela(g.equipes.map(e => e.id), d.partidas.filter(p => p.grupo_id === g.id).map(p => ({ a: p.equipe_a_id, b: p.equipe_b_id, placarA: p.placar_a, placarB: p.placar_b, parciais: p.parciais, status: p.status, vencedor: p.vencedor as any })), c.modalidades?.regras?.pontos, c.config?.desempate);
      T.forEach((r, i) => pos.set(`${i + 1}º ${g.nome}`, r.id));
    }
    let n = 0;
    for (const p of d.partidas) {
      const upd: any = {};
      if (p.rotulo_a && pos.has(p.rotulo_a)) upd.equipe_a_id = pos.get(p.rotulo_a);
      if (p.rotulo_b && pos.has(p.rotulo_b)) upd.equipe_b_id = pos.get(p.rotulo_b);
      if (Object.keys(upd).length) { const r = await supabase.from('partidas').update(upd).eq('id', p.id); if (r.error) return toast(msgErro(r.error), 'erro'); n++; }
    }
    toast(n ? `${n} confronto(s) do mata-mata preenchidos pela classificação.` : 'Nenhum confronto aguardava classificados.'); recarregar();
  };

  /** Sistema suíço: gera a próxima rodada pela pontuação atual sem repetir adversários. */
  const proximaRodada = async () => {
    const rod = Math.max(0, ...d.partidas.map(p => p.rodada ?? 0));
    if (d.partidas.some(p => p.rodada === rod && !FIM.includes(p.status))) return toast(`Lance todos os resultados da rodada ${rod} antes.`, 'erro');
    if (c.config?.rodadas && rod >= c.config.rodadas) return toast('Todas as rodadas configuradas já foram geradas.', 'erro');
    const ids = [...new Set(d.partidas.flatMap(p => [p.atleta_a_id ?? p.equipe_a_id, p.atleta_b_id ?? p.equipe_b_id]).filter(Boolean) as string[])];
    const pts = c.modalidades?.regras?.pontos ?? { v: 1, e: 0.5, d: 0 };
    const jog = ids.map(x => {
      let pontos = 0; const adv: string[] = [];
      for (const p of d.partidas) {
        const a = (p as any).atleta_a_id ?? p.equipe_a_id, b = (p as any).atleta_b_id ?? p.equipe_b_id;
        if (a !== x && b !== x) continue;
        const lado = a === x ? 'a' : 'b'; adv.push((lado === 'a' ? b : a) ?? 'BYE');
        const ven = p.vencedor ?? (p.placar_a != null && p.placar_b != null ? (p.placar_a > p.placar_b ? 'a' : p.placar_b > p.placar_a ? 'b' : 'empate') : null);
        pontos += ven === lado ? pts.v : ven === 'empate' ? pts.e : ven ? pts.d : 0;
      }
      return { id: x, pontos, adversarios: adv };
    });
    const fase = d.fases[0]?.id ?? null;
    const pares = parearSuico(jog);
    const r = await supabase.from('partidas').insert(pares.map(([a, b], i) => ({ competicao_id: id, fase_id: fase, rodada: rod + 1, ordem: i,
      [individual ? 'atleta_a_id' : 'equipe_a_id']: a, [individual ? 'atleta_b_id' : 'equipe_b_id']: b, status: b ? 'agendada' : 'wo', vencedor: b ? null : 'a', rotulo_b: b ? null : 'BYE' })));
    if (r.error) return toast(msgErro(r.error), 'erro'); toast(`Rodada ${rod + 1} gerada`); recarregar();
  };

  return (
    <Cartao>
      <div className="flex flex-wrap gap-2 items-center mb-4">
        <div className="mr-auto"><div className="font-titulo text-3xl font-bold">{c.modalidades?.nome} · {c.nome}</div><div className="text-sm text-slate-500">{FORMATOS[c.formato as Formato]} · {rotNaipe(c.naipe)}{c.categorias?.nome ? ` · ${c.categorias.nome}` : ''} · {c.publicado ? <b className="text-emerald-700">publicada</b> : 'não publicada'}</div></div>
        {pd && <Botao variante="secundario" onClick={() => editar(c)}>Configurar</Botao>}
        {pd && <Botao variante="secundario" onClick={async () => { await supabase.from('competicoes').update({ publicado: !c.publicado }).eq('id', id); recarregar(); }}>{c.publicado ? 'Despublicar' : 'Publicar'}</Botao>}
        {pd && c.formato.startsWith('grupos_') && <Botao variante="secundario" onClick={classificarGrupos}>Classificar grupos → mata-mata</Botao>}
        {pd && c.formato === 'suico' && d.partidas.length > 0 && <Botao variante="secundario" onClick={proximaRodada}>Gerar próxima rodada</Botao>}
        {eAdmin(perfil) && <Botao variante="perigo" onClick={async () => { if (await confirmar('Excluir esta disputa com todos os confrontos e resultados? (o histórico guarda o registro)')) { await apagarTudo(); await supabase.from('competicoes').delete().eq('id', id); aoMudar(); location.reload(); } }}>Excluir</Botao>}
      </div>
      <div className="flex gap-2 mb-4 flex-wrap">{(semConfronto ? [['participantes', 'Provas']] : [['chave', 'Chave'], ['participantes', 'Participantes e geração'], ['confrontos', 'Confrontos (edição manual)']]).map(([k, r]) => <Botao key={k} variante={aba === k ? 'primario' : 'secundario'} onClick={() => setAba(k as any)}>{r}</Botao>)}</div>
      {semConfronto ? <ProvasDaDisputa comp={c} editar={pd} /> : <>
        {aba === 'chave' && (d.partidas.length ? <ChaveVisual titulo={`${c.modalidades?.nome} · ${c.nome}`} fases={d.fases} partidas={d.partidas} grupos={d.grupos} pts={c.modalidades?.regras?.pontos} criterios={c.config?.desempate} /> : <Vazio>Nenhum confronto. Use "Participantes e geração".</Vazio>)}
        {aba === 'participantes' && <Participantes comp={c} individual={individual} gerar={gravar} podeGerar={pd} />}
        {aba === 'confrontos' && <ConfrontosManuais d={d} individual={individual} editar={pd} recarregar={recarregar} />}
      </>}
    </Cartao>
  );
}

function Participantes({ comp, individual, gerar, podeGerar }: { comp: any; individual: boolean; gerar: (ids: string[]) => void; podeGerar: boolean }) {
  const [L, setL] = useState<{ id: string; nome: string }[] | null>(null); const [sel, setSel] = useState<string[]>([]);
  useEffect(() => {
    (async () => {
      if (individual) {
        let q = supabase.from('inscricoes').select('atleta_id, atletas!inner(nome, naipe, status, evento_id, instituicoes(sigla))').eq('modalidade_id', comp.modalidade_id).eq('atletas.evento_id', comp.evento_id);
        if (comp.categoria_id) q = q.eq('categoria_id', comp.categoria_id);
        const { data } = await q;
        setL((data ?? []).filter((i: any) => !i.atletas.naipe || i.atletas.naipe === comp.naipe || comp.naipe === 'misto').map((i: any) => ({ id: i.atleta_id, nome: `${i.atletas.nome} (${i.atletas.instituicoes?.sigla ?? ''})${i.atletas.status !== 'aprovada' ? ' · não aprovado' : ''}` })));
      } else {
        let q = supabase.from('equipes').select('id, nome, status, instituicoes(sigla)').eq('evento_id', comp.evento_id).eq('modalidade_id', comp.modalidade_id).eq('naipe', comp.naipe);
        if (comp.categoria_id) q = q.eq('categoria_id', comp.categoria_id);
        const { data } = await q.order('nome');
        setL((data ?? []).map((e: any) => ({ id: e.id, nome: `${e.nome}${e.status !== 'aprovada' ? ' · não aprovada' : ''}` })));
      }
    })();
  }, [comp, individual]);
  useEffect(() => { if (L) setSel(L.filter(x => !x.nome.includes('não aprovad')).map(x => x.id)); }, [L]);
  if (!L) return <Carregando />;
  const mover = (i: number, d: number) => { const x = [...sel]; [x[i], x[i + d]] = [x[i + d], x[i]]; setSel(x); };
  const sortear = () => setSel(s => [...s].sort(() => Math.random() - 0.5));
  const nome = (id: string) => L.find(x => x.id === id)?.nome;
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div><h3 className="font-bold mb-2">Inscritos ({L.length})</h3>{!L.length ? <Vazio>Nenhuma {individual ? 'inscrição de atleta' : 'equipe'} nesta modalidade/naipe/categoria.</Vazio> :
        <div className="grid gap-1">{L.map(x => <label key={x.id} className="flex gap-2 items-center text-sm rounded border px-2 py-1.5"><input type="checkbox" checked={sel.includes(x.id)} onChange={e => setSel(e.target.checked ? [...sel, x.id] : sel.filter(y => y !== x.id))} />{x.nome}</label>)}</div>}</div>
      <div><h3 className="font-bold mb-2">Ordem dos cabeças de chave</h3><p className="text-xs text-slate-500 mb-2">O 1º é o principal cabeça de chave. Nos grupos, os primeiros são distribuídos um em cada grupo.</p>
        <div className="grid gap-1 mb-3">{sel.map((id, i) => <div key={id} className="flex items-center gap-2 rounded border px-2 py-1 text-sm"><b className="w-6">{i + 1}</b><span className="flex-1">{nome(id)}</span><button disabled={!i} onClick={() => mover(i, -1)} aria-label="Subir">▲</button><button disabled={i === sel.length - 1} onClick={() => mover(i, 1)} aria-label="Descer">▼</button></div>)}</div>
        {podeGerar && <div className="flex gap-2 flex-wrap"><Botao variante="secundario" onClick={sortear}>Sortear ordem</Botao><Botao onClick={() => gerar(sel)} disabled={sel.length < 2}>Gerar chaveamento automático</Botao></div>}</div>
    </div>
  );
}

/** Edição manual: troca equipes, fases, grupos, ordem, datas; cria e exclui confrontos e fases. */
function ConfrontosManuais({ d, individual, editar, recarregar }: { d: NonNullable<ReturnType<typeof useCompeticao>>; individual: boolean; editar: boolean; recarregar: () => void }) {
  const toast = useToast(), confirmar = useConfirmar(); const [f, setF] = useState<any>(null);
  const [partic, setPartic] = useState<{ id: string; nome: string }[]>([]);
  const locais = useLista('locais', 'id, nome, quadras', undefined, 'nome');
  const c = d.comp;
  useEffect(() => {
    if (individual) supabase.from('inscricoes').select('atleta_id, atletas(nome)').eq('modalidade_id', c.modalidade_id).then(r => setPartic((r.data ?? []).map((i: any) => ({ id: i.atleta_id, nome: i.atletas?.nome }))));
    else supabase.from('equipes').select('id, nome').eq('evento_id', c.evento_id).eq('modalidade_id', c.modalidade_id).eq('naipe', c.naipe).order('nome').then(r => setPartic(r.data ?? []));
  }, [c, individual]);
  const kA = individual ? 'atleta_a_id' : 'equipe_a_id', kB = individual ? 'atleta_b_id' : 'equipe_b_id';
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v === '' ? null : v }));
  const salvar = async () => {
    const campos = ['fase_id', 'grupo_id', 'rodada', 'ordem', kA, kB, 'rotulo_a', 'rotulo_b', 'data', 'hora', 'local_id', 'quadra', 'status', 'observacao', 'proxima_partida_id', 'proxima_vaga', 'perdedor_proxima_id', 'perdedor_vaga', 'publicado'];
    const dados: any = Object.fromEntries(campos.map(k => [k, f[k] ?? null])); dados.competicao_id = c.id; dados.ordem = dados.ordem ?? 0; dados.status = dados.status ?? 'agendada'; dados.publicado = f.publicado !== false;
    const r = f.id ? await supabase.from('partidas').update(dados).eq('id', f.id) : await supabase.from('partidas').insert(dados);
    if (r.error) return toast(msgErro(r.error), 'erro'); toast('Confronto salvo'); setF(null); recarregar();
  };
  const nomeP = (p: any, l: 'a' | 'b') => (l === 'a' ? p.a?.nome : p.b?.nome) ?? (l === 'a' ? p.rotulo_a : p.rotulo_b) ?? '—';
  const jogos = d.partidas.map((p, i) => ({ ...p, n: i + 1 }));
  return (
    <div>
      {editar && <div className="flex gap-2 mb-3 flex-wrap"><Botao onClick={() => setF({ status: 'agendada', publicado: true, fase_id: d.fases[0]?.id })}>+ Confronto</Botao>
        <FasesGrupos d={d} recarregar={recarregar} individual={individual} partic={partic} /></div>}
      {!jogos.length ? <Vazio>Nenhum confronto.</Vazio> : <Tabela colunas={['J', 'Fase / grupo', 'Rod.', 'Confronto', 'Data', 'Próximo', 'Situação', '']}>{jogos.map(p => (
        <tr key={p.id}><td className="px-3 py-2 font-bold">{p.n}</td><td className="px-3 py-2">{d.fases.find(x => x.id === p.fase_id)?.nome}{p.grupo_id ? ` · ${d.grupos.find(g => g.id === p.grupo_id)?.nome}` : ''}</td><td className="px-3 py-2">{p.rodada}</td>
          <td className="px-3 py-2 font-semibold">{nomeP(p, 'a')} <span className="text-slate-400">x</span> {nomeP(p, 'b')}</td><td className="px-3 py-2 whitespace-nowrap">{fData((p as any).data)} {fHora((p as any).hora)}</td>
          <td className="px-3 py-2 text-xs">{(p as any).proxima_partida_id ? `J${jogos.find(x => x.id === (p as any).proxima_partida_id)?.n} (${(p as any).proxima_vaga})` : ''}</td>
          <td className="px-3 py-2"><Selo status={p.status} rotulo={STATUS_PARTIDA[p.status]} /></td>
          <td className="px-3 py-2"><div className="flex gap-1 justify-end">{editar && <><Botao variante="secundario" onClick={() => setF({ ...p })}>Editar</Botao><Botao variante="perigo" onClick={async () => { if (await confirmar(`Excluir o confronto J${p.n}?`)) { const r = await supabase.from('partidas').delete().eq('id', p.id); if (r.error) toast(msgErro(r.error), 'erro'); recarregar(); } }}>Excluir</Botao></>}</div></td></tr>))}</Tabela>}
      <Modal aberto={!!f} titulo={f?.id ? 'Editar confronto' : 'Novo confronto'} onFechar={() => setF(null)} largo>
        {f && <div className="grid md:grid-cols-2 gap-4">
          <Campo rotulo="Fase"><Selecao value={f.fase_id ?? ''} onChange={e => set('fase_id', e.target.value)}><option value="">—</option>{d.fases.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao></Campo>
          <Campo rotulo="Grupo"><Selecao value={f.grupo_id ?? ''} onChange={e => set('grupo_id', e.target.value)}><option value="">—</option>{d.grupos.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao></Campo>
          <Campo rotulo={individual ? 'Atleta A' : 'Equipe A'}><Selecao value={f[kA] ?? ''} onChange={e => set(kA, e.target.value)}><option value="">A definir</option>{partic.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao></Campo>
          <Campo rotulo={individual ? 'Atleta B' : 'Equipe B'}><Selecao value={f[kB] ?? ''} onChange={e => set(kB, e.target.value)}><option value="">A definir</option>{partic.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao></Campo>
          <Campo rotulo="Rótulo A (quando a definir)"><Entrada value={f.rotulo_a ?? ''} onChange={e => set('rotulo_a', e.target.value)} placeholder="1º Grupo A" /></Campo>
          <Campo rotulo="Rótulo B"><Entrada value={f.rotulo_b ?? ''} onChange={e => set('rotulo_b', e.target.value)} placeholder="Vencedor J3" /></Campo>
          <Campo rotulo="Rodada"><Entrada type="number" value={f.rodada ?? ''} onChange={e => set('rodada', e.target.value ? +e.target.value : null)} /></Campo>
          <Campo rotulo="Ordem na fase"><Entrada type="number" value={f.ordem ?? 0} onChange={e => set('ordem', +e.target.value)} /></Campo>
          <Campo rotulo="Data"><Entrada type="date" value={f.data ?? ''} onChange={e => set('data', e.target.value)} /></Campo>
          <Campo rotulo="Hora"><Entrada type="time" value={(f.hora ?? '').slice(0, 5)} onChange={e => set('hora', e.target.value)} /></Campo>
          <Campo rotulo="Local"><Selecao value={f.local_id ?? ''} onChange={e => set('local_id', e.target.value)}><option value="">—</option>{(locais ?? []).map((l: any) => <option key={l.id} value={l.id}>{l.nome}</option>)}</Selecao></Campo>
          <Campo rotulo="Quadra"><Selecao value={f.quadra ?? ''} onChange={e => set('quadra', e.target.value)}><option value="">—</option>{((locais ?? []).find((l: any) => l.id === f.local_id)?.quadras ?? []).map((q: string) => <option key={q}>{q}</option>)}</Selecao></Campo>
          <Campo rotulo="Vencedor avança para"><Selecao value={f.proxima_partida_id ?? ''} onChange={e => set('proxima_partida_id', e.target.value)}><option value="">—</option>{jogos.filter(x => x.id !== f.id).map(x => <option key={x.id} value={x.id}>J{x.n} · {nomeP(x, 'a')} x {nomeP(x, 'b')}</option>)}</Selecao></Campo>
          <Campo rotulo="Na vaga"><Selecao value={f.proxima_vaga ?? ''} onChange={e => set('proxima_vaga', e.target.value)}><option value="">—</option><option value="a">A</option><option value="b">B</option></Selecao></Campo>
          <Campo rotulo="Perdedor vai para"><Selecao value={f.perdedor_proxima_id ?? ''} onChange={e => set('perdedor_proxima_id', e.target.value)}><option value="">—</option>{jogos.filter(x => x.id !== f.id).map(x => <option key={x.id} value={x.id}>J{x.n} · {nomeP(x, 'a')} x {nomeP(x, 'b')}</option>)}</Selecao></Campo>
          <Campo rotulo="Na vaga"><Selecao value={f.perdedor_vaga ?? ''} onChange={e => set('perdedor_vaga', e.target.value)}><option value="">—</option><option value="a">A</option><option value="b">B</option></Selecao></Campo>
          <Campo rotulo="Situação"><Selecao value={f.status ?? 'agendada'} onChange={e => set('status', e.target.value)}>{Object.entries(STATUS_PARTIDA).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</Selecao></Campo>
          <Campo rotulo="Observação"><Entrada value={f.observacao ?? ''} onChange={e => set('observacao', e.target.value)} /></Campo>
          <div className="md:col-span-2 flex justify-end gap-2 border-t pt-3"><Botao variante="secundario" onClick={() => setF(null)}>Cancelar</Botao><Botao onClick={salvar}>Salvar</Botao></div>
        </div>}
      </Modal>
    </div>
  );
}

function FasesGrupos({ d, recarregar, individual, partic }: { d: NonNullable<ReturnType<typeof useCompeticao>>; recarregar: () => void; individual: boolean; partic: { id: string; nome: string }[] }) {
  const [ab, setAb] = useState(false); const toast = useToast();
  const [gSel, setGSel] = useState('');
  return (<>
    <Botao variante="secundario" onClick={() => setAb(true)}>Fases e grupos</Botao>
    <Modal aberto={ab} titulo="Fases e grupos" onFechar={() => { setAb(false); recarregar(); }} largo>
      <h3 className="font-bold mb-2">Fases</h3>
      <Crud tabela="fases" titulo="Fase" filtro={{ competicao_id: d.comp.id }} ordem={{ col: 'ordem' }} padroes={{ tipo: 'mata_mata', ordem: d.fases.length }} campos={[
        { k: 'nome', rotulo: 'Nome', obrigatorio: true, lista: true }, { k: 'ordem', rotulo: 'Ordem', tipo: 'numero', lista: true },
        { k: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: { grupos: 'Grupos', mata_mata: 'Mata-mata', rodadas: 'Rodadas' }, lista: true }]} />
      <h3 className="font-bold mt-6 mb-2">Grupos</h3>
      <Crud tabela="grupos" titulo="Grupo" filtro={{ competicao_id: d.comp.id }} ordem={{ col: 'ordem' }} padroes={{ ordem: d.grupos.length }} campos={[{ k: 'nome', rotulo: 'Nome', obrigatorio: true, lista: true }, { k: 'ordem', rotulo: 'Ordem', tipo: 'numero', lista: true }]}
        acoes={g => <Botao variante="secundario" onClick={() => setGSel(g.id)}>Equipes</Botao>} />
      {gSel && !individual && <div className="mt-4 rounded-lg border p-3"><h4 className="font-bold mb-2">Equipes do grupo · {d.grupos.find(g => g.id === gSel)?.nome}</h4>
        <div className="grid sm:grid-cols-2 gap-1">{partic.map(p => { const dentro = d.grupos.find(g => g.id === gSel)?.equipes.some(e => e.id === p.id);
          return <label key={p.id} className="flex gap-2 text-sm items-center"><input type="checkbox" defaultChecked={dentro} onChange={async e => {
            const r = e.target.checked ? await supabase.from('grupo_equipes').insert({ grupo_id: gSel, equipe_id: p.id }) : await supabase.from('grupo_equipes').delete().eq('grupo_id', gSel).eq('equipe_id', p.id);
            if (r.error) toast(msgErro(r.error), 'erro');
          }} />{p.nome}</label>; })}</div></div>}
    </Modal>
  </>);
}

/** Provas (atletismo, natação, pontuação acumulada). */
function ProvasDaDisputa({ comp, editar }: { comp: any; editar: boolean }) {
  return <Crud tabela="provas" titulo="Prova" filtro={{ competicao_id: comp.id }} ordem={{ col: 'data' }} podeCriar={editar} podeEditar={editar} podeExcluir={editar}
    padroes={{ etapa: 'Final', unidade: comp.modalidades?.regras?.unidade ?? 's', maior_melhor: !!comp.modalidades?.regras?.maior_melhor, status: 'agendada', publicado: true }}
    campos={[
      { k: 'nome', rotulo: 'Prova', obrigatorio: true, lista: true, ajuda: 'Ex.: 100m rasos, 50m livre, salto em distância' },
      { k: 'etapa', rotulo: 'Etapa', tipo: 'select', opcoes: Object.fromEntries(['Eliminatória', 'Série', 'Semifinal', 'Final', 'Final B', 'Rodada'].map(x => [x, x])), lista: true },
      { k: 'bateria', rotulo: 'Bateria / série nº', tipo: 'numero', lista: true }, { k: 'data', rotulo: 'Data', tipo: 'data', lista: true }, { k: 'hora', rotulo: 'Hora', tipo: 'hora', lista: true },
      { k: 'local_id', rotulo: 'Local', tipo: 'ref', ref: { tabela: 'locais', rotulo: 'nome' } }, { k: 'unidade', rotulo: 'Unidade da marca', ajuda: 's (tempo), m (distância), pts' },
      { k: 'maior_melhor', rotulo: 'Maior marca vence (saltos, lançamentos)', tipo: 'bool' }, { k: 'status', rotulo: 'Situação', tipo: 'select', opcoes: STATUS_PARTIDA, lista: true }, { k: 'publicado', rotulo: 'Publicada', tipo: 'bool' },
    ]} />;
}

// ------------------------------------------------------------------ programação (todas as partidas)
export function Programacao() {
  const { perfil } = useAuth(); const toast = useToast(); const L0 = useCompeticoes(0);
  const [ps, setPs] = useState<any[] | null>(null), [comp, setComp] = useState(''), [dia, setDia] = useState(''), [st, setSt] = useState(''), [f, setF] = useState<any>(null), [v, setV] = useState(0);
  const locais = useLista('locais', 'id, nome, quadras', undefined, 'nome');
  useEffect(() => {
    if (!L0) return;
    const ids = comp ? [comp] : L0.map(c => c.id); if (!ids.length) { setPs([]); return; }
    let q = supabase.from('partidas').select(SEL_PARTIDA).in('competicao_id', ids).order('data').order('hora');
    if (dia) q = q.eq('data', dia); if (st) q = q.eq('status', st);
    q.then(r => setPs((r.data ?? []).map(normalizarPartida)));
  }, [L0, comp, dia, st, v]);
  const salvar = async () => {
    const r = await supabase.from('partidas').update({ data: f.data || null, hora: f.hora || null, local_id: f.local_id || null, quadra: f.quadra || null, status: f.status, observacao: f.observacao || null, publicado: f.publicado }).eq('id', f.id);
    if (r.error) return toast(msgErro(r.error), 'erro'); toast('Programação atualizada'); setF(null); setV(v + 1);
  };
  return (<div>
    <Titulo sobre="Datas, horários e locais">Programação</Titulo>
    <div className="grid sm:grid-cols-3 gap-3 mb-4">
      <Selecao value={comp} onChange={e => setComp(e.target.value)} aria-label="Disputa"><option value="">Todas as disputas</option>{(L0 ?? []).map(c => <option key={c.id} value={c.id}>{c.modalidades?.nome} · {c.nome}</option>)}</Selecao>
      <Entrada type="date" value={dia} onChange={e => setDia(e.target.value)} aria-label="Dia" />
      <Selecao value={st} onChange={e => setSt(e.target.value)} aria-label="Situação"><option value="">Todas as situações</option>{Object.entries(STATUS_PARTIDA).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</Selecao>
    </div>
    <p className="text-xs text-slate-500 mb-3">Provas individuais (atletismo, natação) são programadas em Chaveamentos → disputa → Provas.</p>
    {!ps ? <Carregando /> : !ps.length ? <Vazio>Nenhuma partida.</Vazio> : <Tabela colunas={['Data', 'Hora', 'Disputa', 'Confronto', 'Local', 'Situação', '']}>{ps.map(p => (
      <tr key={p.id}><td className="px-3 py-2 whitespace-nowrap">{fData(p.data) || <span className="text-amber-700">sem data</span>}</td><td className="px-3 py-2">{fHora(p.hora)}</td><td className="px-3 py-2">{p.competicoes?.modalidades?.nome} · {p.competicoes?.nome}{p.fases?.nome ? ` · ${p.fases.nome}` : ''}</td>
        <td className="px-3 py-2 font-semibold">{p.a?.nome ?? p.rotulo_a ?? '?'} x {p.b?.nome ?? p.rotulo_b ?? '?'}</td><td className="px-3 py-2">{p.locais?.nome}{p.quadra ? ` · ${p.quadra}` : ''}</td>
        <td className="px-3 py-2"><Selo status={p.status} rotulo={STATUS_PARTIDA[p.status]} /></td>
        <td className="px-3 py-2 text-right">{podeModalidade(perfil, p.competicoes?.modalidade_id) && <Botao variante="secundario" onClick={() => setF({ ...p })}>Editar</Botao>}</td></tr>))}</Tabela>}
    <Modal aberto={!!f} titulo="Programar partida" onFechar={() => setF(null)}>{f && <div className="grid sm:grid-cols-2 gap-4">
      <Campo rotulo="Data"><Entrada type="date" value={f.data ?? ''} onChange={e => setF({ ...f, data: e.target.value })} /></Campo>
      <Campo rotulo="Hora"><Entrada type="time" value={(f.hora ?? '').slice(0, 5)} onChange={e => setF({ ...f, hora: e.target.value })} /></Campo>
      <Campo rotulo="Local"><Selecao value={f.local_id ?? ''} onChange={e => setF({ ...f, local_id: e.target.value, quadra: '' })}><option value="">—</option>{(locais ?? []).map((l: any) => <option key={l.id} value={l.id}>{l.nome}</option>)}</Selecao></Campo>
      <Campo rotulo="Quadra"><Selecao value={f.quadra ?? ''} onChange={e => setF({ ...f, quadra: e.target.value })}><option value="">—</option>{((locais ?? []).find((l: any) => l.id === f.local_id)?.quadras ?? []).map((q: string) => <option key={q}>{q}</option>)}</Selecao></Campo>
      <Campo rotulo="Situação"><Selecao value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>{['agendada', 'em_andamento', 'adiada', 'cancelada'].concat(FIM.includes(f.status) ? [f.status] : []).map(k => <option key={k} value={k}>{STATUS_PARTIDA[k]}</option>)}</Selecao></Campo>
      <label className="flex gap-2 items-center text-sm font-semibold self-end min-h-[42px]"><input type="checkbox" checked={f.publicado !== false} onChange={e => setF({ ...f, publicado: e.target.checked })} />Visível no site</label>
      <Campo rotulo="Observação (motivo do adiamento, etc.)" className="sm:col-span-2"><Entrada value={f.observacao ?? ''} onChange={e => setF({ ...f, observacao: e.target.value })} /></Campo>
      <div className="sm:col-span-2 flex justify-end gap-2"><Botao variante="secundario" onClick={() => setF(null)}>Cancelar</Botao><Botao onClick={salvar}>Salvar</Botao></div>
    </div>}</Modal>
  </div>);
}

// ------------------------------------------------------------------ resultados
export function Resultados() {
  const { perfil } = useAuth(); const L0 = useCompeticoes(0); const [comp, setComp] = useState(''); const [v, setV] = useState(0);
  const [pend, setPend] = useState(true); const [f, setF] = useState<any>(null), [pr, setPr] = useState<any>(null);
  useEffect(() => { if (!comp && L0?.length) setComp(L0[0].id); }, [L0, comp]);
  const d = useCompeticao(comp || null, v);
  const validar = pode(perfil, 'validar_resultados');
  const lista = useMemo(() => (d?.partidas ?? []).map((p, i) => ({ ...p, n: i + 1 })).filter(p => (p.a || (p as any).atleta_a_id) && (p.b || (p as any).atleta_b_id) && (!pend || p.status !== 'validada')), [d, pend]);
  return (<div>
    <Titulo sobre="Lançamento, correção e validação">Resultados</Titulo>
    <div className="flex gap-3 flex-wrap mb-4 items-center">
      <Selecao value={comp} onChange={e => setComp(e.target.value)} className="max-w-md" aria-label="Disputa">{(L0 ?? []).map(c => <option key={c.id} value={c.id}>{c.modalidades?.nome} · {c.nome}</option>)}</Selecao>
      <label className="flex gap-2 items-center text-sm font-semibold"><input type="checkbox" checked={pend} onChange={e => setPend(e.target.checked)} />Só os não validados</label>
    </div>
    {!d ? (L0?.length === 0 ? <Vazio>Nenhuma disputa.</Vazio> : <Carregando />) : ['marcas_tempos', 'pontuacao_acumulada'].includes(d.comp.formato) ? (
      !d.provas.length ? <Vazio>Cadastre as provas em Chaveamentos.</Vazio> : <div className="grid gap-2">{d.provas.map(p => <Cartao key={p.id} className="flex items-center gap-3 flex-wrap"><div className="mr-auto"><b>{p.nome}</b> · {p.etapa}{p.bateria ? ` · bateria ${p.bateria}` : ''}<div className="text-xs text-slate-500">{fData(p.data)} {fHora(p.hora)} · {(p.resultados_prova ?? []).length} atleta(s)</div></div><Selo status={p.status} rotulo={STATUS_PARTIDA[p.status]} /><Botao onClick={() => setPr(p)}>Lançar marcas</Botao></Cartao>)}</div>
    ) : !lista.length ? <Vazio>Nenhum confronto com os dois lados definidos{pend ? ' aguardando validação' : ''}.</Vazio> :
      <Tabela colunas={['J', 'Fase', 'Confronto', 'Placar', 'Situação', '']}>{lista.map(p => (
        <tr key={p.id}><td className="px-3 py-2 font-bold">{p.n}</td><td className="px-3 py-2">{d.fases.find(x => x.id === p.fase_id)?.nome}{p.grupo_id ? ` · ${d.grupos.find(g => g.id === p.grupo_id)?.nome}` : ''}{p.rodada ? ` · R${p.rodada}` : ''}</td>
          <td className="px-3 py-2 font-semibold">{p.a?.nome} x {p.b?.nome}</td><td className="px-3 py-2 font-bold">{p.placar_a ?? ''}{p.placar_a != null ? ' x ' : ''}{p.placar_b ?? ''}</td>
          <td className="px-3 py-2"><Selo status={p.status} rotulo={STATUS_PARTIDA[p.status]} /></td><td className="px-3 py-2 text-right"><Botao onClick={() => setF({ ...p })}>{FIM.includes(p.status) ? 'Corrigir' : 'Lançar'}</Botao></td></tr>))}</Tabela>}
    {f && d && <LancarPlacar p={f} regras={d.comp.modalidades?.regras ?? {}} podeValidar={validar} fechar={ok => { setF(null); if (ok) setV(v + 1); }} />}
    {pr && d && <LancarProva prova={pr} comp={d.comp} podeValidar={validar} fechar={ok => { setPr(null); if (ok) setV(v + 1); }} />}
  </div>);
}

function LancarPlacar({ p, regras, podeValidar, fechar }: { p: any; regras: any; podeValidar: boolean; fechar: (ok: boolean) => void }) {
  const toast = useToast();
  const [pa, setPa] = useState<string>(p.placar_a ?? ''), [pb, setPb] = useState<string>(p.placar_b ?? '');
  const [parc, setParc] = useState<{ a: number | ''; b: number | '' }[]>(p.parciais?.length ? p.parciais : regras.sets ? [{ a: '', b: '' }, { a: '', b: '' }] : regras.periodos ? Array.from({ length: regras.periodos }, () => ({ a: '', b: '' })) : []);
  const [ven, setVen] = useState<string>(p.vencedor ?? ''), [obs, setObs] = useState(p.observacao ?? '');
  const aplicarParciais = () => {
    const ok = parc.filter(s => s.a !== '' && s.b !== '');
    if (regras.sets) { setPa(String(ok.filter(s => +s.a > +s.b).length)); setPb(String(ok.filter(s => +s.b > +s.a).length)); }
    else { setPa(String(ok.reduce((t, s) => t + +s.a, 0))); setPb(String(ok.reduce((t, s) => t + +s.b, 0))); }
  };
  const salvar = async (status: string) => {
    if (status !== 'wo' && (pa === '' || pb === '')) return toast('Informe o placar.', 'erro');
    if (+pa === +pb && !ven && p.proxima_partida_id) return toast('Empate em confronto eliminatório: escolha o vencedor (pênaltis, prorrogação…).', 'erro');
    if (status === 'wo' && !ven) return toast('No W.O., escolha quem venceu.', 'erro');
    const r = await supabase.from('partidas').update({ placar_a: pa === '' ? null : +pa, placar_b: pb === '' ? null : +pb, parciais: parc.filter(s => s.a !== '' && s.b !== '').map(s => ({ a: +s.a, b: +s.b })), vencedor: ven || null, observacao: obs || null, status }).eq('id', p.id);
    if (r.error) return toast(msgErro(r.error), 'erro');
    toast(status === 'validada' ? 'Resultado validado e publicado. A chave foi atualizada.' : 'Resultado salvo'); fechar(true);
  };
  return (
    <Modal aberto titulo={`${p.a?.nome} x ${p.b?.nome}`} onFechar={() => fechar(false)}>
      <div className="grid gap-4">
        {parc.length > 0 && <div><div className="text-sm font-semibold text-slate-600 mb-1">{regras.sets ? 'Sets' : 'Períodos'}</div>
          <div className="grid gap-1">{parc.map((s, i) => <div key={i} className="flex gap-2 items-center"><span className="w-16 text-sm">{regras.sets ? 'Set' : 'Período'} {i + 1}</span>
            <Entrada type="number" value={s.a} onChange={e => setParc(parc.map((x, j) => j === i ? { ...x, a: e.target.value === '' ? '' : +e.target.value } : x))} aria-label={`A ${i + 1}`} />
            <span>×</span><Entrada type="number" value={s.b} onChange={e => setParc(parc.map((x, j) => j === i ? { ...x, b: e.target.value === '' ? '' : +e.target.value } : x))} aria-label={`B ${i + 1}`} />
            <button onClick={() => setParc(parc.filter((_, j) => j !== i))} aria-label="Remover">✕</button></div>)}</div>
          <div className="flex gap-2 mt-2"><Botao variante="secundario" onClick={() => setParc([...parc, { a: '', b: '' }])}>+ {regras.sets ? 'set' : 'período'}</Botao><Botao variante="secundario" onClick={aplicarParciais}>{regras.sets ? 'Calcular sets vencidos' : 'Somar períodos'}</Botao></div></div>}
        {!parc.length && <Botao variante="secundario" onClick={() => setParc([{ a: '', b: '' }])}>+ Parciais</Botao>}
        <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-end">
          <Campo rotulo={p.a?.nome}><Entrada type="number" value={pa} onChange={e => setPa(e.target.value)} className="text-2xl font-bold text-center" /></Campo><span className="pb-3">×</span>
          <Campo rotulo={p.b?.nome}><Entrada type="number" value={pb} onChange={e => setPb(e.target.value)} className="text-2xl font-bold text-center" /></Campo>
        </div>
        <Campo rotulo="Vencedor" ajuda="Deixe automático para decidir pelo placar."><Selecao value={ven} onChange={e => setVen(e.target.value)}><option value="">Automático pelo placar</option><option value="a">{p.a?.nome}</option><option value="b">{p.b?.nome}</option><option value="empate">Empate</option></Selecao></Campo>
        <Campo rotulo="Observação"><Texto rows={2} value={obs} onChange={e => setObs(e.target.value)} /></Campo>
        <div className="flex flex-wrap gap-2 justify-end">
          <Botao variante="secundario" onClick={() => salvar('em_andamento')}>Em andamento</Botao><Botao variante="secundario" onClick={() => salvar('wo')}>W.O.</Botao>
          <Botao variante="secundario" onClick={() => salvar('finalizada')}>Salvar (finalizada)</Botao>{podeValidar && <Botao onClick={() => salvar('validada')}>Validar e publicar</Botao>}
        </div>
      </div>
    </Modal>
  );
}

function LancarProva({ prova, comp, podeValidar, fechar }: { prova: any; comp: any; podeValidar: boolean; fechar: (ok: boolean) => void }) {
  const toast = useToast();
  const [L, setL] = useState<any[]>((prova.resultados_prova ?? []).map((r: any) => ({ ...r })));
  const [insc, setInsc] = useState<{ id: string; nome: string }[]>([]); const [add, setAdd] = useState('');
  useEffect(() => {
    let q = supabase.from('inscricoes').select('atleta_id, atletas!inner(nome, naipe, evento_id, instituicoes(sigla))').eq('modalidade_id', comp.modalidade_id).eq('atletas.evento_id', comp.evento_id);
    if (comp.categoria_id) q = q.eq('categoria_id', comp.categoria_id);
    q.then(r => setInsc((r.data ?? []).filter((i: any) => !i.atletas.naipe || i.atletas.naipe === comp.naipe || comp.naipe === 'misto').map((i: any) => ({ id: i.atleta_id, nome: `${i.atletas.nome} (${i.atletas.instituicoes?.sigla ?? ''})` }))));
  }, [comp]);
  const nome = (id: string) => insc.find(i => i.id === id)?.nome ?? L.find(r => r.atleta_id === id)?.atletas?.nome ?? '';
  const rk = rankingProva(L.map(r => ({ ...r, id: r.atleta_id })), prova.maior_melhor);
  const salvar = async (status: string) => {
    for (const r of L) if (r.marca && marcaParaNumero(r.marca) == null && !r.observacao) return toast(`Marca inválida para ${nome(r.atleta_id)}. Use 11.21, 1:02.34 ou 6,42 — ou preencha DNF/DQ em Obs.`, 'erro');
    const linhas = rk.map(r => ({ prova_id: prova.id, atleta_id: r.atleta_id, raia: r.raia ?? null, marca: r.marca || null, marca_valor: r.valor, colocacao: r.colocacao, observacao: r.observacao || null }));
    const del = await supabase.from('resultados_prova').delete().eq('prova_id', prova.id); if (del.error) return toast(msgErro(del.error), 'erro');
    if (linhas.length) { const ins = await supabase.from('resultados_prova').insert(linhas); if (ins.error) return toast(msgErro(ins.error), 'erro'); }
    await supabase.from('provas').update({ status }).eq('id', prova.id);
    toast('Marcas salvas e colocações calculadas'); fechar(true);
  };
  const set = (id: string, k: string, v: any) => setL(L.map(r => r.atleta_id === id ? { ...r, [k]: v } : r));
  return (
    <Modal aberto titulo={`${prova.nome} · ${prova.etapa}`} onFechar={() => fechar(false)} largo>
      <div className="flex gap-2 mb-3"><Selecao value={add} onChange={e => setAdd(e.target.value)}><option value="">Adicionar atleta inscrito…</option>{insc.filter(i => !L.some(r => r.atleta_id === i.id)).map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}</Selecao>
        <Botao onClick={() => { if (add) { setL([...L, { atleta_id: add, marca: '', raia: L.length + 1 }]); setAdd(''); } }}>Adicionar</Botao></div>
      {!L.length ? <Vazio>Adicione os atletas da prova.</Vazio> : <Tabela colunas={['Col.', 'Atleta', 'Raia', `Marca (${prova.unidade})`, 'Obs. (DNF, DQ, DNS)', '']}>{rk.map(r => (
        <tr key={r.atleta_id}><td className="px-3 py-2 font-bold">{r.colocacao ? `${r.colocacao}º` : '—'}</td><td className="px-3 py-2">{nome(r.atleta_id)}</td>
          <td className="px-2 py-1 w-20"><Entrada type="number" value={r.raia ?? ''} onChange={e => set(r.atleta_id, 'raia', e.target.value ? +e.target.value : null)} /></td>
          <td className="px-2 py-1 w-32"><Entrada value={r.marca ?? ''} onChange={e => set(r.atleta_id, 'marca', e.target.value)} placeholder="11.21" /></td>
          <td className="px-2 py-1 w-28"><Entrada value={r.observacao ?? ''} onChange={e => set(r.atleta_id, 'observacao', e.target.value)} /></td>
          <td className="px-2 py-1"><button onClick={() => setL(L.filter(x => x.atleta_id !== r.atleta_id))} aria-label="Remover">✕</button></td></tr>))}</Tabela>}
      <p className="text-xs text-slate-500 mt-2">A colocação é calculada pela marca ({prova.maior_melhor ? 'maior vence' : 'menor vence'}). Marcas iguais dividem a colocação.</p>
      <div className="flex gap-2 justify-end mt-4"><Botao variante="secundario" onClick={() => salvar('finalizada')}>Salvar</Botao>{podeValidar && <Botao onClick={() => salvar('validada')}>Validar e publicar</Botao>}</div>
    </Modal>
  );
}

// ------------------------------------------------------------------ classificação final por disputa (alimenta a geral)
export function ClassificacaoAdmin() {
  const { evento } = useEvento(); const toast = useToast(); const L0 = useCompeticoes(0);
  const [comp, setComp] = useState(''); const [linhas, setLinhas] = useState<any[] | null>(null); const [geral, setGeral] = useState<any[]>([]); const [v, setV] = useState(0);
  const insts = useLista('instituicoes', 'id, sigla', undefined, 'sigla');
  useEffect(() => { if (!comp && L0?.length) setComp(L0[0].id); }, [L0, comp]);
  const d = useCompeticao(comp || null, v);
  useEffect(() => { if (comp) supabase.from('classificacoes').select('*').eq('competicao_id', comp).order('colocacao').then(r => setLinhas(r.data ?? [])); }, [comp, v]);
  useEffect(() => {
    if (!evento) return;
    supabase.from('classificacoes').select('colocacao, pontos_override, instituicao_id, competicoes!inner(evento_id)').eq('competicoes.evento_id', evento.id)
      .then(r => setGeral(classificacaoGeral((r.data ?? []).map((c: any) => ({ instituicao: c.instituicao_id, colocacao: c.colocacao, pontosOverride: c.pontos_override })), evento.pontos_colocacao, evento.pontos_medalha)));
  }, [evento, v]);
  const sigla = (id: string) => (insts ?? []).find((i: any) => i.id === id)?.sigla ?? '';

  /** Sugere colocações: mata-mata → final/3º; pontos corridos → tabela; marcas → soma de pontos por instituição. */
  const sugerir = async () => {
    if (!d) return;
    const { data: eqs } = await supabase.from('equipes').select('id, instituicao_id').eq('modalidade_id', d.comp.modalidade_id);
    const instDe = (id: string) => (eqs ?? []).find((e: any) => e.id === id)?.instituicao_id;
    let out: { equipe_id: string | null; instituicao_id: string; colocacao: number }[] = [];
    const conv = (p: any) => p && ({ a: p.equipe_a_id, b: p.equipe_b_id, placarA: p.placar_a, placarB: p.placar_b, status: p.status, vencedor: p.vencedor });
    if (['marcas_tempos', 'pontuacao_acumulada'].includes(d.comp.formato)) {
      const pts: Record<string, number> = {};
      for (const pr of d.provas.filter(p => /final/i.test(p.etapa)))
        for (const r of rankingProva(pr.resultados_prova ?? [], pr.maior_melhor)) if (r.colocacao) { const i = (r as any).atletas?.instituicao_id; if (i) pts[i] = (pts[i] ?? 0) + (evento!.pontos_colocacao[String(r.colocacao)] ?? 0); }
      out = Object.entries(pts).sort((a, b) => b[1] - a[1]).map(([i], k) => ({ equipe_id: null, instituicao_id: i, colocacao: k + 1 }));
    } else {
      const ms = d.fases.filter(f => f.tipo === 'mata_mata');
      const fin = ms.find(f => /^final|grande final/i.test(f.nome)), ter = ms.find(f => /3º/.test(f.nome));
      const cm = colocacoesMataMata(conv(fin && d.partidas.find(p => p.fase_id === fin.id)), conv(ter && d.partidas.find(p => p.fase_id === ter.id)));
      if (cm.length) out = cm.map(c => ({ equipe_id: c.id, instituicao_id: instDe(c.id), colocacao: c.colocacao }));
      else {
        const ids = [...new Set(d.partidas.flatMap(p => [p.equipe_a_id, p.equipe_b_id]).filter(Boolean) as string[])];
        out = tabela(ids, d.partidas.map(conv), d.comp.modalidades?.regras?.pontos, d.comp.config?.desempate).map((r, i) => ({ equipe_id: r.id, instituicao_id: instDe(r.id), colocacao: i + 1 }));
      }
    }
    setLinhas(out.filter(o => o.instituicao_id).map(o => ({ ...o, pontos_override: null })));
    toast('Sugestão calculada. Confira, ajuste se preciso e salve.');
  };
  const salvar = async () => {
    const del = await supabase.from('classificacoes').delete().eq('competicao_id', comp); if (del.error) return toast(msgErro(del.error), 'erro');
    const L = (linhas ?? []).filter(l => l.instituicao_id && l.colocacao).map(l => ({ competicao_id: comp, equipe_id: l.equipe_id || null, instituicao_id: l.instituicao_id, colocacao: +l.colocacao, pontos_override: l.pontos_override === '' || l.pontos_override == null ? null : +l.pontos_override }));
    if (L.length) { const r = await supabase.from('classificacoes').insert(L); if (r.error) return toast(msgErro(r.error), 'erro'); }
    toast('Classificação salva. A geral foi atualizada.'); setV(v + 1);
  };
  return (<div className="grid gap-6">
    <Titulo sobre="Colocações finais por disputa">Classificação</Titulo>
    <Cartao>
      <div className="flex gap-2 flex-wrap mb-3"><Selecao value={comp} onChange={e => setComp(e.target.value)} className="max-w-md">{(L0 ?? []).map(c => <option key={c.id} value={c.id}>{c.modalidades?.nome} · {c.nome}</option>)}</Selecao><Botao variante="secundario" onClick={sugerir}>Calcular pelos resultados</Botao><Botao variante="secundario" onClick={() => setLinhas([...(linhas ?? []), { instituicao_id: '', colocacao: (linhas?.length ?? 0) + 1 }])}>+ Linha</Botao><Botao onClick={salvar}>Salvar</Botao></div>
      {!linhas ? <Carregando /> : !linhas.length ? <Vazio>Sem colocações. Use "Calcular pelos resultados" ou adicione manualmente.</Vazio> :
        <Tabela colunas={['Colocação', 'Instituição', 'Pontos (vazio = tabela do evento)', '']}>{linhas.map((l, i) => <tr key={i}>
          <td className="px-2 py-1 w-28"><Entrada type="number" value={l.colocacao} onChange={e => setLinhas(linhas.map((x, j) => j === i ? { ...x, colocacao: e.target.value } : x))} /></td>
          <td className="px-2 py-1"><Selecao value={l.instituicao_id} onChange={e => setLinhas(linhas.map((x, j) => j === i ? { ...x, instituicao_id: e.target.value } : x))}><option value="">—</option>{(insts ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.sigla}</option>)}</Selecao></td>
          <td className="px-2 py-1 w-40"><Entrada type="number" value={l.pontos_override ?? ''} onChange={e => setLinhas(linhas.map((x, j) => j === i ? { ...x, pontos_override: e.target.value } : x))} /></td>
          <td className="px-2 py-1"><button onClick={() => setLinhas(linhas.filter((_, j) => j !== i))} aria-label="Remover">✕</button></td></tr>)}</Tabela>}
    </Cartao>
    <Cartao><h2 className="font-titulo text-2xl font-bold mb-2">Classificação geral das instituições</h2>{!geral.length ? <Vazio>Sem dados.</Vazio> :
      <Tabela colunas={['#', 'Instituição', 'Pontos', '🥇', '🥈', '🥉']}>{geral.map((g, i) => <tr key={g.instituicao}><td className="px-3 py-2">{i + 1}</td><td className="px-3 py-2 font-semibold">{sigla(g.instituicao)}</td><td className="px-3 py-2 font-bold">{g.pontos}</td><td className="px-3 py-2">{g.ouro}</td><td className="px-3 py-2">{g.prata}</td><td className="px-3 py-2">{g.bronze}</td></tr>)}</Tabela>}
      <p className="text-xs text-slate-500 mt-2">Pontos por colocação e bônus de medalha ficam em "Site: textos, cores e fontes" (admin principal).</p></Cartao>
  </div>);
}
