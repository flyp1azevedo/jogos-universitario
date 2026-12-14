// Rodar: npx tsx src/lib/competicao.test.ts
import { gerarChave, rodizio, tabela, rankingProva, parearSuico, classificacaoGeral, ordemSementes, colocacoesMataMata, type Plano } from './competicao';

let falhas = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) falhas++; };
const eq = (n: number) => Array.from({ length: n }, (_, i) => `E${i + 1}`);

/** Simula um mata-mata: vence sempre a equipe de menor número; segue os links prox/perdProx. */
function simula(pl: Plano) {
  const m = new Map(pl.partidas.map(p => [p.key, { ...p }]));
  const pend = () => [...m.values()].filter(p => p.a && p.b && !(p as any).feito);
  for (let guard = 0; guard < 500; guard++) {
    const L = pend(); if (!L.length) break;
    for (const p of L) {
      (p as any).feito = true;
      const [v, d] = Number(p.a!.slice(1)) < Number(p.b!.slice(1)) ? [p.a, p.b] : [p.b, p.a];
      (p as any).vencedor = v;
      if (p.prox) (m.get(p.prox.key) as any)[p.prox.vaga] = v;
      if (p.perdProx) (m.get(p.perdProx.key) as any)[p.perdProx.vaga] = d;
    }
  }
  return m;
}

ok(JSON.stringify(ordemSementes(8)) === JSON.stringify([1, 8, 4, 5, 2, 7, 3, 6]), 'ordem de cabeças de chave 1x8, 4x5, 2x7, 3x6');

const r = rodizio(eq(5));
const jogos = r.flat();
ok(r.length === 5 && jogos.length === 10, 'rodízio com 5 equipes: 5 rodadas, 10 jogos');
ok(new Set(jogos.map(([a, b]) => [a, b].sort().join())).size === 10, 'rodízio sem confronto repetido');

for (const n of [2, 3, 5, 8, 12]) {
  const pl = gerarChave({ formato: 'eliminatoria_simples', equipes: eq(n), terceiro: true });
  const sim = simula(pl);
  const final = [...sim.values()].find(p => pl.fases.find(f => f.key === p.fase)?.nome === 'Final') as any;
  ok(final?.vencedor === 'E1', `eliminatória simples com ${n}: cabeça 1 campeão chega à final`);
  ok(pl.partidas.length === n - 1 + (n >= 4 ? 1 : 0), `eliminatória simples com ${n}: ${n - 1} jogos + 3º lugar`);
}

for (const n of [4, 8, 16]) {
  const pl = gerarChave({ formato: 'eliminatoria_dupla', equipes: eq(n) });
  ok(pl.partidas.length === 2 * n - 2, `eliminatória dupla com ${n}: ${2 * n - 2} jogos`);
  const sim = simula(pl);
  const gf = sim.get('gf') as any;
  ok(gf?.a === 'E1' && gf?.b === 'E2' && gf.vencedor === 'E1', `eliminatória dupla com ${n}: grande final E1 x E2 (veio da repescagem)`);
  ok([...sim.values()].every((p: any) => p.feito), `eliminatória dupla com ${n}: todos os jogos ficaram com as duas equipes definidas`);
}
ok(gerarChave({ formato: 'eliminatoria_dupla', equipes: eq(6) }).avisos.length === 1, 'eliminatória dupla com 6 avisa e não gera');

const g = gerarChave({ formato: 'grupos_semi_final', equipes: eq(8), grupos: 2, classificados: 2 });
ok(g.grupos.length === 2 && g.grupos.every(x => x.equipes.length === 4), 'grupos+semi: 2 grupos de 4');
ok(g.partidas.filter(p => p.fase === 'grupos').length === 12, 'grupos+semi: 12 jogos de grupo');
const semis = g.partidas.filter(p => g.fases.find(f => f.key === p.fase)?.nome === 'Semifinal');
ok(semis.length === 2 && semis.some(s => s.rotuloA === '1º Grupo A' && s.rotuloB === '2º Grupo B'), 'cruzamento 1º A x 2º B');

const q = gerarChave({ formato: 'grupos_quartas_semi_final', equipes: eq(16), grupos: 4, classificados: 2 });
ok(q.fases.some(f => f.nome === 'Quartas de final') && q.partidas.filter(p => q.fases.find(f => f.key === p.fase)?.nome === 'Quartas de final').length === 4, 'grupos+quartas: 4 quartas');

// tabela com critérios
const T = tabela(['A', 'B', 'C'], [
  { a: 'A', b: 'B', placarA: 2, placarB: 1, status: 'validada' },
  { a: 'B', b: 'C', placarA: 3, placarB: 0, status: 'validada' },
  { a: 'C', b: 'A', placarA: 1, placarB: 0, status: 'validada' },
  { a: 'A', b: 'C', placarA: null, placarB: null, status: 'agendada' },
]);
ok(T.map(x => x.id).join() === 'B,A,C', 'tabela: empate em pontos decidido por saldo (B +2, A 0, C -2)');
const V = tabela(['A', 'B'], [{ a: 'A', b: 'B', placarA: 2, placarB: 1, parciais: [{ a: 25, b: 20 }, { a: 20, b: 25 }, { a: 15, b: 10 }], status: 'validada' }], { v: 3, e: 0, d: 0 }, ['pontos', 'sets']);
ok(V[0].id === 'A' && V[0].setsV === 2 && V[1].setsV === 1, 'vôlei: sets contados pelas parciais');

const rk = rankingProva([{ id: 'x', marca: '11.40' }, { id: 'y', marca: '11.21' }, { id: 'z', marca: 'DNF' }, { id: 'w', marca: '11.21' }, { id: 'k', marca: '1:02.10' }], false);
ok(rk[0].colocacao === 1 && rk[1].colocacao === 1 && rk[2].id === 'x' && rk[2].colocacao === 3, 'prova: empate divide colocação e o próximo é 3º');
ok(rk.find(r => r.id === 'z')!.colocacao === null && rk.find(r => r.id === 'k')!.valor === 62.1, 'prova: DNF sem colocação, 1:02.10 = 62,1 s');
const salto = rankingProva([{ id: 'a', marca: '6,42' }, { id: 'b', marca: '6.80' }], true);
ok(salto[0].id === 'b', 'prova de campo: maior marca vence');

const p1 = parearSuico([{ id: 'A', pontos: 1, adversarios: ['B'] }, { id: 'B', pontos: 1, adversarios: ['A'] }, { id: 'C', pontos: 0, adversarios: ['D'] }, { id: 'D', pontos: 0, adversarios: ['C'] }]);
ok(p1.every(([a, b]) => !((a === 'A' && b === 'B') || (a === 'B' && b === 'A'))), 'suíço: evita reencontro');
ok(parearSuico([{ id: 'A', pontos: 0, adversarios: [] }, { id: 'B', pontos: 0, adversarios: [] }, { id: 'C', pontos: 0, adversarios: [] }]).some(([, b]) => b === null), 'suíço: número ímpar gera bye');

const cg = classificacaoGeral([{ instituicao: 'U1', colocacao: 1 }, { instituicao: 'U2', colocacao: 2 }, { instituicao: 'U2', colocacao: 1 }, { instituicao: 'U1', colocacao: 3 }], { '1': 13, '2': 10, '3': 8 }, { ouro: 0, prata: 0, bronze: 0 });
ok(cg[0].instituicao === 'U2' && cg[0].pontos === 23 && cg[1].pontos === 21, 'classificação geral soma pontos por colocação');
const cm = colocacoesMataMata({ a: 'X', b: 'Y', placarA: 1, placarB: 3, status: 'validada' }, { a: 'Z', b: 'W', placarA: 2, placarB: 0, status: 'finalizada' });
ok(cm.map(c => c.id + c.colocacao).join() === 'Y1,X2,Z3,W4', 'colocações do mata-mata a partir da final e do 3º lugar');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTodos os testes passaram.');
process.exit(falhas ? 1 : 0);
