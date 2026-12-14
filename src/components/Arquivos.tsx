import { useEffect, useRef, useState } from 'react';
import { Botao, Modal, useToast } from './ui';
import { enviarArquivo, removerArquivo, urlPublica } from '../lib/util';
import { msgErro } from '../lib/supabase';

/**
 * Foto com recorte: escolhe arquivo, ajusta zoom e posição, salva JPG no bucket "fotos".
 * `pasta` deve começar com o id da instituição (regra do Storage para representantes).
 */
export function FotoUpload({ valor, onChange, pasta, proporcao = 3 / 4, maxMb = 5, rotulo = 'Foto' }: {
  valor?: string | null; onChange: (url: string | null) => void; pasta: string; proporcao?: number; maxMb?: number; rotulo?: string;
}) {
  const toast = useToast();
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1), [dx, setDx] = useState(0), [dy, setDy] = useState(0), [env, setEnv] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const W = 600, H = Math.round(W / proporcao);

  const escolher = (f?: File) => {
    if (!f) return;
    if (!['image/jpeg', 'image/png'].includes(f.type)) return toast('Use uma imagem JPG ou PNG.', 'erro');
    if (f.size > 15 * 1024 * 1024) return toast('Imagem muito grande (máx. 15 MB antes do recorte).', 'erro');
    const i = new Image(); i.onload = () => { setImg(i); setZoom(1); setDx(0); setDy(0); }; i.src = URL.createObjectURL(f);
  };
  useEffect(() => {
    if (!img || !cv.current) return;
    const c = cv.current.getContext('2d')!;
    const s = Math.max(W / img.width, H / img.height) * zoom;
    const w = img.width * s, h = img.height * s;
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.drawImage(img, (W - w) / 2 + dx * W / 2, (H - h) / 2 + dy * H / 2, w, h);
  }, [img, zoom, dx, dy, H]);

  const salvar = async () => {
    if (!cv.current) return;
    setEnv(true);
    try {
      const blob: Blob = await new Promise((res, rej) => cv.current!.toBlob(b => (b ? res(b) : rej(new Error('Falha ao gerar a imagem'))), 'image/jpeg', 0.88));
      const caminho = await enviarArquivo('fotos', pasta, blob, 'foto', maxMb, ['image/jpeg']);
      if (valor) await removerArquivo('fotos', valor);
      onChange(urlPublica('fotos', caminho)); setImg(null); toast('Foto salva');
    } catch (e) { toast(msgErro(e), 'erro'); } finally { setEnv(false); }
  };

  return (
    <div className="grid gap-2">
      <span className="text-sm font-semibold text-slate-600">{rotulo}</span>
      <div className="flex items-center gap-3 flex-wrap">
        <div className="bg-slate-100 rounded-lg overflow-hidden grid place-items-center text-xs text-slate-400" style={{ width: 96, height: 96 / proporcao }}>
          {valor ? <img src={valor} alt="" className="w-full h-full object-cover" /> : 'sem foto'}
        </div>
        <label className="inline-flex items-center min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white font-semibold text-sm cursor-pointer hover:bg-slate-50">
          {valor ? 'Substituir' : 'Enviar foto'}
          <input type="file" accept="image/jpeg,image/png" className="sr-only" onChange={e => { escolher(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {valor && <Botao type="button" variante="perigo" onClick={async () => { await removerArquivo('fotos', valor); onChange(null); }}>Remover</Botao>}
      </div>
      <Modal aberto={!!img} titulo="Recortar e ajustar" onFechar={() => setImg(null)}>
        <canvas ref={cv} width={W} height={H} className="w-full max-w-sm mx-auto rounded-lg border" />
        <div className="grid gap-3 mt-4 text-sm">
          <label className="grid gap-1">Zoom<input type="range" min={1} max={3} step={0.01} value={zoom} onChange={e => setZoom(+e.target.value)} /></label>
          <label className="grid gap-1">Horizontal<input type="range" min={-1} max={1} step={0.01} value={dx} onChange={e => setDx(+e.target.value)} /></label>
          <label className="grid gap-1">Vertical<input type="range" min={-1} max={1} step={0.01} value={dy} onChange={e => setDy(+e.target.value)} /></label>
        </div>
        <div className="flex justify-end gap-2 mt-4"><Botao type="button" variante="secundario" onClick={() => setImg(null)}>Cancelar</Botao><Botao type="button" onClick={salvar} disabled={env}>{env ? 'Enviando…' : 'Salvar foto'}</Botao></div>
      </Modal>
    </div>
  );
}

/** Envio de arquivo (PDF/JPG/PNG) para bucket público "oficiais". Retorna URL pública. */
export function ArquivoPublicoUpload({ valor, onChange, maxMb = 20 }: { valor?: string | null; onChange: (url: string | null) => void; maxMb?: number }) {
  const toast = useToast(); const [env, setEnv] = useState(false);
  return (
    <div className="flex items-center gap-3 flex-wrap">
      {valor && <a href={valor} target="_blank" rel="noreferrer" className="text-marca font-semibold underline text-sm">Abrir arquivo atual</a>}
      <label className="inline-flex items-center min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white font-semibold text-sm cursor-pointer hover:bg-slate-50">
        {env ? 'Enviando…' : valor ? 'Substituir arquivo' : 'Enviar arquivo'}
        <input type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" disabled={env} onChange={async e => {
          const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setEnv(true);
          try { const c = await enviarArquivo('oficiais', 'docs', f, f.name.replace(/\.\w+$/, ''), maxMb); if (valor) await removerArquivo('oficiais', valor); onChange(urlPublica('oficiais', c)); }
          catch (er) { toast(msgErro(er), 'erro'); } finally { setEnv(false); }
        }} />
      </label>
      {valor && <Botao type="button" variante="perigo" onClick={async () => { await removerArquivo('oficiais', valor); onChange(null); }}>Remover</Botao>}
    </div>
  );
}
