import { createContext, useCallback, useContext, useEffect, useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, type ButtonHTMLAttributes } from 'react';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Botao({ variante = 'primario', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'perigo' | 'fantasma' }) {
  const v = {
    primario: 'bg-marca text-white hover:brightness-110',
    secundario: 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-50',
    perigo: 'bg-white border border-red-300 text-red-700 hover:bg-red-50',
    fantasma: 'text-marca hover:bg-marca/10',
  }[variante];
  return <button {...p} className={cx('inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-lg font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-marca', v, className)} />;
}

export function Campo({ rotulo, erro, ajuda, children, className }: { rotulo: string; erro?: string; ajuda?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('grid gap-1 text-sm', className)}>
      <span className="font-semibold text-slate-600">{rotulo}</span>
      {children}
      {ajuda && <span className="text-xs text-slate-500">{ajuda}</span>}
      {erro && <span className="text-xs text-red-600">{erro}</span>}
    </label>
  );
}
const base = 'w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-marca/40 disabled:bg-slate-100';
export const Entrada = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(base, p.className)} />;
export const Selecao = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(base, p.className)} />;
export const Texto = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={4} {...p} className={cx(base, p.className)} />;

export function Modal({ aberto, titulo, onFechar, children, largo }: { aberto: boolean; titulo: string; onFechar: () => void; children: ReactNode; largo?: boolean }) {
  useEffect(() => {
    if (!aberto) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onFechar();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [aberto, onFechar]);
  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center p-3 overflow-y-auto" onMouseDown={e => e.target === e.currentTarget && onFechar()}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className={cx('bg-white rounded-2xl shadow-xl w-full my-8', largo ? 'max-w-4xl' : 'max-w-2xl')}>
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="font-titulo text-2xl font-bold">{titulo}</h2>
          <button onClick={onFechar} className="text-2xl leading-none px-2 text-slate-500 hover:text-slate-900" aria-label="Fechar">×</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/** Confirmação antes de excluir: const confirmar = useConfirmar(); if (await confirmar('...')) ... */
const ConfCtx = createContext<(m: string) => Promise<boolean>>(async () => false);
const ToastCtx = createContext<(m: string, tipo?: 'ok' | 'erro') => void>(() => {});
export function ProvedoresUI({ children }: { children: ReactNode }) {
  const [conf, setConf] = useState<{ msg: string; res: (v: boolean) => void } | null>(null);
  const [toasts, setToasts] = useState<{ id: number; msg: string; tipo: 'ok' | 'erro' }[]>([]);
  const confirmar = useCallback((msg: string) => new Promise<boolean>(res => setConf({ msg, res })), []);
  const toast = useCallback((msg: string, tipo: 'ok' | 'erro' = 'ok') => {
    const id = Date.now() + Math.random(); setToasts(t => [...t, { id, msg, tipo }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4500);
  }, []);
  const fecha = (v: boolean) => { conf?.res(v); setConf(null); };
  return (
    <ConfCtx.Provider value={confirmar}>
      <ToastCtx.Provider value={toast}>
        {children}
        <Modal aberto={!!conf} titulo="Confirmar" onFechar={() => fecha(false)}>
          <p className="mb-5">{conf?.msg}</p>
          <div className="flex gap-2 justify-end"><Botao variante="secundario" onClick={() => fecha(false)}>Cancelar</Botao><Botao variante="perigo" onClick={() => fecha(true)} autoFocus>Confirmar</Botao></div>
        </Modal>
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] grid gap-2 w-[min(92vw,480px)]" aria-live="polite">
          {toasts.map(t => <div key={t.id} className={cx('rounded-lg px-4 py-3 text-sm font-medium shadow-lg', t.tipo === 'erro' ? 'bg-red-700 text-white' : 'bg-slate-900 text-white')}>{t.msg}</div>)}
        </div>
      </ToastCtx.Provider>
    </ConfCtx.Provider>
  );
}
export const useConfirmar = () => useContext(ConfCtx);
export const useToast = () => useContext(ToastCtx);

const CORES_STATUS: Record<string, string> = {
  aprovada: 'bg-emerald-100 text-emerald-800', aprovado: 'bg-emerald-100 text-emerald-800', ativo: 'bg-emerald-100 text-emerald-800', validada: 'bg-emerald-100 text-emerald-800', finalizada: 'bg-sky-100 text-sky-800',
  rejeitada: 'bg-red-100 text-red-800', rejeitado: 'bg-red-100 text-red-800', bloqueado: 'bg-red-100 text-red-800', cancelada: 'bg-red-100 text-red-800', desativado: 'bg-slate-200 text-slate-700',
  necessita_correcao: 'bg-amber-100 text-amber-800', em_analise: 'bg-violet-100 text-violet-800', enviada: 'bg-blue-100 text-blue-800', enviado: 'bg-blue-100 text-blue-800',
  adiada: 'bg-amber-100 text-amber-800', pendente: 'bg-amber-100 text-amber-800', pendente_envio: 'bg-slate-100 text-slate-700', em_andamento: 'bg-orange-100 text-orange-800',
};
export function Selo({ status, rotulo }: { status: string; rotulo?: string }) {
  return <span className={cx('inline-block rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap', CORES_STATUS[status] ?? 'bg-slate-100 text-slate-700')}>{rotulo ?? status}</span>;
}

export const Vazio = ({ children }: { children: ReactNode }) => <div className="rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-slate-500">{children}</div>;
export const Carregando = () => <div className="p-8 text-center text-slate-500" role="status">Carregando…</div>;
export function Cartao({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('bg-white rounded-2xl border border-slate-200 p-4 md:p-5', className)}>{children}</div>;
}
export function Titulo({ sobre, children, acoes }: { sobre?: string; children: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>{sobre && <div className="text-xs font-bold text-marca">{sobre}</div>}<h1 className="font-titulo text-4xl font-bold leading-none">{children}</h1></div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export function Tabela({ colunas, children }: { colunas: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-slate-600"><tr>{colunas.map(c => <th key={c} className="px-3 py-2 font-semibold whitespace-nowrap">{c}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}
export { cx };
