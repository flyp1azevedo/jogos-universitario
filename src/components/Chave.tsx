import { useRef } from 'react';
import { Botao, cx } from './ui';
import { exportarElemento } from '../lib/pdf';
import { tabela, type Criterio } from '../lib/competicao';

export interface PartidaV {
  id: string; fase_id: string | null; grupo_id: string | null; rodada: number | null; ordem: number; lado: string;
  equipe_a_id: string | null; equipe_b_id: string | null; atleta_a_id?: string | null; atleta_b_id?: string | null; rotulo_a?: string | null; rotulo_b?: string | null;
  placar_a: number | null; placar_b: number | null; parciais: { a: number; b: number }[]; vencedor: string | null; status: string;
  a?: { nome: string; foto_url?: string; instituicoes?: { sigla: string; logo_url?: string } } | null;
  b?: { nome: string; foto_url?: string; instituicoes?: { sigla: string; logo_url?: string } } | null;
}
export interface FaseV { id: string; nome: string; ordem: number; tipo: string }
export interface GrupoV { id: string; nome: string; equipes: { id: string; nome: string; sigla?: string }[] }

const feito = (p: PartidaV) => ['finalizada', 'validada', 'wo'].includes(p.status);
const venceu = (p: PartidaV, lado: 'a' | 'b') => feito(p) && (p.vencedor === lado || (!p.vencedor && p.placar_a != null && p.placar_b != null && (lado === 'a' ? p.placar_a > p.placar_b : p.placar_b > p.placar_a)));

function Escudo({ e }: { e?: PartidaV['a'] }) {
  const src = e?.foto_url || e?.instituicoes?.logo_url;
  return src ? <img src={src} alt="" className="w-6 h-6 rounded object-cover bg-slate-100" crossOrigin="anonymous" />
    : <span className="w-6 h-6 rounded bg-marca/15 text-marca text-[10px] font-bold grid place-items-center">{(e?.instituicoes?.sigla ?? '?').slice(0, 3)}</span>;
}

function Lado({ p, l }: { p: PartidaV; l: 'a' | 'b' }) {
  const e = l === 'a' ? p.a : p.b, rot = l === 'a' ? p.rotulo_a : p.rotulo_b, pl = l === 'a' ? p.placar_a : p.placar_b;
  const v = venceu(p, l);
  return (
    <div className={cx('flex items-center gap-2 px-2 py-1.5', v && 'bg-marca/10 font-bold')}>
      <Escudo e={e} />
      <span className={cx('flex-1 truncate text-sm', !e && 'text-slate-400 italic')}>{e?.nome ?? rot ?? 'A definir'}</span>
      <span className={cx('min-w-[28px] text-center rounded text-sm', pl != null && 'bg-slate-900 text-white px-1')}>{pl ?? ''}</span>
    </div>
  );
}

export function CartaoPartida({ p }: { p: PartidaV }) {
  return (
    <div className="w-60 rounded-lg border border-slate-300 bg-white overflow-hidden shadow-sm">
      <Lado p={p} l="a" /><div className="border-t border-slate-200" /><Lado p={p} l="b" />
      {p.parciais?.length > 0 && <div className="text-[11px] text-slate-500 px-2 pb-1">{p.parciais.map(s => `${s.a}×${s.b}`).join('  ')}</div>}
    </div>
  );
}

/** Chave gráfica: colunas por fase de mata-mata, campeão ao fim. Grupos aparecem como tabelas. */
export function ChaveVisual({ titulo, fases, partidas, grupos, pts, criterios }: {
  titulo: string; fases: FaseV[]; partidas: PartidaV[]; grupos: GrupoV[]; pts?: { v: number; e: number; d: number }; criterios?: Criterio[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mata = fases.filter(f => f.tipo === 'mata_mata').sort((a, b) => a.ordem - b.ordem);
  const ult = mata[mata.length - 1];
  const final = ult && partidas.find(p => p.fase_id === ult.id && /final/i.test(ult.nome));
  const campeao = final && (venceu(final, 'a') ? final.a : venceu(final, 'b') ? final.b : null);
  const rodadas = fases.filter(f => f.tipo === 'rodadas');

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3 justify-end">
        <Botao variante="secundario" onClick={() => ref.current && exportarElemento(ref.current, titulo, 'png')}>Baixar imagem</Botao>
        <Botao variante="secundario" onClick={() => ref.current && exportarElemento(ref.current, titulo, 'pdf')}>Baixar PDF</Botao>
      </div>
      <div ref={ref} className="bg-white p-4 rounded-2xl">
        <h3 className="font-titulo text-3xl font-bold mb-4">{titulo}</h3>
        {grupos.length > 0 && (
          <div className="grid md:grid-cols-2 gap-4 mb-6">
            {grupos.map(g => {
              const T = tabela(g.equipes.map(e => e.id), partidas.filter(p => p.grupo_id === g.id).map(p => ({ a: p.equipe_a_id, b: p.equipe_b_id, placarA: p.placar_a, placarB: p.placar_b, parciais: p.parciais, status: p.status, vencedor: p.vencedor as any })), pts, criterios);
              const nome = (id: string) => g.equipes.find(e => e.id === id)?.nome ?? '';
              return (
                <div key={g.id} className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="bg-marca text-white font-bold px-3 py-2">{g.nome}</div>
                  <table className="w-full text-sm"><thead className="text-slate-500"><tr><th className="text-left px-2 py-1">#</th><th className="text-left">Equipe</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>S</th></tr></thead>
                    <tbody>{T.map((r, i) => <tr key={r.id} className="border-t"><td className="px-2 py-1">{i + 1}</td><td className="font-semibold">{nome(r.id)}</td><td className="text-center font-bold">{r.pts}</td><td className="text-center">{r.j}</td><td className="text-center">{r.v}</td><td className="text-center">{r.e}</td><td className="text-center">{r.d}</td><td className="text-center">{r.saldo}</td></tr>)}</tbody></table>
                </div>
              );
            })}
          </div>
        )}
        {rodadas.map(f => {
          const ps = partidas.filter(p => p.fase_id === f.id);
          const rs = [...new Set(ps.map(p => p.rodada ?? 1))].sort((a, b) => a - b);
          return <div key={f.id} className="mb-6"><h4 className="font-bold mb-2">{f.nome}</h4><div className="flex gap-4 overflow-x-auto pb-2">{rs.map(r => (
            <div key={r} className="grid gap-2 content-start"><div className="text-xs font-bold text-slate-500">Rodada {r}</div>{ps.filter(p => (p.rodada ?? 1) === r).map(p => <CartaoPartida key={p.id} p={p} />)}</div>))}</div></div>;
        })}
        {mata.length > 0 && (
          <div className="overflow-x-auto pb-2">
            <div className="flex gap-6 items-stretch min-w-max">
              {mata.map(f => (
                <div key={f.id} className="flex flex-col">
                  <div className="text-xs font-bold text-marca mb-2 text-center">{f.nome}</div>
                  <div className="flex flex-col justify-around flex-1 gap-3">
                    {partidas.filter(p => p.fase_id === f.id).sort((a, b) => a.ordem - b.ordem).map(p => <CartaoPartida key={p.id} p={p} />)}
                  </div>
                </div>
              ))}
              {final && (
                <div className="flex flex-col justify-center">
                  <div className="text-xs font-bold text-marca mb-2 text-center">Campeão</div>
                  <div className="w-56 rounded-xl bg-marca text-white p-4 text-center">
                    <div className="text-3xl">🏆</div>
                    <div className="font-titulo text-2xl font-bold">{campeao?.nome ?? 'A definir'}</div>
                    {campeao?.instituicoes?.sigla && <div className="text-sm opacity-80">{campeao.instituicoes.sigla}</div>}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
