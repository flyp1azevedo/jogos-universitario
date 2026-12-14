import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toPng } from 'html-to-image';

const RGB = (hex: string): [number, number, number] => {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex) ?? ['', '00', '47', 'ab'];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
};

function cabecalho(doc: jsPDF, titulo: string, evento: string, cor: string) {
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(...RGB(cor)); doc.rect(0, 0, w, 22, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(titulo, 12, 14);
  doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.text(evento, w - 12, 14, { align: 'right' });
  doc.setTextColor(20, 20, 20);
}

async function imagemDataUrl(url?: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const r = await fetch(url); const b = await r.blob();
    return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result as string); fr.readAsDataURL(b); });
  } catch { return null; }
}

/** Relatório tabular genérico (lista de atletas, equipes, pendências...). */
export function relatorioPDF(titulo: string, evento: string, cor: string, colunas: string[], linhas: (string | number)[][], paisagem = false) {
  const doc = new jsPDF({ orientation: paisagem ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  cabecalho(doc, titulo, evento, cor);
  autoTable(doc, { head: [colunas], body: linhas.map(l => l.map(v => String(v ?? ''))), startY: 28, styles: { fontSize: 8.5 }, headStyles: { fillColor: RGB(cor) } });
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')} · página ${i}/${n}`, 12, doc.internal.pageSize.getHeight() - 6); }
  doc.save(`${titulo.toLowerCase().replace(/\W+/g, '-')}.pdf`);
}

/** Ficha individual do atleta com foto, vínculos e documentos. */
export async function fichaAtletaPDF(a: any, inscricoes: { modalidade: string; categoria: string; equipe: string; status: string }[], documentos: { titulo: string; status: string }[], evento: string, cor: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  cabecalho(doc, 'Ficha do atleta', evento, cor);
  const foto = await imagemDataUrl(a.foto_url);
  if (foto) doc.addImage(foto, 'JPEG', 12, 30, 35, 45); else { doc.setDrawColor(180); doc.rect(12, 30, 35, 45); doc.setFontSize(8); doc.text('sem foto', 22, 54); }
  doc.setFontSize(16); doc.setFont('helvetica', 'bold'); doc.text(a.nome ?? '', 54, 36);
  doc.setFontSize(10); doc.setFont('helvetica', 'normal');
  const L: [string, string][] = [
    ['Nome esportivo', a.nome_esportivo ?? ''], ['Instituição', a.instituicoes?.nome ?? ''], ['Data de nascimento', a.data_nascimento ? a.data_nascimento.split('-').reverse().join('/') : ''],
    ['Matrícula', a.matricula ?? ''], ['Nº de inscrição', a.numero_inscricao ?? ''], ['Situação', a.status ?? ''],
  ];
  L.forEach(([k, v], i) => { doc.setFont('helvetica', 'bold'); doc.text(k + ':', 54, 44 + i * 6); doc.setFont('helvetica', 'normal'); doc.text(String(v), 92, 44 + i * 6); });
  autoTable(doc, { startY: 84, head: [['Modalidade', 'Categoria', 'Equipe', 'Situação']], body: inscricoes.map(i => [i.modalidade, i.categoria, i.equipe, i.status]), headStyles: { fillColor: RGB(cor) } });
  autoTable(doc, { startY: (doc as any).lastAutoTable.finalY + 6, head: [['Documento', 'Situação']], body: documentos.map(d => [d.titulo, d.status]), headStyles: { fillColor: RGB(cor) } });
  doc.save(`ficha-${(a.nome ?? 'atleta').toLowerCase().replace(/\W+/g, '-')}.pdf`);
}

/** Exporta um elemento da tela (chaveamento) como PNG e/ou PDF. */
export async function exportarElemento(el: HTMLElement, nome: string, tipo: 'png' | 'pdf') {
  const png = await toPng(el, { backgroundColor: '#ffffff', pixelRatio: 2, cacheBust: true });
  if (tipo === 'png') { const a = document.createElement('a'); a.href = png; a.download = `${nome}.png`; a.click(); return; }
  const img = new Image(); img.src = png; await img.decode();
  const doc = new jsPDF({ orientation: img.width > img.height ? 'landscape' : 'portrait', unit: 'px', format: [img.width / 2 + 40, img.height / 2 + 40] });
  doc.addImage(png, 'PNG', 20, 20, img.width / 2, img.height / 2);
  doc.save(`${nome}.pdf`);
}
