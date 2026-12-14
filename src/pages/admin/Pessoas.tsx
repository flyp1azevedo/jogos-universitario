import { useEffect, useState } from 'react';
import { supabase, msgErro, gerenciarUsuarios } from '../../lib/supabase';
import { PAPEIS, PERMISSOES, useAuth, eAdminGeral, type Papel } from '../../lib/auth';
import { STATUS_CONTA } from '../../lib/util';
import { useLista } from '../../lib/dados';
import { Crud } from '../../components/Crud';
import { Botao, Campo, Carregando, Entrada, Modal, Selecao, Selo, Tabela, Titulo, Vazio, useConfirmar, useToast } from '../../components/ui';

// ------------------------------------------------------------------ usuários (administradores e representantes)
type Tipo = 'admin' | 'rep';
const PAPEIS_ADMIN: Papel[] = ['admin_geral', 'admin_aux', 'admin_modalidade', 'consulta'];

function gerarSenha() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  const a = new Uint32Array(14); crypto.getRandomValues(a);
  return Array.from(a, n => c[n % c.length]).join('') + '7a';
}

export function Usuarios({ tipo }: { tipo: Tipo }) {
  const { perfil } = useAuth(); const toast = useToast(), confirmar = useConfirmar();
  const [L, setL] = useState<any[] | null>(null); const [f, setF] = useState<any | null>(null); const [q, setQ] = useState(''); const [env, setEnv] = useState(false);
  const mods = useLista('modalidades', 'id, nome', undefined, 'ordem');
  const insts = useLista('instituicoes', 'id, nome, sigla', undefined, 'sigla');
  const carregar = async () => {
    let qq = supabase.from('perfis').select('*, instituicoes(sigla)').order('nome');
    qq = tipo === 'rep' ? qq.eq('papel', 'representante') : qq.in('papel', PAPEIS_ADMIN);
    const { data, error } = await qq; if (error) toast(msgErro(error), 'erro'); setL(data ?? []);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar(); }, [tipo]);
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const novo = () => setF({ papel: tipo === 'rep' ? 'representante' : 'admin_aux', status: 'ativo', modalidades_autorizadas: [], instituicoes_autorizadas: [], permissoes: {}, convidar: true, senha: gerarSenha() });

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.nome || !f.email) return toast('Preencha nome e e-mail.', 'erro');
    if (tipo === 'rep' && !f.instituicao_id) return toast('Escolha a instituição do representante.', 'erro');
    if (f.papel === 'admin_modalidade' && !f.modalidades_autorizadas.length) return toast('Marque ao menos uma modalidade autorizada.', 'erro');
    const perfilDados = { nome: f.nome, documento: f.documento || null, telefone: f.telefone || null, usuario: f.usuario || null, cargo: f.cargo || null, papel: f.papel, status: f.status,
      instituicao_id: f.instituicao_id || null, modalidades_autorizadas: f.modalidades_autorizadas, instituicoes_autorizadas: f.instituicoes_autorizadas, permissoes: f.permissoes, email: f.email };
    setEnv(true);
    try {
      if (f.id) await gerenciarUsuarios({ acao: 'atualizar', id: f.id, perfil: perfilDados });
      else await gerenciarUsuarios({ acao: 'criar', email: f.email.trim(), senha: f.convidar ? undefined : f.senha, convidar: f.convidar, perfil: perfilDados, redirectTo: `${location.origin}/nova-senha` });
      toast(f.id ? 'Cadastro atualizado' : f.convidar ? 'Convite enviado por e-mail' : 'Usuário criado. Repasse a senha inicial com segurança.'); setF(null); carregar();
    } catch (er) { toast(msgErro(er), 'erro'); } finally { setEnv(false); }
  };
  const acao = async (u: any, a: string, extra: any = {}, pergunta?: string) => {
    if (pergunta && !(await confirmar(pergunta))) return;
    try { await gerenciarUsuarios({ acao: a, id: u.id, redirectTo: `${location.origin}/nova-senha`, ...extra }); toast('Feito'); carregar(); } catch (er) { toast(msgErro(er), 'erro'); }
  };
  const lista = (L ?? []).filter(u => !q || `${u.nome} ${u.email} ${u.instituicoes?.sigla ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const podeGerir = (u: any) => u.id !== perfil?.id && (eAdminGeral(perfil) || ['representante', 'consulta'].includes(u.papel));

  return (
    <div>
      <Titulo sobre={tipo === 'rep' ? 'Acesso por e-mail e senha' : 'Acesso ao painel'}>{tipo === 'rep' ? 'Responsáveis das equipes' : 'Gerenciar administradores'}</Titulo>
      <p className="text-sm text-slate-600 mb-4">Só o administrador principal cria, bloqueia e exclui acessos. Cada ação fica no histórico de alterações.</p>
      <div className="flex gap-2 mb-3 flex-wrap"><Entrada placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} className="max-w-xs" /><div className="ml-auto" /><Botao onClick={novo}>+ Adicionar</Botao></div>
      {!L ? <Carregando /> : !lista.length ? <Vazio>Nenhum usuário.</Vazio> : (
        <Tabela colunas={['Nome', 'E-mail', tipo === 'rep' ? 'Instituição' : 'Tipo', 'Situação', '']}>
          {lista.map(u => (
            <tr key={u.id}>
              <td className="px-3 py-2 font-semibold">{u.nome}<div className="text-xs text-slate-500 font-normal">{u.cargo}</div></td>
              <td className="px-3 py-2">{u.email}</td>
              <td className="px-3 py-2">{tipo === 'rep' ? u.instituicoes?.sigla : PAPEIS[u.papel as Papel]}</td>
              <td className="px-3 py-2"><Selo status={u.status} rotulo={STATUS_CONTA[u.status]} /></td>
              <td className="px-3 py-2"><div className="flex gap-1 justify-end flex-wrap">{podeGerir(u) && <>
                <Botao variante="secundario" onClick={() => setF({ ...u, permissoes: u.permissoes ?? {} })}>Editar</Botao>
                {u.status === 'pendente' && <Botao onClick={() => acao(u, 'status', { status: 'ativo' })}>Aprovar</Botao>}
                {u.status === 'ativo' ? <Botao variante="secundario" onClick={() => acao(u, 'status', { status: 'bloqueado' }, `Bloquear o acesso de ${u.nome}?`)}>Bloquear</Botao>
                  : u.status !== 'pendente' && <Botao variante="secundario" onClick={() => acao(u, 'status', { status: 'ativo' })}>Reativar</Botao>}
                <Botao variante="secundario" onClick={() => acao(u, 'redefinir_senha', {}, `Enviar e-mail de redefinição de senha para ${u.email}?`)}>Redefinir senha</Botao>
                <Botao variante="secundario" onClick={() => acao(u, 'status', { status: 'desativado' }, `Desativar a conta de ${u.nome}? O histórico é mantido.`)}>Desativar</Botao>
                <Botao variante="perigo" onClick={() => acao(u, 'excluir', {}, `Excluir definitivamente a conta de ${u.nome}? O histórico de alterações é mantido.`)}>Excluir</Botao>
              </>}</div></td>
            </tr>))}
        </Tabela>)}

      <Modal aberto={!!f} titulo={f?.id ? 'Editar usuário' : 'Novo usuário'} onFechar={() => setF(null)} largo>
        {f && <form onSubmit={salvar} className="grid md:grid-cols-2 gap-4">
          <Campo rotulo="Nome completo *"><Entrada value={f.nome ?? ''} onChange={e => set('nome', e.target.value)} /></Campo>
          <Campo rotulo="E-mail *"><Entrada type="email" value={f.email ?? ''} onChange={e => set('email', e.target.value)} /></Campo>
          <Campo rotulo="CPF ou identificador institucional"><Entrada value={f.documento ?? ''} onChange={e => set('documento', e.target.value)} /></Campo>
          <Campo rotulo="Telefone"><Entrada value={f.telefone ?? ''} onChange={e => set('telefone', e.target.value)} /></Campo>
          <Campo rotulo="Nome de usuário (login)"><Entrada value={f.usuario ?? ''} onChange={e => set('usuario', e.target.value)} /></Campo>
          {tipo === 'rep' ? <>
            <Campo rotulo="Cargo ou função"><Entrada value={f.cargo ?? ''} onChange={e => set('cargo', e.target.value)} /></Campo>
            <Campo rotulo="Instituição vinculada *"><Selecao value={f.instituicao_id ?? ''} onChange={e => set('instituicao_id', e.target.value)}><option value="">—</option>{(insts ?? []).map((i: any) => <option key={i.id} value={i.id}>{i.sigla} · {i.nome}</option>)}</Selecao></Campo>
            <Campo rotulo="Modalidades que pode gerenciar" ajuda="Nenhuma marcada = todas as modalidades da instituição." className="md:col-span-2"><div className="flex flex-wrap gap-x-4 gap-y-2 border rounded-lg p-3">{(mods ?? []).map((m: any) => <label key={m.id} className="flex gap-2 items-center text-sm"><input type="checkbox" checked={f.modalidades_autorizadas.includes(m.id)} onChange={e => set('modalidades_autorizadas', e.target.checked ? [...f.modalidades_autorizadas, m.id] : f.modalidades_autorizadas.filter((x: string) => x !== m.id))} />{m.nome}</label>)}</div></Campo>
          </> : (
            <Campo rotulo="Tipo de administrador"><Selecao value={f.papel} onChange={e => set('papel', e.target.value)} disabled={!eAdminGeral(perfil)}>{PAPEIS_ADMIN.map(p => <option key={p} value={p}>{PAPEIS[p]}</option>)}</Selecao></Campo>)}
          <Campo rotulo="Situação da conta"><Selecao value={f.status} onChange={e => set('status', e.target.value)}>{Object.entries(STATUS_CONTA).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</Selecao></Campo>
          {f.papel === 'admin_modalidade' && <Campo rotulo="Modalidades autorizadas *" className="md:col-span-2"><div className="flex flex-wrap gap-x-4 gap-y-2 border rounded-lg p-3">{(mods ?? []).map((m: any) => <label key={m.id} className="flex gap-2 items-center text-sm"><input type="checkbox" checked={f.modalidades_autorizadas.includes(m.id)} onChange={e => set('modalidades_autorizadas', e.target.checked ? [...f.modalidades_autorizadas, m.id] : f.modalidades_autorizadas.filter((x: string) => x !== m.id))} />{m.nome}</label>)}</div></Campo>}
          {tipo === 'admin' && ['admin_aux', 'admin_modalidade'].includes(f.papel) && eAdminGeral(perfil) && (
            <Campo rotulo="Permissões personalizadas" ajuda="Desmarcado = sem acesso. Deixe como está para usar o padrão do tipo." className="md:col-span-2">
              <div className="grid sm:grid-cols-2 gap-2 border rounded-lg p-3">{Object.entries(PERMISSOES).map(([k, r]) => (
                <label key={k} className="flex gap-2 items-center text-sm"><Selecao className="!min-h-0 !py-1 !w-28" value={k in f.permissoes ? String(f.permissoes[k]) : ''} onChange={e => { const p = { ...f.permissoes }; if (e.target.value === '') delete p[k]; else p[k] = e.target.value === 'true'; set('permissoes', p); }}><option value="">Padrão</option><option value="true">Permitir</option><option value="false">Negar</option></Selecao>{r}</label>))}</div>
            </Campo>)}
          {!f.id && <div className="md:col-span-2 grid gap-2 rounded-lg bg-slate-50 p-3">
            <label className="flex gap-2 items-center text-sm font-semibold"><input type="checkbox" checked={f.convidar} onChange={e => set('convidar', e.target.checked)} />Enviar convite por e-mail (a pessoa cria a própria senha)</label>
            {!f.convidar && <Campo rotulo="Senha inicial segura" ajuda="Gerada automaticamente. Repasse por canal seguro: a troca é obrigatória no primeiro acesso."><div className="flex gap-2"><Entrada value={f.senha} onChange={e => set('senha', e.target.value)} className="font-mono" /><Botao type="button" variante="secundario" onClick={() => set('senha', gerarSenha())}>Gerar</Botao></div></Campo>}
          </div>}
          <div className="md:col-span-2 flex justify-end gap-2 border-t pt-3"><Botao type="button" variante="secundario" onClick={() => setF(null)}>Cancelar</Botao><Botao disabled={env}>{env ? 'Salvando…' : 'Salvar'}</Botao></div>
        </form>}
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ instituições
export const camposInstituicao = [
  { k: 'logo_url', rotulo: 'Logotipo', tipo: 'foto' as const, lista: true, proporcao: 1, fotoPasta: (f: any) => f.id ?? 'instituicoes' },
  { k: 'sigla', rotulo: 'Sigla', obrigatorio: true, lista: true },
  { k: 'nome', rotulo: 'Nome completo', obrigatorio: true, lista: true },
  { k: 'cidade', rotulo: 'Cidade', lista: true }, { k: 'estado', rotulo: 'Estado' }, { k: 'endereco', rotulo: 'Endereço', largo: true },
  { k: 'responsavel', rotulo: 'Responsável' }, { k: 'email', rotulo: 'E-mail', tipo: 'email' as const }, { k: 'telefone', rotulo: 'Telefone', tipo: 'tel' as const },
];
export function Instituicoes() {
  return (<div><Titulo sobre="Cadastro">Instituições</Titulo>
    <Crud tabela="instituicoes" titulo="Instituição" ordem={{ col: 'sigla' }}
      campos={[...camposInstituicao, { k: 'ativo', rotulo: 'Ativa', tipo: 'bool', lista: true }]} padroes={{ ativo: true }}
      acoes={r => <RepsDaInstituicao id={r.id} />} />
  </div>);
}
function RepsDaInstituicao({ id }: { id: string }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => { supabase.from('perfis').select('id', { count: 'exact', head: true }).eq('instituicao_id', id).eq('papel', 'representante').then(r => setN(r.count ?? 0)); }, [id]);
  return <span className="text-xs text-slate-500 self-center mr-2">{n ?? '…'} representante(s)</span>;
}
