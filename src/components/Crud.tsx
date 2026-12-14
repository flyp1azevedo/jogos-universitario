import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase, msgErro } from '../lib/supabase';
import { Botao, Campo, Carregando, Entrada, Modal, Selecao, Tabela, Texto, Vazio, useConfirmar, useToast } from './ui';
import { ArquivoPublicoUpload, FotoUpload } from './Arquivos';
import { normNaipe, rotNaipe } from '../lib/util';

export type TipoCampo = 'texto' | 'textarea' | 'numero' | 'data' | 'datahora' | 'hora' | 'cor' | 'email' | 'tel' | 'select' | 'ref' | 'multiref' | 'multiselect' | 'bool' | 'foto' | 'arquivo' | 'json' | 'sugestao';
export interface CampoDef {
  k: string; rotulo: string; tipo?: TipoCampo; opcoes?: Record<string, string>;
  ref?: { tabela: string; rotulo: string; filtro?: Record<string, unknown> };
  obrigatorio?: boolean; ajuda?: string; largo?: boolean; lista?: boolean; render?: (r: any) => ReactNode;
  fotoPasta?: (form: any) => string; proporcao?: number; oculto?: (form: any) => boolean; bloqueado?: (form: any) => boolean;
}

export interface CrudProps {
  tabela: string; select?: string; titulo: string; campos: CampoDef[];
  filtro?: Record<string, unknown>; padroes?: Record<string, unknown>; ordem?: { col: string; asc?: boolean };
  podeCriar?: boolean; podeEditar?: boolean | ((r: any) => boolean); podeExcluir?: boolean | ((r: any) => boolean);
  acoes?: (r: any, recarregar: () => void) => ReactNode; topo?: ReactNode; busca?: string[];
  aoSalvar?: (r: any, novo: boolean) => Promise<void> | void; transformar?: (f: any) => any; maxMb?: number;
}

function useOpcoesRef(campos: CampoDef[]) {
  const [ops, setOps] = useState<Record<string, { id: string; rotulo: string }[]>>({});
  const chave = JSON.stringify(campos.filter(c => c.ref).map(c => [c.k, c.ref]));
  useEffect(() => {
    campos.filter(c => c.ref).forEach(async c => {
      let q = supabase.from(c.ref!.tabela).select(`id, ${c.ref!.rotulo}`).order(c.ref!.rotulo);
      if (c.ref!.filtro) q = q.match(c.ref!.filtro);
      const { data } = await q;
      setOps(o => ({ ...o, [c.k]: (data ?? []).map((d: any) => ({ id: d.id, rotulo: d[c.ref!.rotulo] })) }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return ops;
}

export function EditorCampo({ c, form, set, ops, maxMb }: { c: CampoDef; form: any; set: (k: string, v: any) => void; ops: Record<string, { id: string; rotulo: string }[]>; maxMb?: number }) {
  const v = form[c.k]; const t = c.tipo ?? 'texto'; const dis = c.bloqueado?.(form);
  if (t === 'foto') return <div className={c.largo ? 'md:col-span-2' : ''}><FotoUpload rotulo={c.rotulo} valor={v} onChange={u => set(c.k, u)} pasta={c.fotoPasta?.(form) ?? 'geral'} proporcao={c.proporcao} maxMb={maxMb} /></div>;
  const ctrl = (() => {
    switch (t) {
      case 'textarea': return <Texto value={v ?? ''} onChange={e => set(c.k, e.target.value)} disabled={dis} />;
      case 'numero': return <Entrada type="number" step="any" value={v ?? ''} onChange={e => set(c.k, e.target.value === '' ? null : Number(e.target.value))} disabled={dis} />;
      case 'data': return <Entrada type="date" value={v ?? ''} onChange={e => set(c.k, e.target.value || null)} disabled={dis} />;
      case 'hora': return <Entrada type="time" value={(v ?? '').slice(0, 5)} onChange={e => set(c.k, e.target.value || null)} disabled={dis} />;
      case 'datahora': return <Entrada type="datetime-local" value={v ? new Date(v).toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T') : ''} onChange={e => set(c.k, e.target.value ? new Date(e.target.value).toISOString() : null)} disabled={dis} />;
      case 'cor': return <Entrada type="color" value={v ?? '#0047AB'} onChange={e => set(c.k, e.target.value)} className="h-11 p-1" disabled={dis} />;
      case 'bool': return <span className="flex items-center gap-2 min-h-[42px]"><input type="checkbox" className="w-5 h-5" checked={!!v} onChange={e => set(c.k, e.target.checked)} disabled={dis} /> Sim</span>;
      case 'select': return <Selecao value={v ?? ''} onChange={e => set(c.k, e.target.value || null)} disabled={dis}><option value="">—</option>{Object.entries(c.opcoes ?? {}).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</Selecao>;
      case 'sugestao': return <><Entrada list={`dl-${c.k}`} value={v ?? ''} maxLength={40} onChange={e => set(c.k, e.target.value)} onBlur={e => set(c.k, normNaipe(e.target.value))} disabled={dis} placeholder="Escolha ou escreva" /><datalist id={`dl-${c.k}`}>{Object.entries(c.opcoes ?? {}).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</datalist></>;
      case 'ref': return <Selecao value={v ?? ''} onChange={e => set(c.k, e.target.value || null)} disabled={dis}><option value="">—</option>{(ops[c.k] ?? []).map(o => <option key={o.id} value={o.id}>{o.rotulo}</option>)}</Selecao>;
      case 'multiref':
      case 'multiselect': {
        const L = t === 'multiref' ? (ops[c.k] ?? []) : Object.entries(c.opcoes ?? {}).map(([id, rotulo]) => ({ id, rotulo }));
        const sel: string[] = v ?? [];
        return <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-lg border border-slate-200 p-3">{L.map(o => (
          <label key={o.id} className="flex items-center gap-2 text-sm"><input type="checkbox" className="w-4 h-4" disabled={dis} checked={sel.includes(o.id)} onChange={e => set(c.k, e.target.checked ? [...sel, o.id] : sel.filter(x => x !== o.id))} />{o.rotulo}</label>))}
          {!L.length && <span className="text-sm text-slate-500">Nada cadastrado.</span>}</div>;
      }
      case 'arquivo': return <ArquivoPublicoUpload valor={v} onChange={u => set(c.k, u)} />;
      case 'json': return <Texto value={typeof v === 'string' ? v : JSON.stringify(v ?? {}, null, 2)} onChange={e => set(c.k, e.target.value)} className="font-mono text-sm" disabled={dis} />;
      default: return <Entrada type={t === 'email' ? 'email' : t === 'tel' ? 'tel' : 'text'} value={v ?? ''} onChange={e => set(c.k, e.target.value)} required={c.obrigatorio} disabled={dis} />;
    }
  })();
  return <Campo rotulo={c.rotulo + (c.obrigatorio ? ' *' : '')} ajuda={c.ajuda} className={c.largo ? 'md:col-span-2' : ''}>{ctrl}</Campo>;
}

export function Crud(p: CrudProps) {
  const toast = useToast(), confirmar = useConfirmar();
  const [linhas, setLinhas] = useState<any[] | null>(null);
  const [form, setForm] = useState<any | null>(null);
  const [q, setQ] = useState(''); const [salvando, setSalvando] = useState(false);
  const ops = useOpcoesRef(p.campos);
  const filtroKey = JSON.stringify(p.filtro ?? {});

  const carregar = async () => {
    let qq = supabase.from(p.tabela).select(p.select ?? '*');
    if (p.filtro) qq = qq.match(p.filtro);
    if (p.ordem) qq = qq.order(p.ordem.col, { ascending: p.ordem.asc ?? true });
    const { data, error } = await qq;
    if (error) { toast(msgErro(error), 'erro'); setLinhas([]); return; }
    setLinhas(data ?? []);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setLinhas(null); carregar(); }, [p.tabela, filtroKey]);

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
  const filtradas = useMemo(() => {
    if (!linhas) return [];
    const t = q.trim().toLowerCase(); if (!t) return linhas;
    const ks = p.busca ?? p.campos.filter(c => !c.tipo || c.tipo === 'texto').map(c => c.k);
    return linhas.filter(r => ks.some(k => String(k.split('.').reduce((o: any, x) => o?.[x], r) ?? '').toLowerCase().includes(t)));
  }, [linhas, q, p.busca, p.campos]);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const c of p.campos) if (c.obrigatorio && !c.oculto?.(form) && (form[c.k] == null || form[c.k] === '')) return toast(`Preencha: ${c.rotulo}`, 'erro');
    const dados: any = { ...(p.padroes ?? {}), ...(p.filtro ?? {}) };
    for (const c of p.campos) {
      if (c.oculto?.(form)) continue;
      let v = form[c.k];
      if (c.tipo === 'sugestao') v = normNaipe(v);
      if (c.tipo === 'json' && typeof v === 'string') { try { v = JSON.parse(v || '{}'); } catch { return toast(`${c.rotulo}: formato inválido`, 'erro'); } }
      dados[c.k] = v === '' ? null : v;
    }
    const final = p.transformar ? p.transformar({ ...dados }) : dados;
    setSalvando(true);
    const novo = !form.id;
    const { data, error } = novo ? await supabase.from(p.tabela).insert(final).select().single() : await supabase.from(p.tabela).update(final).eq('id', form.id).select().single();
    setSalvando(false);
    if (error) return toast(msgErro(error), 'erro');
    if (p.aoSalvar) await p.aoSalvar(data, novo);
    toast(novo ? 'Cadastrado' : 'Alterações salvas'); setForm(null); carregar();
  };
  const excluir = async (r: any) => {
    if (!(await confirmar(`Excluir "${r.nome ?? r.titulo ?? 'este registro'}"? Esta ação fica registrada no histórico e não pode ser desfeita.`))) return;
    const { error } = await supabase.from(p.tabela).delete().eq('id', r.id);
    if (error) return toast(msgErro(error), 'erro');
    toast('Excluído'); carregar();
  };
  const pode = (x: boolean | ((r: any) => boolean) | undefined, r: any) => (typeof x === 'function' ? x(r) : x !== false);
  const colunas = p.campos.filter(c => c.lista);
  const mostra = (c: CampoDef, r: any) => {
    if (c.render) return c.render(r);
    const v = r[c.k];
    if (c.tipo === 'select') return c.opcoes?.[v] ?? v ?? '';
    if (c.tipo === 'sugestao') return rotNaipe(v);
    if (c.tipo === 'ref') return (ops[c.k] ?? []).find(o => o.id === v)?.rotulo ?? '';
    if (c.tipo === 'bool') return v ? 'Sim' : 'Não';
    if (c.tipo === 'foto') return v ? <img src={v} alt="" className="w-9 h-12 object-cover rounded" /> : '';
    if (c.tipo === 'data' && v) return String(v).split('-').reverse().join('/');
    if (Array.isArray(v)) return v.length;
    return String(v ?? '');
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2 items-center mb-3">
        <Entrada placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} className="max-w-xs" aria-label="Buscar" />
        {p.topo}
        <div className="ml-auto" />
        {p.podeCriar !== false && <Botao onClick={() => setForm({ ...(p.padroes ?? {}) })}>+ Adicionar</Botao>}
      </div>
      {!linhas ? <Carregando /> : !filtradas.length ? <Vazio>Nada cadastrado{q && ' com essa busca'}.</Vazio> : (
        <Tabela colunas={[...colunas.map(c => c.rotulo), '']}>
          {filtradas.map(r => (
            <tr key={r.id} className="hover:bg-slate-50">
              {colunas.map(c => <td key={c.k} className="px-3 py-2 align-middle">{mostra(c, r)}</td>)}
              <td className="px-3 py-2 text-right whitespace-nowrap">
                <div className="flex gap-1 justify-end flex-wrap">
                  {p.acoes?.(r, carregar)}
                  {pode(p.podeEditar, r) && <Botao variante="secundario" onClick={() => setForm({ ...r })}>Editar</Botao>}
                  {pode(p.podeExcluir, r) && <Botao variante="perigo" onClick={() => excluir(r)}>Excluir</Botao>}
                </div>
              </td>
            </tr>
          ))}
        </Tabela>
      )}
      <Modal aberto={!!form} titulo={(form?.id ? 'Editar · ' : 'Adicionar · ') + p.titulo} onFechar={() => setForm(null)} largo>
        {form && (
          <form onSubmit={salvar} className="grid md:grid-cols-2 gap-4">
            {p.campos.filter(c => !c.oculto?.(form)).map(c => <EditorCampo key={c.k} c={c} form={form} set={set} ops={ops} maxMb={p.maxMb} />)}
            <div className="md:col-span-2 flex justify-end gap-2 pt-2 border-t">
              <Botao type="button" variante="secundario" onClick={() => setForm(null)}>Cancelar</Botao>
              <Botao type="submit" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</Botao>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
