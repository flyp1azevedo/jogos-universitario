// Geração de chaveamentos e cálculo de classificações.
// Funções puras (sem banco), testadas em src/lib/competicao.test.ts.

export type Formato =
  | 'eliminatoria_simples' | 'eliminatoria_dupla' | 'fase_grupos' | 'todos_contra_todos'
  | 'grupos_semi_final' | 'grupos_quartas_semi_final' | 'pontuacao_acumulada'
  | 'marcas_tempos' | 'suico' | 'personalizado';

export const FORMATOS: Record<Formato, string> = {
  eliminatoria_simples: 'Eliminatória simples',
  eliminatoria_dupla: 'Eliminatória dupla',
  fase_grupos: 'Fase de grupos',
  todos_contra_todos: 'Todos contra todos',
  grupos_semi_final: 'Grupos + semifinal + final',
  grupos_quartas_semi_final: 'Grupos + quartas + semifinal + final',
  pontuacao_acumulada: 'Pontuação acumulada',
  marcas_tempos: 'Classificação por marcas e tempos',
  suico: 'Sistema suíço (xadrez)',
  personalizado: 'Formato personalizado (manual)',
};

export interface PlanoPartida {
  key: string; fase: string; grupo?: string; rodada?: number; ordem: number;
  lado: 'principal' | 'perdedores' | 'final';
  a: string | null; b: string | null; rotuloA?: string; rotuloB?: string;
  prox?: { key: string; vaga: 'a' | 'b' }; perdProx?: { key: string; vaga: 'a' | 'b' };
}
export interface PlanoFase { key: string; nome: string; ordem: number; tipo: 'grupos' | 'mata_mata' | 'rodadas' }
export interface Plano { grupos: { key: string; nome: string; equipes: string[] }[]; fases: PlanoFase[]; partidas: PlanoPartida[]; avisos: string[] }

const LETRAS = 'ABCDEFGHIJKLMNOP';
const pot2 = (n: number) => { let p = 1; while (p < n) p *= 2; return p; };

/** Ordem clássica de cabeças de chave: 1x8, 4x5, 2x7, 3x6 ... */
export function ordemSementes(n: number): number[] {
  let o = [1];
  while (o.length < n) { const m = o.length * 2 + 1; o = o.flatMap(s => [s, m - s]); }
  return o;
}

/** Rodízio (método do círculo). Retorna rodadas de pares de índices. */
export function rodizio<T>(itens: T[]): [T, T][][] {
  const L: (T | null)[] = [...itens];
  if (L.length % 2) L.push(null);
  const n = L.length, rodadas: [T, T][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const jogos: [T, T][] = [];
    for (let i = 0; i < n / 2; i++) {
      const x = L[i], y = L[n - 1 - i];
      if (x !== null && y !== null) jogos.push(r % 2 ? [y, x] : [x, y]);
    }
    rodadas.push(jogos);
    L.splice(1, 0, L.pop()!);
  }
  return rodadas;
}

/** Distribui equipes em grupos em "serpentina" (cabeças de chave primeiro). */
export function distribuirGrupos(equipes: string[], qtd: number): string[][] {
  const g: string[][] = Array.from({ length: qtd }, () => []);
  equipes.forEach((e, i) => { const volta = Math.floor(i / qtd); const k = i % qtd; g[volta % 2 ? qtd - 1 - k : k].push(e); });
  return g;
}

function nomeFaseMata(jogos: number): string {
  return jogos === 1 ? 'Final' : jogos === 2 ? 'Semifinal' : jogos === 4 ? 'Quartas de final' : jogos === 8 ? 'Oitavas de final' : `Fase de ${jogos * 2}`;
}

/** Mata-mata simples a partir de "entradas" (ids ou rótulos). Byes avançam direto. */
function mataMata(entradas: { id: string | null; rotulo?: string }[], ordemBase: number, terceiro: boolean): { fases: PlanoFase[]; partidas: PlanoPartida[] } {
  const n = entradas.length, P = pot2(n), seeds = ordemSementes(P);
  const slots = seeds.map(s => (s <= n ? entradas[s - 1] : null));       // null = bye
  const fases: PlanoFase[] = [], partidas: PlanoPartida[] = [];
  let atual: ({ id: string | null; rotulo?: string } | { de: string } | null)[] = slots;
  let r = 0;
  while (atual.length > 1) {
    const jogos = atual.length / 2, fk = `mm${r}`;
    fases.push({ key: fk, nome: nomeFaseMata(jogos), ordem: ordemBase + r, tipo: 'mata_mata' });
    const prox: typeof atual = [];
    for (let i = 0; i < jogos; i++) {
      const x = atual[2 * i], y = atual[2 * i + 1];
      if (!x || !y) { prox.push(x || y); continue; }                       // bye: o outro avança
      const key = `${fk}j${i}`;
      const lab = (v: typeof x) => ('de' in v ? `Vencedor ${v.de}` : v.rotulo);
      const pid = (v: typeof x) => ('de' in v ? null : v.id);
      partidas.push({ key, fase: fk, ordem: i, lado: 'principal', a: pid(x), b: pid(y), rotuloA: lab(x), rotuloB: lab(y) });
      // liga partidas anteriores a esta
      for (const [v, vaga] of [[x, 'a'], [y, 'b']] as const) if ('de' in v) partidas.find(p => p.key === v.de)!.prox = { key, vaga };
      prox.push({ de: key });
    }
    atual = prox; r++;
  }
  // disputa de 3º lugar
  const semi = partidas.filter(p => p.fase === `mm${r - 2}`);
  if (terceiro && semi.length === 2) {
    const fk = 'terceiro';
    fases.splice(fases.length - 1, 0, { key: fk, nome: 'Disputa de 3º lugar', ordem: ordemBase + r - 1, tipo: 'mata_mata' });
    fases[fases.length - 1].ordem = ordemBase + r;
    partidas.push({ key: 'terceiro', fase: fk, ordem: 0, lado: 'principal', a: null, b: null, rotuloA: `Perdedor ${semi[0].key}`, rotuloB: `Perdedor ${semi[1].key}` });
    semi[0].perdProx = { key: 'terceiro', vaga: 'a' }; semi[1].perdProx = { key: 'terceiro', vaga: 'b' };
  }
  return { fases, partidas };
}

/** Eliminatória dupla para 4, 8, 16 ou 32 equipes (sem jogo-desempate na final). */
function dupla(equipes: string[]): { fases: PlanoFase[]; partidas: PlanoPartida[] } | null {
  const N = equipes.length, k = Math.log2(N);
  if (!Number.isInteger(k) || N < 4 || N > 32) return null;
  const seeds = ordemSementes(N).map(s => equipes[s - 1]);
  const fases: PlanoFase[] = [], partidas: PlanoPartida[] = [];
  const WB: string[][] = [], LB: string[][] = [];
  for (let r = 1; r <= k; r++) {
    const fk = `wb${r}`, jogos = N / 2 ** r;
    fases.push({ key: fk, nome: `Chave principal · ${nomeFaseMata(jogos)}`, ordem: r, tipo: 'mata_mata' });
    WB.push([]);
    for (let i = 0; i < jogos; i++) {
      const key = `${fk}j${i}`; WB[r - 1].push(key);
      partidas.push({ key, fase: fk, ordem: i, lado: 'principal', a: r === 1 ? seeds[2 * i] : null, b: r === 1 ? seeds[2 * i + 1] : null,
        rotuloA: r > 1 ? `Vencedor ${WB[r - 2][2 * i]}` : undefined, rotuloB: r > 1 ? `Vencedor ${WB[r - 2][2 * i + 1]}` : undefined });
      if (r > 1) { P(WB[r - 2][2 * i]).prox = { key, vaga: 'a' }; P(WB[r - 2][2 * i + 1]).prox = { key, vaga: 'b' }; }
    }
  }
  function P(key: string) { return partidas.find(p => p.key === key)!; }
  const LR = 2 * (k - 1);
  for (let r = 1; r <= LR; r++) {
    const fk = `lb${r}`; LB.push([]);
    const jogos = r % 2 ? N / 2 ** ((r + 1) / 2 + 1) : N / 2 ** (r / 2 + 1);
    fases.push({ key: fk, nome: `Repescagem · rodada ${r}`, ordem: k + r, tipo: 'mata_mata' });
    for (let i = 0; i < jogos; i++) {
      const key = `${fk}j${i}`; LB[r - 1].push(key);
      const pp: PlanoPartida = { key, fase: fk, ordem: i, lado: 'perdedores', a: null, b: null };
      partidas.push(pp);
      if (r === 1) {
        pp.rotuloA = `Perdedor ${WB[0][2 * i]}`; pp.rotuloB = `Perdedor ${WB[0][2 * i + 1]}`;
        P(WB[0][2 * i]).perdProx = { key, vaga: 'a' }; P(WB[0][2 * i + 1]).perdProx = { key, vaga: 'b' };
      } else if (r % 2 === 0) {                     // sobrevivente da repescagem x perdedor da principal
        const wr = r / 2 + 1, wk = WB[wr - 1][jogos - 1 - i];   // ordem invertida evita reencontro imediato
        pp.rotuloA = `Vencedor ${LB[r - 2][i]}`; pp.rotuloB = `Perdedor ${wk}`;
        P(LB[r - 2][i]).prox = { key, vaga: 'a' }; P(wk).perdProx = { key, vaga: 'b' };
      } else {                                        // sobreviventes entre si
        pp.rotuloA = `Vencedor ${LB[r - 2][2 * i]}`; pp.rotuloB = `Vencedor ${LB[r - 2][2 * i + 1]}`;
        P(LB[r - 2][2 * i]).prox = { key, vaga: 'a' }; P(LB[r - 2][2 * i + 1]).prox = { key, vaga: 'b' };
      }
    }
  }
  fases.push({ key: 'gf', nome: 'Grande final', ordem: k + LR + 1, tipo: 'mata_mata' });
  const wbF = WB[k - 1][0], lbF = LB[LR - 1][0];
  partidas.push({ key: 'gf', fase: 'gf', ordem: 0, lado: 'final', a: null, b: null, rotuloA: `Vencedor ${wbF}`, rotuloB: `Vencedor ${lbF}` });
  P(wbF).prox = { key: 'gf', vaga: 'a' }; P(lbF).prox = { key: 'gf', vaga: 'b' };
  return { fases, partidas };
}

export interface OpcoesChave { formato: Formato; equipes: string[]; grupos?: number; classificados?: number; terceiro?: boolean; returno?: boolean }

/** Gera o plano completo de grupos, fases e partidas. A ordem de `equipes` = ordem dos cabeças de chave. */
export function gerarChave(o: OpcoesChave): Plano {
  const eq = o.equipes, avisos: string[] = [];
  const plano: Plano = { grupos: [], fases: [], partidas: [], avisos };
  if (eq.length < 2 && !['marcas_tempos', 'pontuacao_acumulada', 'personalizado'].includes(o.formato)) { avisos.push('São necessárias pelo menos 2 equipes.'); return plano; }

  const faseGrupos = (qtd: number) => {
    const gs = distribuirGrupos(eq, qtd);
    plano.fases.push({ key: 'grupos', nome: 'Fase de grupos', ordem: 0, tipo: 'grupos' });
    gs.forEach((g, gi) => {
      const gk = `g${gi}`; plano.grupos.push({ key: gk, nome: `Grupo ${LETRAS[gi]}`, equipes: g });
      const rods = rodizio(g); const todas = o.returno ? [...rods, ...rods.map(r => r.map(([x, y]) => [y, x] as [string, string]))] : rods;
      todas.forEach((rod, ri) => rod.forEach(([a, b], i) =>
        plano.partidas.push({ key: `${gk}r${ri}j${i}`, fase: 'grupos', grupo: gk, rodada: ri + 1, ordem: i, lado: 'principal', a, b })));
    });
    return gs;
  };

  switch (o.formato) {
    case 'todos_contra_todos': {
      plano.fases.push({ key: 'rodadas', nome: 'Todos contra todos', ordem: 0, tipo: 'rodadas' });
      const rods = rodizio(eq); const todas = o.returno ? [...rods, ...rods.map(r => r.map(([x, y]) => [y, x] as [string, string]))] : rods;
      todas.forEach((rod, ri) => rod.forEach(([a, b], i) => plano.partidas.push({ key: `r${ri}j${i}`, fase: 'rodadas', rodada: ri + 1, ordem: i, lado: 'principal', a, b })));
      break;
    }
    case 'fase_grupos': faseGrupos(Math.max(1, o.grupos ?? 2)); break;
    case 'grupos_semi_final':
    case 'grupos_quartas_semi_final': {
      const vagas = o.formato === 'grupos_semi_final' ? 4 : 8;
      const qtd = Math.max(1, o.grupos ?? (vagas === 4 ? 2 : 4));
      const cls = o.classificados ?? Math.ceil(vagas / qtd);
      if (qtd * cls < vagas) avisos.push(`${qtd} grupo(s) com ${cls} classificado(s) não preenchem ${vagas} vagas.`);
      const gs = faseGrupos(qtd);
      if (gs.some(g => g.length < cls)) avisos.push('Há grupo com menos equipes do que classificados.');
      // cruzamento: 1º A x 2º B, 1º B x 2º A... ordenado como cabeças de chave
      const entradas: { id: null; rotulo: string }[] = [];
      for (let pos = 1; pos <= cls; pos++) for (let g = 0; g < qtd; g++) entradas.push({ id: null, rotulo: `${pos}º Grupo ${LETRAS[g]}` });
      const mm = mataMata(entradas.slice(0, vagas), 1, o.terceiro ?? true);
      plano.fases.push(...mm.fases); plano.partidas.push(...mm.partidas);
      break;
    }
    case 'eliminatoria_simples': {
      const mm = mataMata(eq.map(id => ({ id })), 0, o.terceiro ?? true);
      plano.fases.push(...mm.fases); plano.partidas.push(...mm.partidas);
      if (pot2(eq.length) !== eq.length) avisos.push(`${pot2(eq.length) - eq.length} equipe(s) avançam direto (bye) na 1ª fase: os primeiros cabeças de chave.`);
      break;
    }
    case 'eliminatoria_dupla': {
      const d = dupla(eq);
      if (!d) { avisos.push('Eliminatória dupla automática exige 4, 8, 16 ou 32 equipes. Use o formato personalizado para outros números.'); break; }
      plano.fases.push(...d.fases); plano.partidas.push(...d.partidas);
      break;
    }
    case 'suico': {
      plano.fases.push({ key: 'rodadas', nome: 'Sistema suíço', ordem: 0, tipo: 'rodadas' });
      const pares = parearSuico(eq.map(id => ({ id, pontos: 0, adversarios: [] })));
      pares.forEach(([a, b], i) => plano.partidas.push({ key: `r0j${i}`, fase: 'rodadas', rodada: 1, ordem: i, lado: 'principal', a, b }));
      break;
    }
    case 'marcas_tempos':
    case 'pontuacao_acumulada':
      avisos.push('Neste formato não há confrontos: cadastre as provas e lance as marcas na aba Resultados.');
      break;
    case 'personalizado':
      avisos.push('Formato personalizado: crie fases e confrontos manualmente.');
      break;
  }
  return plano;
}

/** Pareamento suíço: ordena por pontos, pareia vizinhos evitando reencontros. Ímpar → bye (b = null). */
export function parearSuico(jog: { id: string; pontos: number; adversarios: string[]; rating?: number }[]): [string, string | null][] {
  const L = [...jog].sort((a, b) => b.pontos - a.pontos || (b.rating ?? 0) - (a.rating ?? 0));
  const pares: [string, string | null][] = [];
  if (L.length % 2) {                                    // bye para o de menor pontuação que ainda não teve bye
    let i = L.length - 1; while (i > 0 && L[i].adversarios.includes('BYE')) i--;
    pares.push([L[i].id, null]); L.splice(i, 1);
  }
  const usados = new Set<string>();
  const tenta = (idx: number): boolean => {
    while (idx < L.length && usados.has(L[idx].id)) idx++;
    if (idx >= L.length) return true;
    const x = L[idx]; usados.add(x.id);
    for (let j = idx + 1; j < L.length; j++) {
      const y = L[j]; if (usados.has(y.id) || x.adversarios.includes(y.id)) continue;
      usados.add(y.id); pares.push([x.id, y.id]);
      if (tenta(idx + 1)) return true;
      pares.pop(); usados.delete(y.id);
    }
    usados.delete(x.id); return false;
  };
  if (!tenta(0)) {                                        // sem solução sem reencontro: pareia em ordem
    pares.length = pares.length && pares[0][1] === null ? 1 : 0;
    for (let i = 0; i + 1 < L.length; i += 2) pares.push([L[i].id, L[i + 1].id]);
  }
  return pares;
}

// ---------------------------------------------------------------- classificação

export interface PartidaCalc {
  id?: string; a: string | null; b: string | null; placarA: number | null; placarB: number | null;
  parciais?: { a: number; b: number }[]; status: string; vencedor?: 'a' | 'b' | 'empate' | null;
}
export interface LinhaTabela { id: string; j: number; v: number; e: number; d: number; pro: number; contra: number; saldo: number; pts: number; setsV: number; setsP: number; buchholz: number }
export type Criterio = 'pontos' | 'vitorias' | 'saldo' | 'pro' | 'confronto' | 'sets' | 'buchholz';
export const CRITERIOS: Record<Criterio, string> = { pontos: 'Pontos', vitorias: 'Vitórias', saldo: 'Saldo', pro: 'Pontos/gols pró', confronto: 'Confronto direto', sets: 'Saldo de sets', buchholz: 'Buchholz (xadrez)' };

const terminou = (p: PartidaCalc) => ['finalizada', 'validada', 'wo'].includes(p.status) && p.a && p.b && ((p.placarA != null && p.placarB != null) || p.vencedor);

export function tabela(equipes: string[], partidas: PartidaCalc[], pts = { v: 3, e: 1, d: 0 }, criterios: Criterio[] = ['pontos', 'vitorias', 'saldo', 'pro', 'confronto']): LinhaTabela[] {
  const T = new Map<string, LinhaTabela>();
  for (const id of equipes) T.set(id, { id, j: 0, v: 0, e: 0, d: 0, pro: 0, contra: 0, saldo: 0, pts: 0, setsV: 0, setsP: 0, buchholz: 0 });
  const feitas = partidas.filter(terminou);
  for (const p of feitas) {
    const A = T.get(p.a!), B = T.get(p.b!); if (!A || !B) continue;
    const pa = Number(p.placarA ?? 0), pb = Number(p.placarB ?? 0);
    const ven = p.vencedor ?? (pa > pb ? 'a' : pb > pa ? 'b' : 'empate');
    A.j++; B.j++; A.pro += pa; A.contra += pb; B.pro += pb; B.contra += pa;
    for (const s of p.parciais ?? []) { if (s.a > s.b) { A.setsV++; B.setsP++; } else if (s.b > s.a) { B.setsV++; A.setsP++; } }
    if (ven === 'a') { A.v++; B.d++; A.pts += pts.v; B.pts += pts.d; }
    else if (ven === 'b') { B.v++; A.d++; B.pts += pts.v; A.pts += pts.d; }
    else { A.e++; B.e++; A.pts += pts.e; B.pts += pts.e; }
  }
  for (const r of T.values()) r.saldo = r.pro - r.contra;
  for (const p of feitas) { const A = T.get(p.a!), B = T.get(p.b!); if (A && B) { A.buchholz += B.pts; B.buchholz += A.pts; } }

  const conf = (x: string, y: string) => {           // pontos no confronto direto entre dois empatados
    let px = 0, py = 0;
    for (const p of feitas) {
      if (!((p.a === x && p.b === y) || (p.a === y && p.b === x))) continue;
      const pa = Number(p.placarA ?? 0), pb = Number(p.placarB ?? 0);
      const ven = p.vencedor ?? (pa > pb ? 'a' : pb > pa ? 'b' : 'empate');
      const vx = (ven === 'a' && p.a === x) || (ven === 'b' && p.b === x), vy = (ven === 'a' && p.a === y) || (ven === 'b' && p.b === y);
      if (vx) px++; else if (vy) py++;
    }
    return py - px;
  };
  const val = (r: LinhaTabela, c: Criterio) => c === 'pontos' ? r.pts : c === 'vitorias' ? r.v : c === 'saldo' ? r.saldo : c === 'pro' ? r.pro : c === 'sets' ? r.setsV - r.setsP : c === 'buchholz' ? r.buchholz : 0;
  return [...T.values()].sort((x, y) => {
    for (const c of criterios) {
      const d = c === 'confronto' ? conf(x.id, y.id) : val(y, c) - val(x, c);
      if (d) return d;
    }
    return 0;
  });
}

/** Converte "1:02.34", "11.21", "6,42" em número (segundos ou metros). */
export function marcaParaNumero(m: string | null | undefined): number | null {
  if (!m) return null;
  const s = m.trim().replace(',', '.');
  if (!/^[\d:.]+$/.test(s)) return null;                 // DNF, DQ...
  return s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
}

export interface ResultadoProva { id: string; marca: string | null; observacao?: string | null; colocacao?: number | null }
/** Ordena e atribui colocação. Empate na marca = mesma colocação. */
export function rankingProva<T extends ResultadoProva>(L: T[], maiorMelhor: boolean): (T & { colocacao: number | null; valor: number | null })[] {
  const com = L.map(r => ({ ...r, valor: marcaParaNumero(r.marca) }));
  const validos = com.filter(r => r.valor != null && !r.observacao).sort((a, b) => maiorMelhor ? b.valor! - a.valor! : a.valor! - b.valor!);
  const out = validos.map((r, i) => ({ ...r, colocacao: i > 0 && r.valor === validos[i - 1].valor ? 0 : i + 1 }));
  for (let i = 0; i < out.length; i++) if (out[i].colocacao === 0) out[i].colocacao = out[i - 1].colocacao;
  return [...out, ...com.filter(r => r.valor == null || r.observacao).map(r => ({ ...r, colocacao: null }))];
}

/** Classificação geral das instituições por pontos de colocação e medalhas. */
export function classificacaoGeral(
  colocacoes: { instituicao: string; colocacao: number; pontosOverride?: number | null }[],
  pontosColocacao: Record<string, number>, pontosMedalha: { ouro: number; prata: number; bronze: number },
) {
  const R = new Map<string, { instituicao: string; pontos: number; ouro: number; prata: number; bronze: number }>();
  for (const c of colocacoes) {
    const r = R.get(c.instituicao) ?? { instituicao: c.instituicao, pontos: 0, ouro: 0, prata: 0, bronze: 0 };
    r.pontos += c.pontosOverride ?? pontosColocacao[String(c.colocacao)] ?? 0;
    if (c.colocacao === 1) { r.ouro++; r.pontos += pontosMedalha.ouro; }
    if (c.colocacao === 2) { r.prata++; r.pontos += pontosMedalha.prata; }
    if (c.colocacao === 3) { r.bronze++; r.pontos += pontosMedalha.bronze; }
    R.set(c.instituicao, r);
  }
  return [...R.values()].sort((a, b) => b.pontos - a.pontos || b.ouro - a.ouro || b.prata - a.prata || b.bronze - a.bronze);
}

/** Colocações finais de um mata-mata (campeão, vice, 3º, 4º) a partir das partidas decisivas. */
export function colocacoesMataMata(final?: PartidaCalc, terceiro?: PartidaCalc): { id: string; colocacao: number }[] {
  const out: { id: string; colocacao: number }[] = [];
  const res = (p?: PartidaCalc) => {
    if (!p || !terminou(p)) return null;
    const pa = Number(p.placarA ?? 0), pb = Number(p.placarB ?? 0);
    const v = p.vencedor ?? (pa > pb ? 'a' : pb > pa ? 'b' : 'empate'); if (v === 'empate') return null;
    return v === 'a' ? [p.a!, p.b!] : [p.b!, p.a!];
  };
  const f = res(final), t = res(terceiro);
  if (f) out.push({ id: f[0], colocacao: 1 }, { id: f[1], colocacao: 2 });
  if (t) out.push({ id: t[0], colocacao: 3 }, { id: t[1], colocacao: 4 });
  return out;
}
