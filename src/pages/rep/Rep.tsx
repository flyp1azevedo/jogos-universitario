import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { useEvento, inscricoesAbertas } from '../../lib/evento';
import { STATUS_DOC, STATUS_INSCRICAO, fDataHora, NAIPES, rotNaipe } from '../../lib/util';
import { calcularExigidos } from '../admin/Inscricoes';
import { fichaAtletaPDF } from '../../lib/pdf';
import { Botao, Carregando, Cartao, Selo, Tabela, Titulo, Vazio } from '../../components/ui';

export function InicioRep() {
  const { evento } = useEvento(); const { perfil } = useAuth();
  const [p, setP] = useState<{ docs: any[]; equipes: any[]; atletas: any[] } | null>(null);
  useEffect(() => {
    if (!evento || !perfil?.instituicao_id) return;
    Promise.all([
      calcularExigidos(evento.id, perfil.instituicao_id),
      supabase.from('equipes').select('id, nome, status, observacao_admin').eq('evento_id', evento.id).eq('instituicao_id', perfil.instituicao_id),
      supabase.from('atletas').select('id, nome, status, observacao_admin, foto_url').eq('evento_id', evento.id).eq('instituicao_id', perfil.instituicao_id),
    ]).then(([d, e, a]) => setP({ docs: d.filter(x => !x.doc || ['pendente_envio', 'rejeitado', 'necessita_correcao'].includes(x.doc.status)), equipes: e.data ?? [], atletas: a.data ?? [] }));
  }, [evento, perfil]);
  if (!evento) return <Vazio>Sem evento ativo.</Vazio>;
  const aberto = inscricoesAbertas(evento);
  const corrigir = [...(p?.equipes ?? []).filter(e => ['rejeitada', 'necessita_correcao'].includes(e.status)).map(e => ({ ...e, tipo: 'Equipe', link: '/representante/equipes' })),
    ...(p?.atletas ?? []).filter(a => ['rejeitada', 'necessita_correcao'].includes(a.status)).map(a => ({ ...a, tipo: 'Atleta', link: '/representante/atletas' }))];
  const semFoto = (p?.atletas ?? []).filter(a => !a.foto_url).length;
  return (<div className="grid gap-6">
    <Titulo sobre={evento.nome}>Olá, {perfil?.nome?.split(' ')[0]}</Titulo>
    <Cartao className={aberto ? 'border-emerald-300' : 'border-amber-300'}><b>{aberto ? 'Inscrições abertas' : 'Inscrições fechadas'}</b>{evento.inscricoes_fim && <> · encerramento em {fDataHora(evento.inscricoes_fim)}</>}{evento.documentos_prazo && <> · documentos até {fDataHora(evento.documentos_prazo)}</>}</Cartao>
    {!p ? <Carregando /> : <>
      <div className="grid sm:grid-cols-4 gap-3">
        {[[p.equipes.length, 'equipes'], [p.atletas.length, 'atletas'], [p.atletas.filter(a => a.status === 'aprovada').length, 'atletas aprovados'], [p.docs.length, 'documentos pendentes']].map(([n, r]) => <Cartao key={r as string}><div className="font-titulo text-4xl font-bold text-marca">{n}</div><div className="text-sm font-semibold text-slate-600">{r}</div></Cartao>)}
      </div>
      <Cartao><h2 className="font-titulo text-2xl font-bold mb-3">Pendências</h2>
        {!corrigir.length && !p.docs.length && !semFoto ? <Vazio>Nenhuma pendência. 🎉</Vazio> : <div className="grid gap-2">
          {corrigir.map(c => <Link key={c.id} to={c.link} className="rounded-lg border border-amber-300 bg-amber-50 p-3"><b>{c.tipo}: {c.nome}</b> · <Selo status={c.status} rotulo={STATUS_INSCRICAO[c.status]} />{c.observacao_admin && <div className="text-sm mt-1">{c.observacao_admin}</div>}</Link>)}
          {semFoto > 0 && <Link to="/representante/atletas" className="rounded-lg border p-3">{semFoto} atleta(s) sem foto do rosto</Link>}
          {p.docs.slice(0, 12).map(d => <Link key={d.chave} to="/representante/documentos" className="rounded-lg border p-3 flex justify-between gap-2"><span>{d.tipo.nome} · {d.nome}</span><Selo status={d.doc?.status ?? 'pendente_envio'} rotulo={STATUS_DOC[d.doc?.status ?? 'pendente_envio']} /></Link>)}
          {p.docs.length > 12 && <Link to="/representante/documentos" className="text-marca font-semibold">Ver todos os {p.docs.length} documentos pendentes →</Link>}
        </div>}
      </Cartao>
    </>}
  </div>);
}

export function Notificacoes() {
  const [L, setL] = useState<any[] | null>(null);
  const carregar = () => supabase.from('notificacoes').select('*').order('created_at', { ascending: false }).limit(100).then(r => setL(r.data ?? []));
  useEffect(() => { carregar(); }, []);
  return (<div><Titulo sobre="Avisos da organização" acoes={<Botao variante="secundario" onClick={async () => { await supabase.from('notificacoes').update({ lida: true }).eq('lida', false); carregar(); }}>Marcar todas como lidas</Botao>}>Notificações</Titulo>
    {!L ? <Carregando /> : !L.length ? <Vazio>Nenhuma notificação.</Vazio> : <div className="grid gap-2">{L.map(n => <Cartao key={n.id} className={n.lida ? '' : 'border-marca'}><div className="flex justify-between gap-3"><b>{n.titulo}</b><span className="text-xs text-slate-500">{fDataHora(n.created_at)}</span></div>{n.mensagem && <div className="text-sm mt-1">{n.mensagem}</div>}</Cartao>)}</div>}
  </div>);
}

/** Área do atleta: vê a própria ficha (somente leitura) e baixa em PDF. */
export function AreaAtleta() {
  const { perfil } = useAuth(); const { evento } = useEvento();
  const [a, setA] = useState<any>(null), [ins, setIns] = useState<any[]>([]), [docs, setDocs] = useState<any[]>([]);
  useEffect(() => {
    if (!perfil?.atleta_id) return;
    supabase.from('atletas').select('*, instituicoes(nome, sigla)').eq('id', perfil.atleta_id).single().then(r => setA(r.data));
    supabase.from('inscricoes').select('status, modalidades(nome), categorias(nome, naipe), equipes(nome)').eq('atleta_id', perfil.atleta_id).then(r => setIns(r.data ?? []));
    supabase.from('documentos').select('titulo, status, justificativa').eq('atleta_id', perfil.atleta_id).then(r => setDocs(r.data ?? []));
  }, [perfil]);
  if (!a) return <Carregando />;
  return (<div className="grid gap-6">
    <Titulo sobre={a.instituicoes?.nome} acoes={evento && <Botao variante="secundario" onClick={() => fichaAtletaPDF(a, ins.map(i => ({ modalidade: i.modalidades?.nome ?? '', categoria: i.categorias?.nome ?? '', equipe: i.equipes?.nome ?? 'Individual', status: STATUS_INSCRICAO[i.status] })), docs.map(d => ({ titulo: d.titulo, status: STATUS_DOC[d.status] })), `${evento.nome} ${evento.edicao ?? ''}`, evento.cor_primaria)}>Baixar ficha em PDF</Botao>}>{a.nome}</Titulo>
    <Cartao className="flex gap-5 flex-wrap items-start">
      {a.foto_url ? <img src={a.foto_url} alt="Sua foto" className="w-32 h-40 object-cover rounded-lg" /> : <div className="w-32 h-40 rounded-lg bg-slate-100 grid place-items-center text-sm text-slate-500">sem foto</div>}
      <dl className="grid grid-cols-[150px_1fr] gap-2 text-sm"><dt className="font-semibold">Nome esportivo</dt><dd>{a.nome_esportivo}</dd><dt className="font-semibold">Instituição</dt><dd>{a.instituicoes?.sigla}</dd><dt className="font-semibold">Nº de inscrição</dt><dd>{a.numero_inscricao}</dd><dt className="font-semibold">Situação</dt><dd><Selo status={a.status} rotulo={STATUS_INSCRICAO[a.status]} /></dd></dl>
    </Cartao>
    <Cartao><h2 className="font-titulo text-2xl font-bold mb-2">Minhas modalidades</h2>{!ins.length ? <Vazio>Nenhuma inscrição.</Vazio> : <Tabela colunas={['Modalidade', 'Categoria', 'Equipe', 'Situação']}>{ins.map((i, k) => <tr key={k}><td className="px-3 py-2">{i.modalidades?.nome}</td><td className="px-3 py-2">{i.categorias ? `${i.categorias.nome} · ${rotNaipe(i.categorias.naipe)}` : ''}</td><td className="px-3 py-2">{i.equipes?.nome ?? 'Individual'}</td><td className="px-3 py-2"><Selo status={i.status} rotulo={STATUS_INSCRICAO[i.status]} /></td></tr>)}</Tabela>}</Cartao>
    <Cartao><h2 className="font-titulo text-2xl font-bold mb-2">Meus documentos</h2>{!docs.length ? <Vazio>Nenhum documento enviado pela instituição.</Vazio> : <Tabela colunas={['Documento', 'Situação', 'Observação']}>{docs.map((d, k) => <tr key={k}><td className="px-3 py-2">{d.titulo}</td><td className="px-3 py-2"><Selo status={d.status} rotulo={STATUS_DOC[d.status]} /></td><td className="px-3 py-2 text-sm">{d.justificativa}</td></tr>)}</Tabela>}</Cartao>
    <p className="text-sm text-slate-500">Para corrigir dados, foto ou documentos, fale com o responsável da sua instituição. <Link to="/nova-senha" className="text-marca font-semibold">Trocar minha senha</Link></p>
  </div>);
}
