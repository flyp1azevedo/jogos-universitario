import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { FaseV, GrupoV, PartidaV } from '../components/Chave';

export const SEL_EQUIPE = 'nome, foto_url, instituicoes(sigla, logo_url)';
export const SEL_PARTIDA = `*, a:equipes!partidas_equipe_a_id_fkey(${SEL_EQUIPE}), b:equipes!partidas_equipe_b_id_fkey(${SEL_EQUIPE}),
  competicoes(nome, naipe, modalidade_id, modalidades(nome, icone)), locais(nome, cidade), fases(nome)`;
export const SEL_PROVA = '*, competicoes(nome, naipe, modalidade_id, modalidades(nome, icone)), locais(nome), resultados_prova(*, equipes(nome))';

/**
 * A tabela "atletas" é protegida (tem CPF/documento). O site público lê os nomes pela view
 * "atletas_publicos" e junta aqui, depois da consulta.
 */
export async function anexarAtletas(partidas: any[], provas: any[]) {
  const ids = new Set<string>();
  partidas.forEach(p => { if (p.atleta_a_id) ids.add(p.atleta_a_id); if (p.atleta_b_id) ids.add(p.atleta_b_id); });
  provas.forEach(pr => (pr.resultados_prova ?? []).forEach((r: any) => r.atleta_id && ids.add(r.atleta_id)));
  if (!ids.size) return;
  const [{ data: at }, { data: ins }] = await Promise.all([
    supabase.from('atletas_publicos').select('id, nome, nome_esportivo, instituicao_id').in('id', [...ids]),
    supabase.from('instituicoes').select('id, sigla'),
  ]);
  const M = new Map((at ?? []).map((a: any) => [a.id, { ...a, instituicoes: (ins ?? []).find((i: any) => i.id === a.instituicao_id) }]));
  partidas.forEach(p => { p.aa = M.get(p.atleta_a_id); p.ab = M.get(p.atleta_b_id); });
  provas.forEach(pr => (pr.resultados_prova ?? []).forEach((r: any) => { r.atletas = r.atletas ?? M.get(r.atleta_id); }));
}

/** Para confrontos de xadrez (atleta x atleta), usa o nome do atleta no lugar da equipe. */
export function normalizarPartida(p: any): PartidaV {
  return { ...p, parciais: p.parciais ?? [], a: p.a ?? (p.aa ? { nome: p.aa.nome } : null), b: p.b ?? (p.ab ? { nome: p.ab.nome } : null) };
}

export function useCompeticao(id: string | null, versao = 0) {
  const [d, setD] = useState<{ comp: any; fases: FaseV[]; grupos: GrupoV[]; partidas: PartidaV[]; provas: any[] } | null>(null);
  useEffect(() => {
    if (!id) { setD(null); return; }
    let vivo = true;
    (async () => {
      const [c, f, g, p, pr] = await Promise.all([
        supabase.from('competicoes').select('*, modalidades(*), categorias(nome)').eq('id', id).single(),
        supabase.from('fases').select('*').eq('competicao_id', id).order('ordem'),
        supabase.from('grupos').select('id, nome, ordem, grupo_equipes(cabeca_chave, equipes(id, nome, instituicoes(sigla)))').eq('competicao_id', id).order('ordem'),
        supabase.from('partidas').select(SEL_PARTIDA).eq('competicao_id', id).order('rodada').order('ordem'),
        supabase.from('provas').select(SEL_PROVA).eq('competicao_id', id).order('data').order('hora'),
      ]);
      await anexarAtletas(p.data ?? [], pr.data ?? []);
      if (!vivo) return;
      setD({
        comp: c.data, fases: (f.data ?? []) as FaseV[],
        grupos: (g.data ?? []).map((x: any) => ({ id: x.id, nome: x.nome, equipes: (x.grupo_equipes ?? []).filter((ge: any) => ge.equipes).map((ge: any) => ({ id: ge.equipes.id, nome: ge.equipes.nome, sigla: ge.equipes.instituicoes?.sigla })) })),
        partidas: (p.data ?? []).map(normalizarPartida), provas: pr.data ?? [],
      });
    })();
    return () => { vivo = false; };
  }, [id, versao]);
  return d;
}

export function useLista<T = any>(tabela: string, select = '*', filtro?: Record<string, unknown>, ordem?: string) {
  const [L, setL] = useState<T[] | null>(null);
  const k = JSON.stringify([tabela, select, filtro, ordem]);
  useEffect(() => {
    let q = supabase.from(tabela).select(select);
    if (filtro) q = q.match(filtro);
    if (ordem) q = q.order(ordem);
    q.then(({ data }) => setL((data ?? []) as T[]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return L;
}
