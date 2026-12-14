import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

type Pref = { z: number; hc: boolean; leg: boolean; links: boolean; mov: boolean };
const PADRAO: Pref = { z: 1, hc: false, leg: false, links: false, mov: false };
const CHAVE = 'jogos-acessibilidade';
const ler = (): Pref => { try { return { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) ?? '{}') }; } catch { return PADRAO; } };

function aplicar(p: Pref) {
  const r = document.documentElement;
  r.style.fontSize = p.z === 1 ? '' : `${Math.round(p.z * 100)}%`;   // Tailwind usa rem: tudo escala junto
  r.dataset.hc = p.hc ? 'on' : ''; r.dataset.leg = p.leg ? 'on' : ''; r.dataset.links = p.links ? 'on' : ''; r.dataset.mov = p.mov ? 'off' : '';
  if (p.leg && !document.getElementById('fonte-legivel')) {
    const l = document.createElement('link'); l.id = 'fonte-legivel'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap'; document.head.appendChild(l);
  }
  try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch { /* navegador sem armazenamento */ }
}

/** Link "Pular para o conteúdo": primeiro item do Tab em todas as páginas. */
export const PularConteudo = () => <a href="#conteudo" className="pular">Pular para o conteúdo</a>;

/** Barra de acessibilidade. Preferências ficam no navegador de cada visitante. */
export function BarraAcessibilidade() {
  const [p, setP] = useState<Pref>(ler);
  const [aviso, setAviso] = useState('');
  useEffect(() => aplicar(p), [p]);
  const mudar = (n: Pref, msg: string) => { setP(n); setAviso(msg); };
  const tam = (z: number) => { const v = Math.min(1.6, Math.max(0.9, +z.toFixed(2))); mudar({ ...p, z: v }, `Texto em ${Math.round(v * 100)}%`); };
  const alt = (k: 'hc' | 'leg' | 'links' | 'mov', r: string) => mudar({ ...p, [k]: !p[k] }, `${r}: ${!p[k] ? 'ligado' : 'desligado'}`);
  const b = 'min-h-[36px] min-w-[36px] px-2.5 rounded-lg border-2 border-slate-300 bg-white text-slate-900 font-bold text-xs';
  const on = (v: boolean) => (v ? ' !bg-slate-900 !text-white !border-slate-900' : '');
  return (
    <div role="toolbar" aria-label="Acessibilidade" className="barra-a11y flex flex-wrap gap-1.5 items-center justify-end px-4 py-1.5 bg-slate-50 border-b border-slate-200 text-xs">
      <span aria-hidden="true" className="font-semibold text-slate-600 mr-1">Acessibilidade:</span>
      <button type="button" className={b} aria-label="Diminuir texto" onClick={() => tam(p.z - 0.1)}>A−</button>
      <button type="button" className={b} aria-label="Tamanho padrão do texto" onClick={() => tam(1)}>A</button>
      <button type="button" className={b} aria-label="Aumentar texto" onClick={() => tam(p.z + 0.1)}>A+</button>
      <button type="button" className={b + on(p.hc)} aria-pressed={p.hc} onClick={() => alt('hc', 'Alto contraste')}>Alto contraste</button>
      <button type="button" className={b + on(p.leg)} aria-pressed={p.leg} onClick={() => alt('leg', 'Fonte legível')}>Fonte legível</button>
      <button type="button" className={b + on(p.links)} aria-pressed={p.links} onClick={() => alt('links', 'Sublinhar links')}>Sublinhar links</button>
      <button type="button" className={b + on(p.mov)} aria-pressed={p.mov} onClick={() => alt('mov', 'Parar animações')}>Parar animações</button>
      <button type="button" className={b} onClick={() => mudar(PADRAO, 'Acessibilidade restaurada')}>Restaurar</button>
      <span className="sr-only" role="status" aria-live="polite">{aviso}</span>
    </div>
  );
}

/** Ao trocar de página: foco no título principal e título da aba atualizado (leitor de tela anuncia). */
export function FocoNaTroca() {
  const loc = useLocation();
  useEffect(() => {
    const t = setTimeout(() => {
      const h = document.querySelector<HTMLElement>('#conteudo h1, #conteudo h2');
      if (!h) return;
      h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true });
      const base = document.title.split(' · ').pop();
      document.title = `${h.textContent?.trim()} · ${base}`;
    }, 60);
    return () => clearTimeout(t);
  }, [loc.pathname]);
  return null;
}
