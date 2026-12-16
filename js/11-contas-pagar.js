/* ---------- CONTAS A PAGAR (Módulo 6, Parte 1A, 02/12) ----------
   Lançar colando a linha digitável (o banco lê valor e vencimento e confere os dígitos), prever contas sem boleto,
   conta mensal (ao pagar, nasce a prevista do mês seguinte) e baixa automática quando o extrato do Inter traz
   o mesmo código de barras. A saída paga entra na conta do plano escolhida aqui (sem passar pelo "Classificar").
   Só quem edita o financeiro (Diretor, Financeiro, Administrador). */
const GRUPOS_CP = [
  ['a_confirmar', 'A confirmar (e-mail)'], ['vencida', 'Vencidas'], ['hoje', 'Vencem hoje'], ['semana', 'Próximos 7 dias'], ['depois', 'Depois'], ['cartao', 'No cartão']];
const FORMAS_CP = { boleto: 'Boleto', pix: 'Pix', transferencia: 'Transferência', cartao: 'Cartão', debito_automatico: 'Débito automático', dinheiro: 'Dinheiro', outro: 'Outro' };
const SITUACAO_CP = { prevista: ['Prevista (valor a confirmar)', 'b-cinza'], a_conferir: ['A confirmar', 'b-azul'], a_pagar: ['A pagar', 'b-ambar'],
                      paga: ['Paga', 'b-verde'], cancelada: ['Cancelada', 'b-cinza'] };
const soDigitos = v => String(v || '').replace(/\D/g, '');
// linha digitável em blocos, para ler e conferir com o papel
const fmtLinha = l => { const d = soDigitos(l);
  if (d.length === 47) return d.replace(/^(\d{5})(\d{5})(\d{5})(\d{6})(\d{5})(\d{6})(\d)(\d{14})$/, '$1.$2 $3.$4 $5.$6 $7 $8');
  if (d.length === 48) return d.replace(/^(\d{12})(\d{12})(\d{12})(\d{12})$/, '$1 $2 $3 $4');
  return d; };
// selo da repetição: "Parcela 3/10" ou "Mensal"
const seloRepete = (c, longo) => c.parcelas ? badge(`Parcela ${c.parcela}/${c.parcelas}`, 'b-azul') : c.recorrente ? badge(longo ? 'Repete todo mês' : 'Mensal', 'b-azul') : '';
// contas calculadas pelo sistema (Parte 1D, D191): comissão do mês e artes da semana
// Parte 1E (D195–D197): salário do usuário (automático) e adiantamento (conta própria, cancelável, ligada ao salário do mês)
const AUTO_CP = { comissao: ['Comissão', '#/comissoes', 'Comissões'], designer: ['Designer', '#/arte', 'Arte › Pagamento dos designers'],   // aba do Diretor na tela Arte (D239)
                  salario: ['Salário', '#/usuarios', 'cadastro do usuário'] };
const eAutoCP = c => !!AUTO_CP[c.origem];
// conta do plano marcada como pessoal: ao pagar, abate o pró-labore do mês (D308)
const seloPessoal = c => c.conta_id && ((S.plano?.contas || []).find(p => p.id === Number(c.conta_id)) || {}).pessoal ? badge('Pró-labore', 'b-digital') : '';
// conta paga no cartão de crédito (D325): o dinheiro sai na fatura; ela é baixada quando a fatura é dividida na Conciliação
const noCartao = c => !!c.cartao_fatura && ['prevista', 'a_pagar'].includes(c.situacao);
const seloCartao = c => noCartao(c) ? ' ' + badge('No cartão · fatura ' + data(c.cartao_fatura).slice(0, 5), 'b-azul') : '';
const podeCartao = c => ['prevista', 'a_pagar'].includes(c.situacao) && !eAutoCP(c) && c.origem !== 'adiantamento' && !interVivo(c);
const seloAuto = c => eAutoCP(c) ? badge(AUTO_CP[c.origem][0], 'b-digital') : c.origem === 'adiantamento' ? badge('Adiantamento', 'b-digital') : '';
/* ---------- Enviar ao Inter (Parte 3, D207–D210) ----------
   O banco decide o que pode ir (c.inter.pode_enviar / motivo); o n8n manda ao Inter e o pagamento fica
   aguardando a aprovação do João Carlos no app. A baixa continua vindo do extrato. */
const COR_INTER = { enviando: 'b-cinza', espera: 'b-cinza', aguardando: 'b-ambar', agendado: 'b-azul', cancelando: 'b-cinza', incerto: 'b-vermelho', pago: 'b-verde' };
const interVivo = c => !!(c.inter && c.inter.situacao && c.inter.situacao !== 'pago');
const seloInter = c => {
  const i = c.inter || {};
  if (i.situacao) return ' ' + badge('Inter: ' + i.rotulo, COR_INTER[i.situacao]);
  const u = i.ultimo;
  if (u && ['recusado', 'falhou'].includes(u.situacao) && ['a_pagar', 'prevista'].includes(c.situacao)) return ' ' + badge('Inter: ' + u.rotulo, 'b-vermelho');
  return '';
};
async function enviarAoInter(ids, btn, reenviar) {
  const cs = ids.map(id => S.cpContas[id]).filter(Boolean);
  if (!cs.length) return;
  const total = cs.reduce((s, c) => s + faltaCP(c), 0);
  const texto = reenviar
    ? `Enviar de novo "${cs[0].beneficiario}" (${brl(faltaCP(cs[0]))})? O sistema cancela no Inter o pagamento que está lá, confere que foi cancelado e só então manda o novo.`
    : `Enviar ao Inter ${cs.length === 1 ? `"${cs[0].beneficiario}"` : cs.length + ' contas'} (${brl(total)})? Cada pagamento fica agendado para o vencimento (conta vencida: hoje) e só sai depois que o João Carlos aprovar no app do Inter.`;
  if (!await confirmar(texto, reenviar ? 'Enviar de novo' : 'Enviar ao Inter')) return false;
  try { await ocupado(btn, () => api('cp_inter_enviar', reenviar ? { id: ids[0], reenviar: true } : { ids })); } catch { return false; }
  toast(reenviar ? 'Pedido enviado. A situação nova aparece na conta em instantes.' : 'Enviado ao Inter. A situação aparece em cada conta em instantes.');
  recarregar(); return true;
}
async function cancelarNoInter(c, btn) {
  const pix = c.inter && c.inter.forma === 'pix';
  if (!pix && !await confirmar(`Cancelar no Inter o pagamento de "${c.beneficiario}" (${brl(c.valor)})? A conta volta para "A pagar".`, 'Cancelar no Inter', true)) return false;
  let r; try { r = await ocupado(btn, () => api('cp_inter_cancelar', { id: c.id })); } catch { return false; }
  if (r && r.pix_app) { await confirmar(r.mensagem || 'Recuse este Pix no app do Inter.', 'Entendi'); return true; }
  toast('Cancelando no Inter. A conta volta para "A pagar" quando o Inter confirmar.');
  recarregar(); return true;
}
async function liberarInter(c, btn) {
  if (!await confirmar('Liberar esta conta? Use só depois de conferir no app do Inter que o pagamento NÃO foi criado. Senão ela pode ser paga duas vezes.', 'Liberar', true)) return false;
  try { await ocupado(btn, () => api('cp_inter_liberar', { id: c.id })); } catch { return false; }
  toast('Conta liberada. Ela pode ser enviada ao Inter de novo.'); recarregar(); return true;
}
// barra "Enviar ao Inter (N contas, R$ X)" das caixinhas da lista
function ligarCaixinhasInter(el) {
  const barra = el.querySelector('#cp-inter-barra'); if (!barra) return;
  const marcadas = () => [...el.querySelectorAll('[data-cp-marca]:checked')].map(x => x.dataset.cpMarca);
  const desenhar = () => {
    const ids = marcadas(), total = ids.reduce((s, id) => s + (S.cpContas[id] ? faltaCP(S.cpContas[id]) : 0), 0);
    barra.style.display = ids.length ? 'flex' : 'none';
    barra.querySelector('[data-txt]').textContent = `${ids.length} conta(s) marcada(s) · ${brl(total)}`;
  };
  el.querySelectorAll('[data-cp-marca]').forEach(x => x.onchange = desenhar);
  barra.querySelector('[data-enviar]').onclick = e => enviarAoInter(marcadas(), e.currentTarget);
  barra.querySelector('[data-limpar]').onclick = () => { el.querySelectorAll('[data-cp-marca]').forEach(x => x.checked = false); desenhar(); };
}

const linkBoleto = c => c.arquivo_drive_id && /^[A-Za-z0-9_-]{10,}$/.test(c.arquivo_drive_id)
  ? `https://drive.google.com/file/d/${c.arquivo_drive_id}/view` : '';

// aba "Canceladas" (D337): tira a conta da tela; o banco guarda o registro com quem excluiu e quando
async function excluirCanceladasCP(ids, btn) {
  if (!ids.length) return;
  const c = S.cpContas[ids[0]], quais = ids.length === 1 && c ? `a conta cancelada de ${c.beneficiario} (${brl(c.valor)})` : `${ids.length} contas canceladas`;
  if (!await confirmar(`Excluir ${quais}? Não dá para trazer de volta pela tela.`, 'Excluir', true)) return;
  let r; try { r = await ocupado(btn, () => api('conta_pagar_excluir', { ids })); } catch { return; }
  toast(Number(r.excluidas) === 1 ? 'Conta excluída.' : `${r.excluidas} contas excluídas.`); recarregar();
}
function ligarExcluirCanceladas(el) {
  const barra = $('#cp-exc-barra', el); if (!barra) return;
  const caixas = $$('[data-cp-exc-marca]', el), todas = $('#cp-exc-todas', el), marcadas = () => caixas.filter(x => x.checked).map(x => x.dataset.cpExcMarca);
  const desenhar = () => {
    const n = marcadas().length;
    barra.style.display = n ? '' : 'none'; todas.checked = n === caixas.length;
    $('[data-txt]', barra).textContent = `${n} ${n === 1 ? 'conta marcada' : 'contas marcadas'}`;
  };
  caixas.forEach(x => x.onchange = desenhar);
  todas.onchange = () => { caixas.forEach(x => x.checked = todas.checked); desenhar(); };
  $('[data-excluir]', barra).onclick = e => excluirCanceladasCP(marcadas(), e.currentTarget);
  $$('[data-cp-exc]', el).forEach(b => b.onclick = () => excluirCanceladasCP([b.dataset.cpExc], b));
  desenhar();
}

/* Parte 1B (D198): um arquivo por conta lançada à mão, no Drive compartilhado das contas a pagar (subpasta do mês do vencimento).
   O banco dá o nome e a pasta; o navegador manda direto para o Google; o n8n confere no Google antes de valer
   e manda o arquivo antigo para a lixeira. */
const TIPOS_ARQ_CP = '.pdf,.png,.jpg,.jpeg,.webp,.heic,.heif';
const aceitaArquivoCP = c => !eAutoCP(c) && c.origem !== 'adiantamento' && c.situacao !== 'cancelada';
async function enviarArquivoCP(contaId, arquivo) {
  if (arquivo.size > 25 * 1024 * 1024) throw new Error('Arquivo muito grande (máximo 25 MB).');
  const mime = arquivo.type || 'application/octet-stream';
  const r = await api('cp_arquivo_enviar', { conta_id: contaId, nome_arquivo: arquivo.name, mime, tamanho: arquivo.size }, true);
  if (!r.upload_url) throw new Error('O Drive não devolveu o endereço de envio.');
  const resp = await new Promise((ok, falha) => {
    const x = new XMLHttpRequest();
    x.open('PUT', r.upload_url);
    x.setRequestHeader('Content-Type', mime);
    x.onload = () => { if (x.status >= 200 && x.status < 300) { try { ok(JSON.parse(x.responseText || '{}')); } catch { falha(new Error('Resposta inválida do Drive.')); } }
                       else falha(new Error(`O Drive recusou o envio (${x.status}).`)); };
    x.onerror = () => falha(new Error('Falha de conexão ao enviar para o Drive.'));
    x.send(arquivo);
  });
  if (!resp.id) throw new Error('O Drive não confirmou o arquivo.');
  return (await api('cp_arquivo_confirmar', { envio_id: r.envio_id, drive_file_id: resp.id }, true)).conta;
}
const ePdf = arquivo => arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name);
// procura a linha digitável no texto do PDF (47 ou 48 números, com ou sem pontos e espaços); quem confere é o banco.
// PDF com senha: usa a senha da conta (D199); sem a senha certa, devolve { protegido: true }
async function lerPdfBoleto(arquivo, senha) {
  if (!ePdf(arquivo)) return { linha: '' };
  try { return { linha: await linhaDoPdf(arquivo, senha) }; }
  catch (e) { return { linha: '', protegido: e && e.name === 'PasswordException' }; }
}
async function linhaDoPdf(arquivo, senha) {
  if (!ePdf(arquivo)) return '';
  await carregarPdfJs();
  const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), password: senha || undefined }).promise;
  const padroes = [/\d{5}[.\s]?\d{5}\s*\d{5}[.\s]?\d{6}\s*\d{5}[.\s]?\d{6}\s*\d\s*\d{14}/,
                   /\d{11}[-\s]?\d\s*\d{11}[-\s]?\d\s*\d{11}[-\s]?\d\s*\d{11}[-\s]?\d/];
  for (let n = 1; n <= Math.min(doc.numPages, 3); n++) {
    const texto = (await (await doc.getPage(n)).getTextContent()).items.map(i => i.str).join(' ').replace(/\s+/g, ' ');
    for (const p of padroes) { const a = texto.match(p); if (a) return soDigitos(a[0]); }
  }
  return '';
}
const senhaDaConta = async c => { if (!c || !c.tem_senha) return '';
  try { return (await api('cp_conta_senha', { id: c.id }, true, true)).senha || ''; } catch { return ''; } };
// confere se o PDF é desta conta (linha digitável, vencimento e valor); devolve o aviso ou '' se bate
async function conferirBoletoDaConta(c, arquivo, senha) {
  if (!ePdf(arquivo)) return '';
  const lido = await lerPdfBoleto(arquivo, senha);
  if (!lido.linha) return lido.protegido
    ? 'O PDF tem senha e a senha desta conta não abriu o arquivo, então não deu para conferir se o boleto é desta conta. Anexar mesmo assim?'
    : 'Não achei a linha digitável neste PDF, então não deu para conferir se o boleto é desta conta. Anexar mesmo assim?';
  let r; try { r = await api('conta_pagar_ler', { linha: lido.linha, id: c.id }, true, true); }
  catch (e) { return `A linha digitável do PDF não confere (${e.message}). Anexar mesmo assim?`; }
  const doPdf = `Este boleto${r.vencimento ? ' vence em ' + data(r.vencimento) : ''}${r.valor ? ' (' + brl(r.valor) + ')' : ''}`;
  if (r.ja_lancada) return `${doPdf} e já é de outra conta: ${r.ja_lancada.beneficiario}, que vence em ${data(r.ja_lancada.vencimento)}. Anexar nesta conta (vence em ${data(c.vencimento)}) mesmo assim?`;
  const outraLinha = c.linha_digitavel && soDigitos(c.linha_digitavel) !== lido.linha;
  const outraData = r.vencimento && r.vencimento !== c.vencimento;
  const outroValor = r.valor && Math.abs(Number(r.valor) - Number(c.valor)) > 0.009 && Math.abs(Number(r.valor) - faltaCP(c)) > 0.009 && c.situacao !== 'prevista';
  if (outraLinha || outraData || outroValor)
    return `${doPdf}, mas a conta vence em ${data(c.vencimento)} (${brl(c.valor)})${outraLinha ? ' e tem outra linha digitável' : ''}. Pode ser o boleto de outro mês. Anexar mesmo assim?`;
  return '';
}
// "Anexar/Trocar boleto" no detalhe da conta
function anexarArquivoCP(c, aoTerminar) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = TIPOS_ARQ_CP;
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const aviso = await aguarde('Conferindo o boleto…', async () => conferirBoletoDaConta(c, f, await senhaDaConta(c)));
    if (aviso && !await confirmar(aviso, 'Anexar mesmo assim')) return;
    if (c.arquivo_drive_id && !await confirmar('Trocar o arquivo desta conta? O antigo vai para a lixeira do Drive.', 'Trocar')) return;
    try { await aguarde('Enviando o arquivo para o Drive…', () => enviarArquivoCP(c.id, f)); }
    catch (e) { toast(e.message === 'Failed to fetch' ? 'Sem conexão com o servidor.' : e.message, true); return; }
    toast('Arquivo salvo no Drive.'); if (aoTerminar) aoTerminar();
  };
  inp.click();
}
// "Tirar boleto": a conta fica sem arquivo e o arquivo vai para a lixeira do Drive
async function tirarArquivoCP(c, aoTerminar) {
  if (!await confirmar('Tirar o arquivo desta conta? Ele vai para a lixeira do Drive e a conta fica sem boleto.', 'Tirar boleto', true)) return;
  try { await aguarde('Tirando o arquivo…', () => api('cp_arquivo_remover', { conta_id: c.id }, true)); }
  catch (e) { toast(e.message === 'Failed to fetch' ? 'Sem conexão com o servidor.' : e.message, true); return; }
  toast('Arquivo tirado da conta.'); if (aoTerminar) aoTerminar();
}

rota('contas-pagar', async (_p, el) => {
  if (!pode('edita_financeiro')) throw new Error('Seu perfil não acessa o contas a pagar.');
  definirTopoEm(el, 'Contas a pagar', `<button class="btn" onclick="recarregar()">Atualizar</button><button class="btn" id="cp-ler-email" title="Lê agora os e-mails com o marcador &quot;Contas a pagar&quot; da diretoria@">Ler e-mails agora</button><button class="btn prim" id="cp-nova">Nova conta</button>`);
  // filtros combinados (todos valem juntos): busca, período, conta do plano (ou "sem conta") e grupo do plano
  const f = S.cache.filtroCP || (S.cache.filtroCP = { aba: 'abertas', busca: '', de: '', ate: '', conta_id: '', grupo: '' });
  const abas = [['abertas', 'Em aberto'], ['pagas', 'Pagas'], ['canceladas', 'Canceladas'], ['fornecedores', 'Fornecedores']];
  const chips = `<div class="chips" style="margin-bottom:12px">${abas.map(([k, n]) => `<button class="chip ${f.aba === k ? 'ativo' : ''}" data-aba-cp="${k}">${n}</button>`).join('')}</div>`;
  const ligarAbas = () => $$('[data-aba-cp]', el).forEach(b => b.onclick = () => { f.aba = b.dataset.abaCp; f.de = ''; f.ate = ''; zerarLista('cp'); recarregar(); });
  if (f.aba === 'fornecedores') {   // saldo de cada fornecedor (D320; a tela fica no 10-contas.js)
    definirTopoEm(el, 'Contas a pagar', '<button class="btn" onclick="recarregar()">Atualizar</button>');
    S.plano = await api('plano_contas'); await fornecedoresSaldo(el, chips); ligarAbas(); return;
  }
  const [r, plano] = await Promise.all([api('contas_pagar', { ...f, limite: limLista('cp') }), api('plano_contas')]);
  S.plano = plano;
  const contas = r.contas; S.cpContas = Object.fromEntries(contas.map(c => [c.id, c]));
  const listaFiltroConta = [{ id: 'sem', rot: 'Sem conta do plano', grupo: '' }, ...listaContasBusca('saida', false, f.conta_id)];
  const rotData = { abertas: 'Vencimento', pagas: 'Pago em', canceladas: 'Cancelada em' }[f.aba];
  const de = f.de || (f.aba !== 'abertas' ? r.de || '' : ''), ate = f.ate || (f.aba !== 'abertas' ? r.ate || '' : '');
  const ativos = [
    f.busca && ['busca', `Busca: ${f.busca}`],
    (f.de || f.ate) && ['periodo', `${rotData}: ${f.de ? data(f.de) : '…'} a ${f.ate ? data(f.ate) : '…'}`],
    f.conta_id && ['conta_id', `Conta: ${(listaFiltroConta.find(x => String(x.id) === String(f.conta_id)) || {}).rot || '?'}`],
    f.grupo && ['grupo', `Grupo: ${NOME_GRUPO[f.grupo] || f.grupo}`]].filter(Boolean);
  const busca = `<div class="linha-form" style="margin-bottom:8px;flex-wrap:wrap">
      <label class="campo" style="flex:2;min-width:180px">Buscar<input type="search" id="cp-busca" value="${esc(f.busca)}" placeholder="Quem recebe ou descrição"></label>
      <label class="campo" style="max-width:170px">${esc(rotData)} de<input type="date" id="cp-de" value="${esc(de)}"></label>
      <label class="campo" style="max-width:170px">até<input type="date" id="cp-ate" value="${esc(ate)}"></label></div>
    <div class="linha-form" style="margin-bottom:8px;flex-wrap:wrap">
      ${campoContaBusca('cp-fconta', f.conta_id, listaFiltroConta, 'Conta do plano')}
      <label class="campo" style="min-width:180px">Grupo do plano<select id="cp-fgrupo"><option value="">Todos</option>${GRUPOS_CONTA.filter(([g]) => g !== 'receita').map(([g, n]) => `<option value="${g}" ${g === f.grupo ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
    ${ativos.length ? `<div class="chips" style="margin-bottom:12px;align-items:center">${ativos.map(([k, t]) => `<button class="chip ativo" data-tira-filtro="${k}" title="Tirar este filtro">${esc(t)} ×</button>`).join('')}
      ${ativos.length > 1 ? '<button class="btn link peq" id="cp-limpar">Limpar filtros</button>' : ''}</div>` : '<div style="margin-bottom:12px"></div>'}`;
  const totalFiltro = ativos.length && r.total ? `<p class="small" style="margin:10px 0 0">No filtro: <b>${esc(r.total)}</b> conta(s) · <b class="num">${brl(r.soma)}</b></p>` : '';
  let corpo;
  if (f.aba === 'abertas') {
    const rs = r.resumo || {};
    const cartoes = `<div class="grade" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:14px">${GRUPOS_CP.map(([k, n]) => {
      const g = rs[k] || {};
      if (['a_confirmar', 'cartao'].includes(k) && !Number(g.qtd)) return '';
      return `<div class="cartao-num ${k === 'vencida' && Number(g.qtd) ? 'alerta-num' : ''}"><span class="n num">${brl(g.valor || 0)}</span>
        <span class="small" style="display:block">${n}</span><span class="muted small">${esc(g.qtd || 0)} conta(s)</span></div>`; }).join('')}</div>`;
    const abrir = f.busca && contas.length <= 3;
    const grupos = GRUPOS_CP.map(([k, n]) => {
      const cs = contas.filter(c => c.grupo === k);
      if (!cs.length) return '';
      const soma = cs.reduce((s, c) => s + faltaCP(c), 0);
      const resumo = `<span style="display:inline-flex;justify-content:space-between;gap:12px;width:calc(100% - 28px);vertical-align:middle">
        <span>${esc(n)} <span class="small muted">· ${cs.length}</span></span><b class="num">${brl(soma)}</b></span>`;
      const topoGrupo = k === 'a_confirmar' ? `<p class="small muted" style="margin:0 0 8px">Chegaram por e-mail e ainda não contam nos totais.
        <button class="btn peq prim" data-cp-confirmar>Ver e confirmar</button></p>` : '';
      return blocoExp('cp-g-' + k, resumo, topoGrupo + tabelaContasPagar(cs), abrir || ['a_confirmar', 'vencida', 'hoje', 'semana'].includes(k));
    }).join('');
    const barraInter = `<div id="cp-inter-barra" class="painel" style="position:sticky;top:0;z-index:5;margin-bottom:10px;padding:8px 12px;display:none;gap:10px;align-items:center;flex-wrap:wrap">
      <span class="small" data-txt></span><button class="btn prim peq" data-enviar>Enviar ao Inter</button><button class="btn link peq" data-limpar>Desmarcar</button></div>`;
    corpo = busca + cartoes + barraInter + (contas.length ? `<div class="lista-exp">${grupos}</div>` : `<div class="vazio">${ativos.length ? 'Nenhuma conta neste filtro.' : 'Nenhuma conta em aberto.'}</div>`) + totalFiltro;
  } else {
    const pagas = f.aba === 'pagas';
    corpo = busca + `<p class="small" style="margin:0 0 10px">${pagas ? 'Pagas' : 'Canceladas'} de ${data(de)} a ${data(ate)}: <b>${esc(r.total)}</b> conta(s) · <b class="num">${brl(r.soma)}</b></p>`
      + (!contas.length ? '<div class="vazio">Nenhuma conta neste filtro.</div>' : `<div class="tabela-wrap"><table>
        <thead><tr>${pagas ? '' : '<th style="width:26px"><input type="checkbox" id="cp-exc-todas" aria-label="Marcar todas"></th>'}<th>${pagas ? 'Pago em' : 'Cancelada em'}</th><th>Quem recebe</th><th>Conta</th><th class="dir">Valor</th><th></th></tr></thead>
        <tbody>${contas.map(c => `<tr>
          ${pagas ? '' : `<td><input type="checkbox" data-cp-exc-marca="${esc(c.id)}" aria-label="Marcar"></td>`}<td class="num">${pagas ? data(c.pago_em) : data(c.cancelado_em)}</td>
          <td>${esc(c.beneficiario)}<div class="small muted">${esc([c.descricao, 'venc. ' + data(c.vencimento)].filter(Boolean).join(' · '))}</div></td>
          <td class="small">${c.conta_id ? esc(nomeConta(c.conta_id)) : '<span class="muted">sem conta</span>'}</td>
          <td class="dir num">${brl(pagas ? (c.valor_pago ?? c.valor) : c.valor)}
            <div class="small muted">${pagas ? (c.quitada_menor ? `quitada · era ${brl(c.valor)}` : (c.pagamentos || []).length > 1 ? `${c.pagamentos.length} pagamentos` : c.pago_como === 'extrato' ? 'pelo extrato' : 'à mão') : esc(c.cancelado_motivo || '')}</div></td>
          <td class="dir" style="white-space:nowrap"><button class="btn link peq" data-cp-ver="${esc(c.id)}">Ver</button>${pagas ? '' : `<button class="btn link peq" data-cp-exc="${esc(c.id)}">Excluir</button>`}</td></tr>`).join('')}</tbody></table></div>
      ${pagas ? '' : '<div class="barra-acao" id="cp-exc-barra" style="display:none"><span data-txt></span><button class="btn" data-excluir>Excluir selecionadas</button></div>'}`);
  }
  el.innerHTML = `
    <div class="painel filtros">${chips}${corpo}
      ${rodapeLista('cp', contas.length, r.total, 'conta(s)')}
      ${blocoExp('cp-como', 'Como funciona', `<p class="small muted" style="margin:0">Cole a linha digitável do boleto: o sistema confere os números e preenche o valor e o vencimento.
        Quando o pagamento aparece no extrato do Inter com o mesmo código de barras, a conta vira <b>paga</b> sozinha e a saída já entra na conta do plano escolhida (não fica sem classificação).
        Conta paga por Pix, transferência ou débito automático também vira paga sozinha quando o extrato traz uma saída para o <b>mesmo CPF/CNPJ</b> de quem recebe, com o <b>mesmo valor</b> e até 5 dias do vencimento (por isso vale preencher o CPF/CNPJ).
        Conta cujo valor ainda não se sabe (luz, água…) entra como <b>prevista</b>, com o valor aproximado; quando o valor certo chega, é só lançar: ele entra no lugar da prevista do mesmo beneficiário (até 20 dias de diferença no vencimento).
        Em "Repetição": "Todo mês, sem fim" faz nascer a conta do mês seguinte ao pagar; "Parcelado" (ex.: parcela 3 de 10) faz nascer a próxima parcela até a última. Conta paga de outro jeito ou <b>aos poucos</b>: use "Marcar pagamento" e marque uma ou mais saídas do extrato. Enquanto a soma não chega ao valor, a conta fica em aberto só com o que falta.
        Nada é apagado: cancelar guarda o motivo.
        <b>Pró-labore:</b> conta com este selo é gasto pessoal do Diretor; ao ser paga, abate o pró-labore do mês.
        <b>Contas por e-mail:</b> marque o e-mail com o marcador "Contas a pagar" no Gmail da diretoria@. Às 7h dos dias úteis (ou em "Ler e-mails agora") o sistema lê o boleto, lança a conta (ou põe o boleto na conta que já existe) e guarda o PDF no Drive; a conta fica "A confirmar", fora dos totais, e chega uma tarefa para o João Carlos confirmar. Se o extrato mostrar o pagamento antes, ela se confirma sozinha.
        O arquivo da conta (boleto, nota) vai para o Drive compartilhado das contas a pagar, na pasta do mês do vencimento, com data, nome e valor no nome; trocar manda o antigo para a lixeira do Drive. Ao anexar, o sistema confere se o boleto é desta conta (data e valor). Boleto com senha: escreva a senha na conta; a próxima parcela já nasce com ela.<br>
        <b>Comissão</b> (de cada vendedor, vence no 5º dia útil do mês seguinte) e <b>Designer</b> (artes prontas de segunda a domingo, vence na terça seguinte) entram sozinhas, com o valor das telas Comissões e Arte › Pagamento dos designers, e não são editadas aqui.
        Ficam "previstas" até o mês ou a semana terminar. Pagar aqui marca na outra tela (e o contrário). Se o valor de um período já pago mudar, a diferença entra na conta seguinte da pessoa.
        Para a baixa automática do Pix, preencha o CPF/CNPJ do vendedor ou do designer em "Quem recebe".<br>
        <b>Salário</b> dos usuários: cadastre em <a href="#/usuarios">Usuários</a> (bloco "Salário"). A conta nasce todo mês, vence no dia combinado (se cair em fim de semana ou feriado, no dia útil anterior) e mostra o valor líquido:
        salário − adiantamentos − descontos. Adiantamento é uma conta própria, no dia em que o dinheiro sai; se for cancelado, o valor volta para o salário. Quem não é usuário entra como conta comum, repetida todo mês.<br>
        <b>Enviar ao Inter</b> (boleto pela linha digitável, Pix pela chave): marque as contas na lista e use "Enviar ao Inter", ou abra a conta. O pagamento fica agendado para o vencimento (vencida: hoje; boleto em fim de semana: dia útil seguinte) e só sai depois que o João Carlos aprovar no app do Inter.
        A situação ("aguardando aprovação", "agendado") se atualiza a cada 15 minutos. Se o Inter recusar ou o pagamento for cancelado ou expirar, a conta volta para "A pagar" e a Fátima recebe uma tarefa. A baixa continua vindo do extrato.
        Enquanto a conta está no Inter, não dá para editar, cancelar ou marcar pagamento. Conta paga em parte: o Pix vai só com o que falta. Boleto: "Cancelar no Inter" ou "Enviar de novo" (cancela o anterior antes). Pix: o Inter não deixa cancelar pela API; recuse no app.</p>`, false, 'leve')}
    </div>`;
  $('#cp-nova').onclick = () => modalContaPagar();
  $('#cp-ler-email').onclick = e => lerEmailsContas(e.target);
  $$('[data-cp-confirmar]').forEach(b => b.onclick = () => confirmarContasEmail(''));
  // o período é de cada aba (vencimento, pagamento ou cancelamento): trocar de aba limpa só o período
  ligarAbas();
  ligarMais(el, 'cp', recarregar);
  const filtrar = () => { zerarLista('cp'); recarregar(); };
  let t; $('#cp-busca').oninput = e => { f.busca = e.target.value; clearTimeout(t); t = setTimeout(filtrar, 450); };
  $('#cp-de').onchange = e => { f.de = e.target.value; if (!f.ate && e.target.value && f.aba !== 'abertas') f.ate = ate; filtrar(); };
  $('#cp-ate').onchange = e => { f.ate = e.target.value; if (!f.de && e.target.value && f.aba !== 'abertas') f.de = de; filtrar(); };
  $('#cp-fgrupo').onchange = e => { f.grupo = e.target.value; filtrar(); };
  const fconta = $('#cp-fconta'); prepararContaBusca(fconta, listaFiltroConta);
  fconta.onchange = () => {
    const id = valorContaBusca(fconta);
    if (id === null) return toast('Escolha uma conta do plano da lista (digite o número ou parte do nome).', true);
    if (id !== String(f.conta_id || '')) { f.conta_id = id; filtrar(); }
  };
  $$('[data-tira-filtro]').forEach(b => b.onclick = () => {
    const k = b.dataset.tiraFiltro;
    if (k === 'periodo') { f.de = ''; f.ate = ''; } else f[k] = '';
    filtrar();
  });
  const limpar = $('#cp-limpar'); if (limpar) limpar.onclick = () => { Object.assign(f, { busca: '', de: '', ate: '', conta_id: '', grupo: '' }); filtrar(); };
  $$('[data-cp-ver]').forEach(b => b.onclick = () => verContaPagar(b.dataset.cpVer));
  $$('[data-cp-copiar]').forEach(b => b.onclick = async () => { const c = S.cpContas[b.dataset.cpCopiar]; if (c && await copiarTexto(c.linha_digitavel)) toast('Linha digitável copiada.'); });
  $$('[data-cp-chave]').forEach(b => b.onclick = async () => { const c = S.cpContas[b.dataset.cpChave]; if (c && await copiarTexto(c.chave_pix)) toast('Chave Pix copiada.'); });
  $$('[data-cp-pagar]').forEach(b => b.onclick = () => modalBaixarContaPagar(S.cpContas[b.dataset.cpPagar]));
  ligarCaixinhasInter(el); ligarExcluirCanceladas(el);
});

// a conta prevista fica no grupo da data dela, com o selo "Prevista" (valor ainda a confirmar)
function tabelaContasPagar(cs) {
  return `<div class="tabela-wrap"><table>
    <thead><tr><th style="width:26px"></th><th>Vence</th><th>Quem recebe</th><th>Conta</th><th class="dir">Valor</th><th></th></tr></thead>
    <tbody>${cs.map(c => `<tr>
      <td>${c.inter && c.inter.pode_enviar ? `<input type="checkbox" data-cp-marca="${esc(c.id)}" title="Marcar para enviar ao Inter">` : ''}</td>
      <td class="num">${data(c.vencimento)}</td>
      <td><b>${esc(c.beneficiario)}</b> ${seloAuto(c)}${seloPessoal(c)}${seloRepete(c)}${c.situacao === 'a_conferir' ? ' ' + badge('A confirmar', 'b-azul') : ''}${c.situacao === 'prevista' ? ' ' + badge('Prevista', 'b-cinza') : ''}${seloCartao(c)}${seloInter(c)}
        <div class="small muted">${esc([FORMAS_CP[c.forma] || '', c.descricao].filter(Boolean).join(' · '))}</div></td>
      <td class="small">${c.conta_id ? esc(nomeConta(c.conta_id)) : '<span class="muted">sem conta</span>'}</td>
      <td class="dir num">${brl(faltaCP(c))}${Number(c.pago_total) ? `<div class="small muted">falta · pago ${brl(c.pago_total)} de ${brl(c.valor)}</div>` : ''}${c.situacao === 'prevista' ? '<div class="small muted">previsto</div>' : ''}</td>
      <td class="dir" style="white-space:nowrap">
        ${c.linha_digitavel ? `<button class="btn link peq" data-cp-copiar="${esc(c.id)}" title="Copiar a linha digitável">Copiar linha</button>` : ''}
        ${c.forma === 'pix' && c.chave_pix ? `<button class="btn link peq" data-cp-chave="${esc(c.id)}" title="Copiar a chave Pix">Copiar chave</button>` : ''}
        ${linkBoleto(c) ? `<a class="btn link peq" href="${esc(linkBoleto(c))}" target="_blank" rel="noopener">Boleto</a>` : ''}
        ${(eAutoCP(c) && c.situacao === 'prevista') || interVivo(c) || noCartao(c) ? '' : `<button class="btn link peq" data-cp-pagar="${esc(c.id)}">Pagar</button>`}
        <button class="btn link peq" data-cp-ver="${esc(c.id)}">Ver</button></td></tr>`).join('')}</tbody></table></div>`;
}

// escolhe a fatura do cartão em que a conta entra, ou tira do cartão
function modalCartaoCP(c) {
  const fats = (S.plano?.cartao_faturas || []).slice(), atual = c.cartao_fatura;
  if (atual && !fats.includes(atual)) fats.unshift(atual);
  const m = abrirModal({ titulo: 'Pagar no cartão', corpo: `
    <p style="margin:0 0 12px"><b>${esc(c.beneficiario)}</b> · ${brl(faltaCP(c))}</p>
    <label class="campo" style="max-width:260px">Fatura<select id="ct-fat">${fats.map(f => `<option value="${esc(f)}" ${f === atual ? 'selected' : ''}>vence ${esc(data(f))}</option>`).join('')}</select></label>
    <p class="small muted" style="margin:0">A conta fica paga quando a fatura for dividida na Conciliação.</p>`,
    rodape: `<button class="btn" data-v>Voltar</button>${noCartao(c) ? '<button class="btn" data-tirar>Tirar do cartão</button>' : ''}<button class="btn prim" data-s>Salvar</button>` });
  const gravar = async (btn, fatura, msg) => {
    try { await ocupado(btn, () => api('conta_pagar_cartao', { id: c.id, fatura })); } catch { return; }
    m.fechar(); toast(msg); recarregar();
  };
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = e => gravar(e.currentTarget, $('#ct-fat', m.el).value, 'Conta no cartão.');
  const t = m.el.querySelector('[data-tirar]'); if (t) t.onclick = e => gravar(e.currentTarget, '', 'Conta fora do cartão.');
}

// detalhe de uma conta (janela), com as ações que servem para a situação dela
function verContaPagar(id) {
  const c = S.cpContas[id]; if (!c) return;
  const aberta = ['prevista', 'a_conferir', 'a_pagar'].includes(c.situacao);
  const auto = eAutoCP(c), [, rotaAuto, telaAuto] = AUTO_CP[c.origem] || [];
  const linha = (rot, v) => v ? `<tr><td class="muted small" style="width:130px">${esc(rot)}</td><td>${v}</td></tr>` : '';
  const it = c.inter || {}, vivo = interVivo(c);
  const txtInter = it.situacao ? `${badge(it.rotulo, COR_INTER[it.situacao])} <span class="small muted">${esc([
      it.data_pagamento && (it.forma === 'pix' ? 'Pix' : 'boleto') + ' para ' + data(it.data_pagamento),
      it.enviado_em && 'enviado ' + dataHora(it.enviado_em) + (it.enviado_por ? ' por ' + it.enviado_por : '')].filter(Boolean).join(' · '))}</span>`
      + (it.pix_recusar_no_app ? '<div class="small muted">Para cancelar este Pix, recuse no app do Inter (a API não cancela Pix).</div>' : '')
      + (it.situacao === 'incerto' ? '<div class="small">Confira no app do Inter se o pagamento foi criado. Se não foi, use "Liberar".</div>' : '')
      + (it.erro ? `<div class="small muted">${esc(it.erro)}</div>` : '')
    : it.ultimo ? `${badge(it.ultimo.rotulo, ['recusado', 'falhou'].includes(it.ultimo.situacao) ? 'b-vermelho' : 'b-cinza')} <span class="small muted">${esc([dataHora(it.ultimo.em), it.ultimo.erro].filter(Boolean).join(' · '))}</span>`
    : '';
  const m = abrirModal({ titulo: c.beneficiario, largo: true, corpo: `
    <p style="margin:0 0 10px">${badge(...SITUACAO_CP[c.situacao])} ${seloAuto(c)} ${seloPessoal(c)} ${seloRepete(c, true)}${seloCartao(c)}${seloInter(c)}</p>
    ${aberta && !noCartao(c) && !it.situacao && !it.pode_enviar && it.motivo && ['boleto', 'pix'].includes(c.forma) ? `<p class="small muted" style="margin:0 0 10px">Enviar ao Inter: ${esc(it.motivo)}</p>` : ''}
    ${c.origem === 'salario' ? `<p class="small muted" style="margin:0 0 10px">Salário calculado pelo sistema a partir do bloco "Salário" no <a href="${rotaAuto}">${esc(telaAuto)}</a>:
      salário − adiantamentos − descontos. O valor muda sozinho quando um adiantamento ou desconto é lançado ou cancelado. Para mudar o salário ou lançar adiantamento e desconto, abra a pessoa em Usuários.</p>`
      : c.origem === 'adiantamento' ? `<p class="small muted" style="margin:0 0 10px">Adiantamento de salário. Já está descontado do salário do mês. Se cancelar, o valor volta para o salário.</p>`
      : auto ? `<p class="small muted" style="margin:0 0 10px">Calculada pelo sistema a partir da tela <a href="${rotaAuto}"${c.origem === 'designer' ? ` onclick="S.cache.abaArte='designers'"` : ''}>${esc(telaAuto)}</a>: o valor muda sozinho quando ${c.origem === 'comissao' ? 'a comissão do mês muda' : 'as artes da semana mudam'}.
      ${c.situacao === 'prevista' ? (c.origem === 'comissao' ? 'Fica "prevista" até o mês terminar.' : 'Fica "prevista" até o domingo.') : ''}
      Marcar como paga aqui marca também na outra tela (e o contrário).</p>` : ''}
    <table><tbody>
      ${linha('Valor', `<b class="num">${brl(c.valor)}</b>${c.situacao === 'prevista' ? ` <span class="small muted">(${auto ? 'pode mudar até o fim do período' : 'aproximado'})</span>` : ''}`)}
      ${linha('Ajuste', auto && Number(c.auto_ajuste) ? `${Number(c.auto_ajuste) < 0 ? 'Desconto' : 'Acréscimo'} de <b class="num">${brl(Math.abs(c.auto_ajuste))}</b> <span class="small muted">(diferença de um período já pago)</span>` : '')}
      ${linha('Vencimento', esc(data(c.vencimento)))}
      ${linha('Forma', esc(FORMAS_CP[c.forma] || ''))}
      ${linha('Chave Pix', c.chave_pix ? `<span style="word-break:break-all">${esc(c.chave_pix)}</span>${c.chave_de_quem_recebe ? ' <span class="small muted">(de "Quem recebe")</span>' : ''} <button class="btn link peq" data-chave>Copiar</button>`
        : c.forma === 'pix' ? '<span class="small muted">sem chave: preencha em "Quem recebe"</span>' : '')}
      ${linha('Descrição', esc(c.descricao || ''))}
      ${linha('Conta do plano', c.conta_id ? esc(nomeConta(c.conta_id)) + (c.centro_id ? ` · ${esc(nomeCentro(c.centro_id))}` : '') : '<span class="muted">sem conta (a saída fica sem classificação)</span>')}
      ${linha('Linha digitável', c.linha_digitavel ? `<span class="num" style="word-break:break-all">${esc(fmtLinha(c.linha_digitavel))}</span>` : '')}
      ${linha('Boleto', linkBoleto(c) ? `<a href="${esc(linkBoleto(c))}" target="_blank" rel="noopener">${esc(c.arquivo_nome || 'Abrir no Drive')}</a>` : '')}
      ${linha('Senha do PDF', c.tem_senha ? '<span id="cp-senha-v">••••••</span> <button class="btn link peq" data-senha-ver>Ver</button> <button class="btn link peq" data-senha-cop>Copiar</button>' : '')}
      ${linha('CPF/CNPJ', c.documento ? esc(fmtDoc(c.documento)) : '')}
      ${linha('Observação', esc(c.observacao || ''))}
      ${linha('Competência', c.competencia ? `${esc(c.competencia.slice(5, 7) + '/' + c.competencia.slice(0, 4))} <span class="small muted">(no DRE entra neste mês)</span>` : '')}
      ${linha('No Inter', txtInter)}
      ${linha('Pago', Number(c.pago_total) ? `<b class="num">${brl(c.pago_total)}</b> de ${brl(c.valor)}${aberta ? ` · falta <b class="num">${brl(faltaCP(c))}</b>` : c.quitada_menor ? ' · dada por quitada' : ''}` : '')}
      ${linha('Pagamentos', (c.pagamentos || []).map(p => `<div>${esc(data(p.data))} · <b class="num">${brl(p.valor)}</b> · <span class="small muted">${p.como === 'extrato' ? esc(p.descricao || 'pelo extrato') : 'fora do extrato'}</span>
        ${p.rateio ? '<span class="small muted">· divisão da fatura</span>' : aberta && vivo ? '' : `<button class="btn link peq" data-desf-um="${esc(p.id)}">Desfazer</button>`}</div>`).join(''))}
      ${linha('Cancelada', c.cancelado_em ? `${esc(dataHora(c.cancelado_em))} · ${esc(c.cancelado_motivo || '')}` : '')}
      ${linha('Lançada', `${esc(dataHora(c.criado_em))}${c.criado_por ? ' · ' + esc(c.criado_por) : ''}${c.origem === 'recorrencia' ? ' · gerada pela conta do mês anterior' : c.origem === 'email' ? ' · lida do e-mail' : auto ? ' · pelo sistema' : ''}`)}
    </tbody></table>`,
    rodape: `<button class="btn" data-v>Fechar</button>
      <button class="btn" data-ben>Quem recebe</button>
      ${aberta && !auto && !vivo && !Number(c.pago_total) ? '<button class="btn" data-canc>Cancelar conta</button>' : ''}
      ${aberta && !auto && !vivo && c.origem !== 'adiantamento' ? '<button class="btn" data-ed>Editar</button>' : ''}
      ${it.pode_liberar ? '<button class="btn" data-int-lib>Liberar</button>' : ''}
      ${it.pode_cancelar ? '<button class="btn" data-int-can>Cancelar no Inter</button>' : ''}
      ${it.pode_reenviar ? '<button class="btn" data-int-re>Enviar de novo</button>' : ''}
      ${it.pode_enviar ? '<button class="btn prim" data-int-env>Enviar ao Inter</button>' : ''}
      ${aceitaArquivoCP(c) && c.arquivo_drive_id ? '<button class="btn" data-arq-tirar>Tirar boleto</button>' : ''}
      ${aceitaArquivoCP(c) ? `<button class="btn" data-arq>${c.arquivo_drive_id ? 'Trocar boleto' : 'Anexar boleto'}</button>` : ''}
      ${c.quitada_menor ? '<button class="btn prim" data-reabrir>Reabrir (falta pagar)</button>' : ''}
      ${c.situacao === 'paga' && (c.pagamentos || []).length !== 1 && !(c.pagamentos || []).some(p => p.rateio) ? '<button class="btn" data-desf>Desfazer todos os pagamentos</button>' : ''}
      ${aberta && Number(c.pago_total) && c.origem !== 'adiantamento' ? '<button class="btn" data-quitar>Dar por quitada</button>' : ''}
      ${c.linha_digitavel && aberta ? '<button class="btn" data-cop>Copiar linha</button>' : ''}
      ${c.situacao === 'a_conferir' ? '<button class="btn prim" data-cfm>Confirmar (e-mail)</button>' : ''}
      ${podeCartao(c) ? `<button class="btn" data-cartao>${noCartao(c) ? 'Cartão…' : 'Pagar no cartão'}</button>` : ''}
      ${aberta && !noCartao(c) && !vivo && !(auto && c.situacao === 'prevista') && c.situacao !== 'a_conferir' ? `<button class="btn ${it.pode_enviar ? '' : 'prim'}" data-pg>Marcar pagamento</button>` : ''}` });
  const q = s => m.el.querySelector(s);
  q('[data-v]').onclick = m.fechar;
  if (q('[data-int-env]')) q('[data-int-env]').onclick = async e => { if (await enviarAoInter([c.id], e.currentTarget)) m.fechar(); };
  if (q('[data-int-re]')) q('[data-int-re]').onclick = async e => { if (await enviarAoInter([c.id], e.currentTarget, true)) m.fechar(); };
  if (q('[data-int-can]')) q('[data-int-can]').onclick = async e => { if (await cancelarNoInter(c, e.currentTarget)) m.fechar(); };
  if (q('[data-int-lib]')) q('[data-int-lib]').onclick = async e => { if (await liberarInter(c, e.currentTarget)) m.fechar(); };
  q('[data-ben]').onclick = () => { m.fechar(); modalBeneficiarioCP(c.beneficiario_id); };
  if (q('[data-chave]')) q('[data-chave]').onclick = async () => { if (await copiarTexto(c.chave_pix)) toast('Chave Pix copiada.'); };
  if (q('[data-ed]')) q('[data-ed]').onclick = () => { m.fechar(); modalContaPagar(c); };
  if (q('[data-arq]')) q('[data-arq]').onclick = () => anexarArquivoCP(c, () => { m.fechar(); recarregar(); });
  if (q('[data-arq-tirar]')) q('[data-arq-tirar]').onclick = () => tirarArquivoCP(c, () => { m.fechar(); recarregar(); });
  if (q('[data-senha-ver]')) q('[data-senha-ver]').onclick = async () => { const s = await senhaDaConta(c); q('#cp-senha-v').textContent = s || '(sem senha)'; };
  if (q('[data-senha-cop]')) q('[data-senha-cop]').onclick = async () => { const s = await senhaDaConta(c); if (s && await copiarTexto(s)) toast('Senha copiada.'); };
  if (q('[data-cartao]')) q('[data-cartao]').onclick = () => { m.fechar(); modalCartaoCP(c); };
  if (q('[data-pg]')) q('[data-pg]').onclick = () => { m.fechar(); modalBaixarContaPagar(c); };
  if (q('[data-cfm]')) q('[data-cfm]').onclick = () => { m.fechar(); confirmarContasEmail(''); };
  if (q('[data-cop]')) q('[data-cop]').onclick = async () => { if (await copiarTexto(c.linha_digitavel)) toast('Linha digitável copiada.'); };
  if (q('[data-canc]')) q('[data-canc]').onclick = () => { m.fechar(); modalCancelarContaPagar(c); };
  m.el.querySelectorAll('[data-desf-um]').forEach(b => b.onclick = async e => {
    const btn = e.currentTarget;
    if (!await confirmar('Desfazer este pagamento? O valor volta a faltar na conta e a saída do extrato (se houver) fica livre de novo.', 'Desfazer')) return;
    try { await ocupado(btn, () => api('conta_pagar_baixar', { id: c.id, desfazer: true, pagamento_id: btn.dataset.desfUm })); } catch { return; }
    m.fechar(); toast('Pagamento desfeito.'); recarregar();
  });
  if (q('[data-reabrir]')) q('[data-reabrir]').onclick = async e => {
    try { await ocupado(e.currentTarget, () => api('conta_pagar_baixar', { id: c.id, reabrir: true })); } catch { return; }
    m.fechar(); toast(`Conta reaberta em "Em aberto". Falta ${brl(Number(c.valor) - Number(c.pago_total))}.`); recarregar();
  };
  if (q('[data-quitar]')) q('[data-quitar]').onclick = async e => {
    const btn = e.currentTarget;
    const resto = ['comissao', 'designer'].includes(c.origem) ? 'A diferença vai para a próxima conta da pessoa.' : 'O que falta não será mais cobrado aqui.';
    if (!await confirmar(`Dar por quitada com ${brl(c.pago_total)}? Faltam ${brl(faltaCP(c))}. ${resto}`, 'Dar por quitada')) return;
    let r; try { r = await ocupado(btn, () => api('conta_pagar_baixar', { id: c.id, quitar: true })); } catch { return; }
    m.fechar(); toast(textoPagamentoCP(r.conta)); recarregar();
  };
  if (q('[data-desf]')) q('[data-desf]').onclick = async e => {
    if (!await confirmar('Desfazer todos os pagamentos? A conta volta para "a pagar" e as saídas do extrato ficam livres de novo.', 'Desfazer')) return;
    try { await ocupado(e.currentTarget, () => api('conta_pagar_baixar', { id: c.id, desfazer: true })); } catch { return; }
    m.fechar(); toast('Baixa desfeita.'); recarregar();
  };
}

/* ---------- Contas por e-mail (Parte 2, D200–D203) ----------
   O n8n lê às 7h (dias úteis) os e-mails com o marcador "Contas a pagar" da diretoria@; o banco decide cada boleto
   (conta nova ou boleto numa conta que já existe) e a conta fica "a confirmar" (fora dos totais) até alguém confirmar. */
async function lerEmailsContas(btn) {
  let r; try { r = await ocupado(btn, () => api('cp_email_ler')); } catch { return; }
  toast(r.recente ? (r.situacao === 'lendo' ? 'Já tem uma leitura dos e-mails em andamento. Espere a tarefa chegar.' : 'Os e-mails foram lidos há menos de 1 minuto.')
    : 'Lendo os e-mails de contas. Quando terminar, a tarefa chega para o João Carlos e as contas aparecem em "A confirmar".');
}
// janela de confirmação: leituraId = a leitura da tarefa ('' = todas as contas a confirmar)
async function confirmarContasEmail(leituraId) {
  if (!pode('edita_financeiro')) return toast('Só quem edita o financeiro confirma as contas.', true);
  let r; try { r = await api('cp_email', { leitura_id: leituraId || '' }); } catch { return; }
  if (!S.plano) { try { S.plano = await api('plano_contas'); } catch { return; } }
  const itens = r.itens || [], avisos = r.avisos || [];
  const listaConta = listaContasBusca('saida', false);
  const linhaItem = (it, i) => { const c = it.conta;
    return `<div class="cp-em" data-i="${i}" style="border-top:1px solid var(--linha);padding:10px 0">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <span><b>${esc(c.beneficiario)}</b> ${it.beneficiario_novo ? badge('Quem recebe novo', 'b-ambar') : ''}${it.resultado === 'existente' ? ' ' + badge('Conta que já existia', 'b-azul') : ''}
          <div class="small muted">${esc([c.descricao, it.remetente].filter(Boolean).join(' · '))}</div></span>
        <span class="dir"><b class="num">${brl(c.valor)}</b><div class="small muted">vence ${esc(data(c.vencimento))}</div></span></div>
      ${it.aviso ? `<div class="small alerta" style="margin:6px 0 0;padding:4px 8px">${esc(it.aviso)}</div>` : ''}
      ${c.conta_id ? `<div class="small muted" style="margin-top:4px">Conta do plano: ${esc(nomeConta(c.conta_id))}</div>`
        : `<div style="margin-top:6px">${campoContaBusca('cpem-conta-' + i, '', listaConta, 'Conta do plano (escolha para confirmar)')}</div>`}
      <div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap">
        ${linkBoleto(c) ? `<a class="btn link peq" href="${esc(linkBoleto(c))}" target="_blank" rel="noopener">Ver boleto</a>` : '<span class="small muted">arquivo ainda indo para o Drive</span>'}
        <button class="btn link peq" data-cpem-ok="${i}">Confirmar esta</button>
        <button class="btn link peq" data-cpem-nao="${i}">Não é real</button></div></div>`; };
  const m = abrirModal({ titulo: 'Contas que chegaram por e-mail', largo: true, corpo: `
    ${avisos.length ? `<div class="alerta small" style="margin:0 0 10px"><b>Avisos:</b><ul style="margin:4px 0 0;padding-left:18px">${avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>` : ''}
    ${itens.length ? `<p class="small muted" style="margin:0">Confira se cada conta é real. Confirmada, ela entra em "A pagar" e nos totais. "Não é real" cancela a conta nova
      ou tira o boleto da conta que já existia (ela volta como estava).</p>${itens.map(linhaItem).join('')}`
      : '<div class="vazio">Nada a confirmar.</div>'}`,
    rodape: `<button class="btn" data-v>Fechar</button>${itens.length ? '<button class="btn prim" data-todas>Confirmar todas</button>' : ''}` });
  const q = s => m.el.querySelector(s);
  itens.forEach((it, i) => { const inp = m.el.querySelector('#cpem-conta-' + i); if (inp) prepararContaBusca(inp, listaConta); });
  const contaDe = i => { const inp = m.el.querySelector('#cpem-conta-' + i); if (!inp) return ''; return valorContaBusca(inp); };
  const confirmarItens = async (idx, btn) => {
    const lista = [];
    for (const i of idx) { const c = itens[i].conta, conta = contaDe(i);
      if (conta === null) return toast('Escolha a conta do plano da lista (digite o número ou parte do nome).', true);
      if (!c.conta_id && !conta) { if (idx.length === 1) return toast('Escolha a conta do plano antes de confirmar.', true); continue; }
      lista.push({ id: c.id, conta_id: conta || null }); }
    if (!lista.length) return toast('Escolha a conta do plano das contas sem conta antes de confirmar.', true);
    let res; try { res = await ocupado(btn, () => api('cp_confirmar', { itens: lista })); } catch { return; }
    const sobra = idx.length - res.confirmadas;
    toast(`${res.confirmadas} conta(s) confirmada(s).${sobra > 0 ? ` ${sobra} ficou(aram) esperando a conta do plano.` : ''}`);
    m.fechar(); recarregar(); carregarTarefas(); if (sobra > 0) confirmarContasEmail(leituraId);
  };
  q('[data-v]').onclick = m.fechar;
  if (q('[data-todas]')) q('[data-todas]').onclick = e => confirmarItens(itens.map((_, i) => i), e.currentTarget);
  m.el.querySelectorAll('[data-cpem-ok]').forEach(b => b.onclick = () => confirmarItens([Number(b.dataset.cpemOk)], b));
  m.el.querySelectorAll('[data-cpem-nao]').forEach(b => b.onclick = async () => {
    const it = itens[Number(b.dataset.cpemNao)];
    const texto = it.resultado === 'existente'
      ? `Tirar este boleto da conta de ${it.conta.beneficiario}? A conta volta como estava antes do e-mail e o arquivo vai para a lixeira do Drive.`
      : `Cancelar a conta de ${it.conta.beneficiario} (${brl(it.conta.valor)})? Ela fica em "Canceladas" com o motivo "não é conta real".`;
    if (!await confirmar(texto, 'Não é real', true)) return;
    try { await ocupado(b, () => api('cp_nao_real', { id: it.conta.id })); } catch { return; }
    toast(it.resultado === 'existente' ? 'Boleto tirado; a conta voltou como estava.' : 'Conta cancelada.');
    m.fechar(); recarregar(); carregarTarefas(); confirmarContasEmail(leituraId);
  });
}

// lançar ou editar. A linha colada é lida no banco (valor, vencimento, já lançada, já paga no extrato).
async function modalContaPagar(c) {
  const novo = !c; c = c || {};
  let bens; try { bens = (await api('cp_beneficiarios')).beneficiarios; } catch { return; }
  if (!S.plano) { try { S.plano = await api('plano_contas'); } catch { return; } }
  const porNome = n => bens.find(b => b.nome.toLowerCase() === String(n || '').trim().toLowerCase());
  const listaConta = listaContasBusca('saida', false, c.conta_id);
  const m = abrirModal({ titulo: novo ? 'Nova conta a pagar' : 'Editar conta', largo: true, corpo: `
    <label class="campo" style="max-width:260px">Forma de pagamento<select id="cpf-forma">${Object.entries(FORMAS_CP).map(([k, n]) => `<option value="${k}" ${k === (c.forma || 'boleto') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <label class="campo hidden" id="cpf-pix-c">Chave Pix<input type="text" id="cpf-pix" maxlength="120" autocomplete="off" value="${esc(c.chave_pix || '')}" placeholder="CPF/CNPJ, e-mail, telefone ou chave aleatória"></label>
    <div id="cpf-linha-c">
      <label class="campo">Linha digitável ou código de barras
        <input type="text" id="cpf-linha" inputmode="numeric" autocomplete="off" placeholder="${c.linha_digitavel ? 'Deixe em branco para manter o boleto atual' : 'Cole aqui os números do boleto'}"></label>
      <div id="cpf-info" class="small" style="margin:-4px 0 10px"></div>
    </div>
    <label class="campo">Arquivo (boleto, nota ou contrato)<input type="file" id="cpf-arq" accept="${TIPOS_ARQ_CP}"></label>
    <label class="campo" style="max-width:300px">Senha do PDF<input type="text" id="cpf-senha" maxlength="60" autocomplete="off" placeholder="${c.tem_senha ? 'Guardada: em branco mantém a atual' : 'Se o PDF do boleto tiver senha'}"></label>
    ${c.tem_senha ? '<label class="check" style="margin:-4px 0 8px"><input type="checkbox" id="cpf-senha-tirar"> Tirar a senha desta conta</label>' : ''}
    <div id="cpf-arq-info" class="small muted" style="margin:-4px 0 10px">${c.arquivo_drive_id ? `Já tem: ${esc(c.arquivo_nome || 'arquivo no Drive')}. Escolha outro só para trocar.` : 'Opcional. PDF ou imagem, até 25 MB. No PDF do boleto, o sistema procura a linha digitável sozinho.'}</div>
    <label class="campo">Quem recebe *<input type="text" id="cpf-ben" list="cpf-bens" maxlength="120" autocomplete="off" value="${esc(c.beneficiario || '')}" placeholder="Ex.: Contador, Enel, Itaú consórcio">
      <datalist id="cpf-bens">${bens.map(b => `<option value="${esc(b.nome)}"></option>`).join('')}</datalist></label>
    <div id="cpf-ben-info" class="small muted" style="margin:-4px 0 8px"></div>
    <label class="campo" style="max-width:260px" id="cpf-doc-c">CPF/CNPJ de quem recebe<input type="text" id="cpf-doc" maxlength="18" autocomplete="off" value="${esc(c.documento ? fmtDoc(c.documento) : '')}" placeholder="Para a baixa automática do Pix"></label>
    <div class="linha-form">
      <label class="campo" style="max-width:180px">Valor (R$) *<input type="number" step="0.01" min="0.01" id="cpf-valor" value="${esc(c.valor ?? '')}"></label>
      <label class="campo" style="max-width:200px">Vencimento *<input type="date" id="cpf-venc" value="${esc(c.vencimento || '')}"></label>
    </div>
    <label class="check" style="margin:-2px 0 10px"><input type="checkbox" id="cpf-prev" ${c.situacao === 'prevista' ? 'checked' : ''}> Valor ainda não confirmado (previsão)</label>
    <div class="linha-form">
      ${campoContaBusca('cpf-conta', c.conta_id, listaConta)}
      <label class="campo">Centro de custo<select id="cpf-centro">${optsCentros(c.centro_id, 'O da conta')}</select></label>
    </div>
    <label class="campo">Descrição<input type="text" id="cpf-desc" maxlength="200" value="${esc(c.descricao || '')}" placeholder="Opcional (ex.: luz de novembro)"></label>
    <div class="linha-form" style="align-items:flex-end;flex-wrap:wrap">
      <label class="campo" style="max-width:240px">Repetição<select id="cpf-rep">
        <option value="nao">Não repete</option>
        <option value="mensal" ${c.recorrente && !c.parcelas ? 'selected' : ''}>Todo mês, sem fim</option>
        <option value="parcelado" ${c.parcelas ? 'selected' : ''}>Parcelado</option></select></label>
      <label class="campo cpf-parc" style="max-width:110px">Parcela<input type="number" min="1" max="360" step="1" id="cpf-parc" value="${esc(c.parcela ?? '1')}"></label>
      <label class="campo cpf-parc" style="max-width:110px">de<input type="number" min="2" max="360" step="1" id="cpf-parcs" value="${esc(c.parcelas ?? '')}"></label>
    </div>
    <p class="small muted" id="cpf-rep-info" style="margin:-4px 0 10px"></p>
    ${blocoExp('cpf-mais', 'Observação e competência', `<label class="campo">Observação<input type="text" id="cpf-obs" maxlength="500" value="${esc(c.observacao || '')}"></label>
      <label class="campo" style="max-width:220px">Competência (mês do DRE)<input type="month" id="cpf-comp" value="${esc((c.competencia || '').slice(0, 7))}"></label>
      <p class="small muted" style="margin:-4px 0 0">Em branco, a conta entra no DRE no mês do vencimento. Use quando a conta é de outro mês (ex.: aluguel de novembro pago em dezembro).</p>`, !!(c.observacao || c.competencia), 'leve')}`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  const q = s => m.el.querySelector(s);
  q('[data-v]').onclick = m.fechar;
  const prev = q('#cpf-prev'), linha = q('#cpf-linha'), info = q('#cpf-info'), ben = q('#cpf-ben'), benInfo = q('#cpf-ben-info');
  const conta = q('#cpf-conta'), centro = q('#cpf-centro'), valor = q('#cpf-valor'), venc = q('#cpf-venc');
  const forma = q('#cpf-forma'), doc = q('#cpf-doc');
  prepararContaBusca(conta, listaConta);
  let lido = null;
  // boleto com valor confirmado: linha digitável; Pix: chave
  const ajustarForma = () => {
    q('#cpf-linha-c').classList.toggle('hidden', forma.value !== 'boleto' || prev.checked);
    q('#cpf-pix-c').classList.toggle('hidden', forma.value !== 'pix');
  };
  prev.onchange = ajustarForma; forma.onchange = ajustarForma; ajustarForma();
  const rep = q('#cpf-rep'), repInfo = q('#cpf-rep-info');
  const ajustarRep = () => {
    m.el.querySelectorAll('.cpf-parc').forEach(x => x.classList.toggle('hidden', rep.value !== 'parcelado'));
    const pa = Number(q('#cpf-parc').value), pt = Number(q('#cpf-parcs').value);
    repInfo.textContent = rep.value === 'mensal' ? 'Ao pagar, já nasce a conta do mês seguinte (prevista, para confirmar o valor).'
      : rep.value !== 'parcelado' ? ''
      : pt >= 2 && pa >= 1 && pa <= pt ? (pa === pt ? 'É a última parcela: depois dela não nasce mais nenhuma.' : `Ao pagar, nasce a parcela ${pa + 1} de ${pt} no mês seguinte, até a ${pt} de ${pt}.`)
      : 'Informe a parcela atual e o total (ex.: 3 de 10).';
  };
  rep.onchange = ajustarRep; q('#cpf-parc').oninput = ajustarRep; q('#cpf-parcs').oninput = ajustarRep; ajustarRep();
  const aoBen = () => {
    const b = porNome(ben.value);
    doc.readOnly = !!(b && b.documento);
    if (b && b.documento) doc.value = fmtDoc(b.documento); else if (b) doc.value = '';
    if (!b) { benInfo.textContent = ben.value.trim() ? 'Novo: será cadastrado ao salvar.' : ''; return; }
    if (b.conta_id && !conta.value) { const x = listaConta.find(y => y.id === Number(b.conta_id)); if (x) conta.value = x.rot; }
    if (b.centro_id && !centro.value) centro.value = b.centro_id;
    const pix = q('#cpf-pix'); if (b.chave_pix && !pix.value.trim()) pix.value = b.chave_pix;
    benInfo.textContent = Number(b.previstas) ? `Tem ${b.previstas} conta(s) prevista(s): a conta com valor confirmado entra no lugar da prevista mais perto do vencimento.` : '';
  };
  if (c.beneficiario) aoBen();
  ben.oninput = aoBen; ben.onchange = aoBen;
  let t;
  linha.oninput = () => {
    clearTimeout(t); lido = null;
    const d = soDigitos(linha.value);
    if (!d) { info.innerHTML = ''; return; }
    if (![44, 47, 48].includes(d.length)) { info.innerHTML = `<span class="muted">${d.length} números (o boleto tem 47 ou 48).</span>`; return; }
    t = setTimeout(async () => {
      let r; try { r = await api('conta_pagar_ler', { linha: d, id: c.id || '' }, true, true); }
      catch (e) { info.innerHTML = `<span style="color:var(--vermelho)">${esc(e.message)}</span>`; return; }
      lido = r;
      if (r.valor) valor.value = Number(r.valor).toFixed(2);
      if (r.vencimento) venc.value = r.vencimento;
      if (r.beneficiario_sugerido && !ben.value.trim()) { ben.value = r.beneficiario_sugerido.nome; aoBen(); }
      const avisos = [`<span style="color:var(--verde)">Linha conferida.</span> ${r.tipo === 'arrecadacao' ? 'Conta de consumo/imposto' : 'Boleto bancário'}${r.valor ? ' · ' + brl(r.valor) : ''}${r.vencimento ? ' · vence ' + data(r.vencimento) : ' · confira o vencimento no boleto'}`];
      if (r.ja_lancada) avisos.push(`<span style="color:var(--vermelho)">Este boleto já foi lançado: ${esc(r.ja_lancada.beneficiario)}, vence ${data(r.ja_lancada.vencimento)}.</span>`);
      if (r.pago_no_extrato) avisos.push(`<b>Já aparece pago no extrato em ${data(r.pago_no_extrato.data)} (${brl(r.pago_no_extrato.valor)}):</b> ao salvar, a conta fica como paga.`);
      info.innerHTML = avisos.join('<br>');
    }, 300);
  };
  const arq = q('#cpf-arq'), arqInfo = q('#cpf-arq-info'), senhaInp = q('#cpf-senha');
  let senhaGuardada = null;  // a da conta (só é buscada se o PDF pedir)
  const senhaParaLer = async () => senhaInp.value.trim() || (senhaGuardada ??= await senhaDaConta(c));
  const lerArquivo = async () => {
    const f = arq.files[0]; if (!f) return;
    if (f.size > 25 * 1024 * 1024) { arq.value = ''; return toast('Arquivo muito grande (máximo 25 MB).', true); }
    arqInfo.textContent = 'O arquivo sobe para o Drive ao salvar.';
    if (forma.value !== 'boleto' || prev.checked || soDigitos(linha.value)) return;
    const lido = await lerPdfBoleto(f, await senhaParaLer());
    if (!lido.linha) {
      arqInfo.textContent = lido.protegido ? 'O PDF tem senha: escreva a senha no campo "Senha do PDF" e o sistema lê a linha digitável. O arquivo sobe ao salvar.'
        : 'O arquivo sobe para o Drive ao salvar. Não achei a linha digitável no PDF: cole-a acima.';
      return;
    }
    linha.value = fmtLinha(lido.linha); linha.oninput();
    arqInfo.textContent = 'Linha digitável lida do PDF: confira com o boleto. O arquivo sobe para o Drive ao salvar.';
  };
  arq.onchange = lerArquivo;
  senhaInp.onchange = () => { if (arq.files[0] && !soDigitos(linha.value)) lerArquivo(); };
  q('[data-s]').onclick = async e => {
    const b = porNome(ben.value), contaId = valorContaBusca(conta), boleto = forma.value === 'boleto';
    if (contaId === null) return toast('Escolha uma conta do plano da lista (digite o número ou parte do nome).', true);
    const d = { id: c.id || '', forma: forma.value, chave_pix: forma.value === 'pix' ? q('#cpf-pix').value.trim() : '',
                prevista: prev.checked, linha: prev.checked || !boleto ? '' : soDigitos(linha.value),
                beneficiario_id: b ? b.id : '', beneficiario_nome: b ? '' : ben.value.trim(), documento: doc.readOnly ? '' : soDoc(doc.value),
                valor: valor.value, vencimento: venc.value, conta_id: contaId, centro_id: centro.value,
                descricao: q('#cpf-desc').value.trim(), observacao: q('#cpf-obs').value.trim(), competencia: q('#cpf-comp').value || '', recorrente: q('#cpf-rep').value !== 'nao',
                parcela: q('#cpf-rep').value === 'parcelado' ? q('#cpf-parc').value : '', parcelas: q('#cpf-rep').value === 'parcelado' ? q('#cpf-parcs').value : '' };
    // senha do PDF (D199): só vai quando foi escrita ou tirada; em branco mantém a da conta
    if (senhaInp.value.trim()) d.senha = senhaInp.value.trim();
    else if (q('#cpf-senha-tirar') && q('#cpf-senha-tirar').checked) d.senha = '';
    if (q('#cpf-rep').value === 'parcelado') {
      const pa = Number(d.parcela), pt = Number(d.parcelas);
      if (!(pt >= 2 && pt <= 360 && pa >= 1 && pa <= pt)) return toast('Informe a parcela atual e o total (ex.: parcela 3 de 10).', true);
    }
    if (!b && !d.beneficiario_nome) return toast('Informe quem recebe.', true);
    if (boleto && !prev.checked && !d.linha && !c.linha_digitavel && !await confirmar('Boleto sem a linha digitável: o sistema não dá a baixa sozinho pelo extrato. Salvar assim mesmo?', 'Salvar sem linha')) return;
    if (!(Number(d.valor) > 0) && !(lido && lido.valor)) return toast('Informe o valor.', true);
    if (!d.vencimento) return toast('Informe o vencimento.', true);
    const btn = e.currentTarget;
    // o banco recusa conta parecida com outra (CONTA_PARECIDA) e devolve a lista; a pessoa escolhe e salva de novo
    const salvar = async (extra = {}) => {
      try { return await ocupado(btn, () => api('conta_pagar_salvar', { ...d, ...extra }, true)); }
      catch (err) {
        if (err.codigo === 'CONTA_PARECIDA') {
          let lista = []; try { lista = JSON.parse(err.message); } catch { /* lista vazia */ }
          const escolha = await escolherContaParecida(lista);
          return escolha ? salvar(escolha) : null;
        }
        toast(err.message === 'Failed to fetch' ? 'Sem conexão com o servidor.' : err.message, true);
        return null;
      }
    };
    const r = await salvar(); if (!r) return;
    const f = arq.files[0];
    if (f) {
      try { await ocupado(btn, () => enviarArquivoCP(r.conta.id, f)); }
      catch (err) { m.fechar(); toast(`Conta salva, mas o arquivo não subiu (${err.message === 'Failed to fetch' ? 'sem conexão' : err.message}). Anexe pelo detalhe da conta, em "Anexar boleto".`, true); recarregar(); return; }
    }
    m.fechar();
    toast(r.conta.situacao === 'paga' ? 'Salva. O pagamento já estava no extrato: a conta ficou como paga.'
      : r.substituiu ? 'Salva. A conta antiga foi cancelada (boleto emitido de novo).'
      : r.uniu_prevista ? 'Salva no lugar da conta prevista deste beneficiário.' : 'Conta salva.');
    recarregar();
  };
}

// "Parece repetida": mostra as contas parecidas e devolve { substitui_id }, { confirma_parecida } ou null (voltar)
function escolherContaParecida(lista) {
  return new Promise(res => {
    const linhas = lista.map(c => {
      const aberta = ['prevista', 'a_conferir', 'a_pagar'].includes(c.situacao);
      return `<div style="border:1px solid var(--linha);border-radius:var(--raio);padding:10px 12px;margin-bottom:8px">
        <b>${esc(c.beneficiario)}</b> · <b class="num">${brl(c.valor)}</b> · vence ${esc(data(c.vencimento))} ${badge(...SITUACAO_CP[c.situacao])}
        <div class="small muted">${esc([c.descricao, c.situacao === 'paga' ? 'paga em ' + data(c.pago_em) : '', 'lançada ' + dataHora(c.criado_em) + (c.criado_por ? ' por ' + c.criado_por : '')].filter(Boolean).join(' · '))}</div>
        ${aberta ? `<button class="btn peq" style="margin-top:8px" data-sub="${esc(c.id)}">É um boleto novo desta conta (cancelar esta)</button>` : ''}</div>`; }).join('');
    const m = abrirModal({ titulo: 'Parece uma conta repetida', largo: true, corpo: `
      <p style="margin:0 0 10px">Já existe ${lista.length > 1 ? 'conta parecida' : 'uma conta parecida'} (mesmo beneficiário ou nome parecido, valor e vencimento próximos):</p>
      ${linhas}
      <p class="small muted" style="margin:6px 0 0">"Boleto novo" cancela a conta antiga com o motivo "boleto emitido de novo" e a nova fica no lugar dela (inclusive na repetição mensal).</p>`,
      rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-dif>São contas diferentes: salvar</button>` });
    let feito = false;
    const fim = v => { if (feito) return; feito = true; m.fechar(); res(v); };
    m.el.querySelector('[data-v]').onclick = () => fim(null);
    m.el.querySelector('.fechar').addEventListener('click', () => fim(null));
    m.el.querySelector('[data-dif]').onclick = () => fim({ confirma_parecida: true });
    m.el.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => fim({ substitui_id: b.dataset.sub }));
  });
}

// pagamentos de uma conta: uma ou várias saídas do extrato e/ou "pago fora do Inter" (D299–D303).
// A soma que não chega ao valor deixa a conta em aberto com o que falta, a não ser que a pessoa dê por quitada.
async function modalBaixarContaPagar(c) {
  if (!c) return;
  const falta = faltaCP(c), cent = v => Math.round(Number(v || 0) * 100);
  const m = abrirModal({ titulo: 'Marcar pagamento · ' + c.beneficiario, largo: true, corpo: `
    <p class="small" style="margin:0 0 10px">${Number(c.pago_total) ? `Pago ${brl(c.pago_total)} de ${brl(c.valor)} · falta <b>${brl(falta)}</b>` : brl(c.valor)} · vence ${data(c.vencimento)}.
      Se a conta foi paga aos poucos, marque todas as saídas dela.</p>
    <label class="campo">Saídas do extrato do Inter<input type="search" id="cpb-busca" placeholder="Buscar pelo nome (sem busca: mesma pessoa ou valor parecido)"></label>
    <div id="cpb-lista" class="small muted">Procurando no extrato…</div>
    <label class="check" style="margin-top:10px"><input type="checkbox" id="cpb-fora"> Pagamento fora do extrato do Inter (outro banco, dinheiro)</label>
    <div class="linha-form hidden" id="cpb-fora-c">
      <label class="campo" style="max-width:200px">Pago em *<input type="date" id="cpb-data" value="${esc(hoje())}" max="${esc(hoje())}"></label>
      <label class="campo" style="max-width:180px">Valor pago (R$) *<input type="number" step="0.01" min="0.01" id="cpb-valor"></label>
    </div>
    <p id="cpb-soma" style="margin:12px 0 0"></p>
    ${c.origem === 'adiantamento' ? '' : `<label class="check hidden" id="cpb-quitar-c" style="white-space:normal"><input type="checkbox" id="cpb-quitar"> Dar por quitada com esse valor (não vou pagar o que falta)</label>`}`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Confirmar</button>` });
  const q = s => m.el.querySelector(s);
  q('[data-v]').onclick = m.fechar;
  const lista = q('#cpb-lista'), marcadas = new Map();
  const somaMarcadas = () => [...marcadas.values()].reduce((s, x) => s + cent(x.valor), 0);
  const soma = () => somaMarcadas() + (q('#cpb-fora').checked ? cent(q('#cpb-valor').value) : 0);
  const atualizar = () => {
    q('#cpb-fora-c').classList.toggle('hidden', !q('#cpb-fora').checked);
    const s = soma(), resta = cent(falta) - s;
    q('#cpb-soma').innerHTML = !s ? '' : `Marcado: <b class="num">${brl(s / 100)}</b> · ${resta > 0 ? `ainda falta <b class="num">${brl(resta / 100)}</b>` : resta < 0 ? `<b class="num">${brl(-resta / 100)}</b> a mais que o valor da conta` : '<b>fecha a conta</b>'}`;
    const qc = q('#cpb-quitar-c'); if (qc) { const mostra = s > 0 && resta > 0; qc.classList.toggle('hidden', !mostra); if (!mostra) q('#cpb-quitar').checked = false; }
  };
  const carregar = async busca => {
    let r; try { r = await api('conta_pagar_saidas', { id: c.id, busca }, true, true); } catch (e) { lista.textContent = e.message; return; }
    const saidas = [...marcadas.values(), ...r.saidas.filter(s => !marcadas.has(s.id))];   // a já marcada continua na lista ao buscar outra
    lista.innerHTML = saidas.length ? saidas.map(s => `<label class="check" style="display:flex;white-space:normal;margin:4px 0">
        <input type="checkbox" data-saida="${esc(s.id)}" ${marcadas.has(s.id) ? 'checked' : ''}> ${esc(data(s.data))} · ${esc(s.descricao || s.tipo || '')} · <b class="num">${brl(s.valor)}</b></label>`).join('')
      : `<span class="muted">${busca ? 'Nada com esse nome perto do vencimento.' : 'Nenhuma saída para esta pessoa nem com valor parecido. Busque pelo nome.'}</span>`;
    lista.querySelectorAll('[data-saida]').forEach(x => x.onchange = () => {
      if (x.checked) marcadas.set(x.dataset.saida, saidas.find(s => s.id === x.dataset.saida)); else marcadas.delete(x.dataset.saida);
      atualizar();
    });
  };
  let t; q('#cpb-busca').oninput = e => { clearTimeout(t); t = setTimeout(() => carregar(e.target.value.trim()), 400); };
  q('#cpb-fora').onchange = () => {
    if (q('#cpb-fora').checked && !q('#cpb-valor').value) { const r = cent(falta) - somaMarcadas(); if (r > 0) q('#cpb-valor').value = (r / 100).toFixed(2); }
    atualizar();
  };
  q('#cpb-valor').oninput = atualizar;
  carregar('');
  q('[data-s]').onclick = async e => {
    const btn = e.currentTarget, fora = q('#cpb-fora').checked, s = soma();
    if (!marcadas.size && !fora) return toast('Marque as saídas do extrato ou "Pagamento fora do extrato".', true);
    if (fora && !q('#cpb-data').value) return toast('Informe a data do pagamento.', true);
    if (fora && !(Number(q('#cpb-valor').value) > 0)) return toast('Informe o valor pago.', true);
    const d = { id: c.id, movimento_ids: [...marcadas.keys()], quitar: !!(q('#cpb-quitar') || {}).checked };
    if (fora) { d.pago_em = q('#cpb-data').value; d.valor_pago = q('#cpb-valor').value; }
    if (s > cent(falta)) {
      if (!await confirmar(`Os pagamentos passam ${brl((s - cent(falta)) / 100)} do valor da conta. Pode ser juros ou multa. Confirmar mesmo assim?`, 'Confirmar')) return;
      d.confirma_maior = true;
    }
    let r; try { r = await ocupado(btn, () => api('conta_pagar_baixar', d)); } catch { return; }
    m.fechar(); toast(textoPagamentoCP(r.conta)); recarregar();
  };
}
const faltaCP = c => Number(c.falta ?? c.valor);
function textoPagamentoCP(c) {
  if (c.situacao !== 'paga') return `Pagamento registrado. Ainda falta ${brl(faltaCP(c))}.`;
  if (c.parcelas) return c.parcela < c.parcelas ? `Parcela ${c.parcela}/${c.parcelas} paga. A ${c.parcela + 1}/${c.parcelas} já está no mês seguinte.` : 'Última parcela paga.';
  return c.recorrente ? 'Conta paga. A do mês seguinte já está prevista.' : 'Conta paga.';
}

function modalCancelarContaPagar(c) {
  const m = abrirModal({ titulo: 'Cancelar conta · ' + c.beneficiario, corpo: `
    <p class="small" style="margin:0 0 10px">${brl(c.valor)} · vence ${data(c.vencimento)}. A conta não é apagada: fica em "Canceladas" com o motivo.</p>
    <label class="campo">Motivo *<input type="text" id="cpc-mot" maxlength="300" placeholder="Ex.: boleto duplicado, conta renegociada"></label>
    ${c.recorrente ? '<label class="check" style="white-space:normal"><input type="checkbox" id="cpc-parar"> Parar de repetir (não criar a do mês seguinte)</label>' : ''}`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn perigo" data-s>Cancelar conta</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async e => {
    const motivo = $('#cpc-mot', m.el).value.trim(), parar = !!($('#cpc-parar', m.el) || {}).checked;
    if (!motivo) return toast('Escreva o motivo.', true);
    try { await ocupado(e.currentTarget, () => api('conta_pagar_cancelar', { id: c.id, motivo, parar })); } catch { return; }
    m.fechar(); toast(c.recorrente && !parar ? 'Conta cancelada. A do mês seguinte ficou prevista.' : 'Conta cancelada.'); recarregar();
  };
}

// quem recebe: nome, chave Pix (para pagar), CPF/CNPJ (para a baixa automática pelo extrato) e conta sugerida
async function modalBeneficiarioCP(id) {
  let bens; try { bens = (await api('cp_beneficiarios')).beneficiarios; } catch { return; }
  const b = bens.find(x => x.id === id); if (!b) return toast('Beneficiário não encontrado.', true);
  const m = abrirModal({ titulo: 'Quem recebe', corpo: `
    <label class="campo">Nome *<input type="text" id="cpe-nome" maxlength="120" value="${esc(b.nome)}"></label>
    <label class="campo">Chave Pix<input type="text" id="cpe-pix" maxlength="120" autocomplete="off" value="${esc(b.chave_pix || '')}" placeholder="CPF/CNPJ, e-mail, telefone ou chave aleatória"></label>
    <label class="campo">CPF/CNPJ<input type="text" id="cpe-doc" maxlength="18" value="${esc(b.documento ? fmtDoc(b.documento) : '')}"></label>
    <p class="small muted" style="margin:-4px 0 10px">O CPF/CNPJ é o que o sistema usa para reconhecer o pagamento no extrato do Inter e dar a baixa sozinho. Se a chave Pix for um CPF/CNPJ, ele é preenchido sozinho.</p>
    ${campoContaBusca('cpe-conta', b.conta_id, listaContasBusca('saida', false, b.conta_id), 'Conta do plano (sugerida ao lançar)')}
    <label class="campo">Centro de custo<select id="cpe-centro">${optsCentros(b.centro_id, 'O da conta')}</select></label>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  prepararContaBusca($('#cpe-conta', m.el), listaContasBusca('saida', false, b.conta_id));
  m.el.querySelector('[data-s]').onclick = async e => {
    const contaId = valorContaBusca($('#cpe-conta', m.el));
    if (contaId === null) return toast('Escolha uma conta do plano da lista (digite o número ou parte do nome).', true);
    const d = { id, nome: $('#cpe-nome', m.el).value.trim(), chave_pix: $('#cpe-pix', m.el).value.trim(), documento: $('#cpe-doc', m.el).value,
                conta_id: contaId, centro_id: $('#cpe-centro', m.el).value };
    if (!d.nome) return toast('Informe o nome.', true);
    try { await ocupado(e.currentTarget, () => api('cp_beneficiario_salvar', d)); } catch { return; }
    m.fechar(); toast('Salvo.'); recarregar();
  };
}

/* ---------- SALÁRIO DOS USUÁRIOS (Parte 1E, 03/12, D195–D197) ----------
   Bloco "Salário" que fica no cadastro do usuário (js/08-cadastros.js). A ficha (salário, dia, adiantamento fixo, chave Pix) e os
   lançamentos do mês (adiantamento e desconto) são gravados no banco; a conta do mês e o líquido são calculados lá (fn_sal_*).
   Quem edita o financeiro (Diretor, Financeiro, Administrador). */
const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMesSal = d => { const [a, m] = String(d || '').slice(0, 7).split('-'); return `${NOMES_MES[Number(m) - 1] || '?'} de ${a}`; };
const mesAbertoSal = m => ['prevista', 'a_conferir', 'a_pagar'].includes(m.situacao);

// carrega e desenha o bloco dentro de `box`
async function blocoSalario(box, usuarioId) {
  box.innerHTML = '<p class="small muted" style="margin:0">Carregando…</p>';
  let r; try { r = await api('salario_ver', { usuario_id: usuarioId }, true); }
  catch (e) { box.innerHTML = `<p class="small" style="margin:0;color:var(--vermelho)">${esc(e.message === 'Failed to fetch' ? 'Sem conexão com o servidor.' : e.message)}</p>`; return; }
  desenharSalario(box, r);
}

function desenharSalario(box, r) {
  const f = r.ficha || {};
  const meses = (r.meses || []).map(m => {
    const aberto = mesAbertoSal(m);
    const lancs = (m.lancamentos || []).map(l => `<div class="small" style="display:flex;justify-content:space-between;gap:8px;margin:3px 0">
        <span>${l.tipo === 'adiantamento' ? 'Adiantamento' : 'Desconto'}${l.fixo ? ' fixo' : ''}${l.data_saida ? ' · sai ' + esc(data(l.data_saida)) : ''}${l.descricao ? ' · ' + esc(l.descricao) : ''}${l.conta_situacao === 'paga' ? ' · paga' : ''}</span>
        <span style="white-space:nowrap"><b class="num">− ${brl(l.valor)}</b>
          ${aberto && l.conta_situacao !== 'paga' ? `<button class="btn link peq" data-sal-canc="${esc(l.id)}">Cancelar</button>` : ''}</span></div>`).join('');
    return `<div style="border:1px solid var(--linha);border-radius:var(--raio);padding:10px 12px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <span><b>${esc(nomeMesSal(m.competencia))}</b> ${badge(...SITUACAO_CP[m.situacao] || [m.situacao, 'b-cinza'])}</span>
        <b class="num">${brl(m.situacao === 'paga' ? (m.valor_pago ?? m.valor) : m.valor)}</b></div>
      <div class="small muted">${m.situacao === 'paga' ? 'Pago em ' + esc(data(m.pago_em)) : 'Vence ' + esc(data(m.vencimento))} · salário ${brl(m.bruto)}</div>
      ${lancs}</div>`; }).join('');
  const algumAberto = (r.meses || []).some(mesAbertoSal);
  box.innerHTML = `
    <p class="small muted" style="margin:0 0 10px">${f.salario ? 'A conta do salário nasce todo mês, no dia combinado (fim de semana ou feriado: no dia útil anterior), com o valor líquido.'
      : 'Sem salário cadastrado: nenhuma conta de salário nasce. Preencha para começar.'} Mudar o salário vale a partir da próxima conta ainda não paga.</p>
    <div class="linha-form" style="flex-wrap:wrap">
      <label class="campo" style="max-width:170px">Salário combinado (R$)<input type="number" step="0.01" min="0.01" data-sal="salario" value="${esc(f.salario ?? '')}"></label>
      <label class="campo" style="max-width:130px">Dia do pagamento<input type="number" min="1" max="31" step="1" data-sal="dia" value="${esc(f.dia ?? '')}"></label>
      <label class="campo" style="max-width:190px">Adiantamento fixo (R$)<input type="number" step="0.01" min="0" data-sal="adiant_valor" value="${esc(f.adiant_valor ?? '')}" placeholder="Opcional"></label>
      <label class="campo" style="max-width:130px">Dia dele<input type="number" min="1" max="31" step="1" data-sal="adiant_dia" value="${esc(f.adiant_dia ?? '')}" placeholder="Opcional"></label></div>
    <div class="linha-form" style="flex-wrap:wrap">
      <label class="campo" style="min-width:220px">Chave Pix<input type="text" maxlength="120" autocomplete="off" data-sal="chave_pix" value="${esc(r.chave_pix || '')}" placeholder="CPF/CNPJ, e-mail, telefone ou chave aleatória"></label>
      <label class="campo" style="max-width:190px">CPF/CNPJ<input type="text" maxlength="18" autocomplete="off" data-sal="documento" value="${esc(r.documento ? fmtDoc(r.documento) : '')}"></label></div>
    <label class="check" style="margin:0 0 10px"><input type="checkbox" data-sal="ativo" ${r.ficha && f.ativo === false ? '' : 'checked'}> Recebe salário pelo sistema</label>
    <p style="margin:0 0 14px"><button class="btn prim" type="button" data-sal-salvar>Salvar salário</button></p>
    ${meses ? `<p style="margin:0 0 6px"><b>Meses</b></p>${meses}` : ''}
    ${algumAberto ? `<p style="margin:6px 0 0"><button class="btn" type="button" data-sal-lanc="adiantamento">Lançar adiantamento</button>
      <button class="btn" type="button" data-sal-lanc="desconto">Lançar desconto</button></p>` : ''}`;
  const q = s => box.querySelector(s);
  q('[data-sal-salvar]').onclick = async e => {
    const d = { usuario_id: r.usuario_id, ativo: q('[data-sal="ativo"]').checked };
    box.querySelectorAll('input[data-sal]:not([type="checkbox"])').forEach(i => { d[i.dataset.sal] = i.value.trim(); });
    if (!(Number(d.salario) > 0)) return toast('Informe o salário.', true);
    if (!(Number(d.dia) >= 1 && Number(d.dia) <= 31)) return toast('Informe o dia do pagamento (de 1 a 31).', true);
    let nr; try { nr = await ocupado(e.currentTarget, () => api('salario_salvar', d)); } catch { return; }
    toast('Salário salvo.'); desenharSalario(box, nr);
  };
  box.querySelectorAll('[data-sal-lanc]').forEach(b => b.onclick = () => modalLancarSalario(r, b.dataset.salLanc, box));
  box.querySelectorAll('[data-sal-canc]').forEach(b => b.onclick = async () => {
    if (!await confirmar('Cancelar este lançamento? O valor volta para o salário do mês.', 'Cancelar lançamento', true)) return;
    let nr; try { nr = await ocupado(b, () => api('salario_lanc_cancelar', { id: b.dataset.salCanc })); } catch { return; }
    toast('Lançamento cancelado.'); desenharSalario(box, nr);
  });
}

// adiantamento (conta própria, no dia em que o dinheiro sai) ou desconto (só abate do salário do mês)
function modalLancarSalario(r, tipo, box) {
  const abertos = (r.meses || []).filter(mesAbertoSal), adi = tipo === 'adiantamento';
  const m = abrirModal({ titulo: `${adi ? 'Adiantamento' : 'Desconto'} · ${r.nome}`, corpo: `
    <label class="campo">Mês do salário<select id="sl-mes">${abertos.map(x => `<option value="${esc(x.competencia)}">${esc(nomeMesSal(x.competencia))} · líquido hoje ${brl(x.valor)}</option>`).join('')}</select></label>
    <div class="linha-form" style="flex-wrap:wrap">
      <label class="campo" style="max-width:180px">Valor (R$) *<input type="number" step="0.01" min="0.01" id="sl-valor"></label>
      ${adi ? `<label class="campo" style="max-width:200px">Dia em que sai *<input type="date" id="sl-data" value="${esc(hoje())}"></label>` : ''}</div>
    <label class="campo">${adi ? 'Observação' : 'Motivo *'}<input type="text" id="sl-desc" maxlength="150" placeholder="${adi ? 'Opcional' : 'Ex.: falta do dia 12'}"></label>
    <p class="small muted" style="margin:0">${adi ? 'Vira uma conta a pagar própria (Pix, para a chave do salário) e já é descontada do salário do mês. Se cancelar, o valor volta.'
      : 'Só abate do salário do mês: não vira outra conta a pagar.'}</p>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Lançar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async e => {
    const d = { usuario_id: r.usuario_id, tipo, competencia: $('#sl-mes', m.el).value, valor: $('#sl-valor', m.el).value,
                descricao: $('#sl-desc', m.el).value.trim(), data_saida: adi ? $('#sl-data', m.el).value : '' };
    if (!(Number(d.valor) > 0)) return toast('Informe o valor.', true);
    if (adi && !d.data_saida) return toast('Informe o dia em que o adiantamento sai.', true);
    if (!adi && d.descricao.length < 3) return toast('Escreva o motivo do desconto.', true);
    let nr; try { nr = await ocupado(e.currentTarget, () => api('salario_lancar', d)); } catch { return; }
    m.fechar(); toast(adi ? 'Adiantamento lançado.' : 'Desconto lançado.'); desenharSalario(box, nr);
  };
}
