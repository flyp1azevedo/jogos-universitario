/** Contraste WCAG 2.1 entre duas cores #rrggbb. */
const lum = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255]
    .map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
};
export const corValida = (c?: string | null): c is string => /^#[0-9a-f]{6}$/i.test(c ?? '');
export function contraste(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
export interface Problema { onde: string; razao: number; minimo: number; bloqueia: boolean }
/** Verifica as cores do evento. Texto ilegível bloqueia o salvamento; o resto só avisa. */
export function verificarCores(f: { cor_texto?: string; cor_titulo?: string; cor_primaria?: string; cor_destaque?: string }): Problema[] {
  const t: [string, string | undefined, string | undefined, number, boolean][] = [
    ['Texto sobre fundo branco', f.cor_texto, '#ffffff', 4.5, true],
    ['Títulos sobre fundo branco', f.cor_titulo, '#ffffff', 3, false],
    ['Texto branco na cor principal (botões, menu, rodapé)', '#ffffff', f.cor_primaria, 4.5, false],
    ['Texto branco na cor de destaque', '#ffffff', f.cor_destaque, 3, false],
  ];
  return t.filter(([, a, b]) => corValida(a) && corValida(b))
    .map(([onde, a, b, minimo, bloqueia]) => ({ onde, razao: contraste(a!, b!), minimo, bloqueia }))
    .filter(p => p.razao < p.minimo);
}
