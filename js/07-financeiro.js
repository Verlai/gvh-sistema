/* ---------- CONTAS A RECEBER ---------- */
rota('financeiro', async (filtroInicial, el) => {
  if (!pode('ve_financeiro')) throw new Error('Seu perfil não acessa o financeiro.');
  definirTopoEm(el, 'Contas a receber', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  const f = S.cache.filtroFin || (S.cache.filtroFin = { filtro: 'abertos', busca: '', de: '', ate: '' });
  if (filtroInicial && !vistaDoEl(el).filtroAplicado) { f.filtro = filtroInicial; vistaDoEl(el).filtroAplicado = true; }
  const abas = [['hoje','Vencem hoje'],['atrasados','Atrasadas'],['abertos','Em aberto'],['pagos','Pagas'],['todos','Todas']];
  const edita = pode('edita_financeiro');
  const [r, conf] = await Promise.all([api('listar_recebimentos', { ...f, limite: limLista('receber') }),
    edita ? api('listar_conciliacao', { filtro: 'pendentes', limite: 50 }) : null]);
  const rs = r.resumo;
  el.innerHTML = `
    ${conf && conf.recebimentos.length ? blocoAConferir(conf) : ''}
    <div class="grade g4">
      <div class="cartao-num"><span class="n num">${brl(rs.vence_hoje)}</span><span class="muted small">Vence hoje</span></div>
      <div class="cartao-num ${Number(rs.atrasado) ? 'alerta-num' : ''}"><span class="n num">${brl(rs.atrasado)}</span><span class="muted small">Em atraso</span></div>
      <div class="cartao-num"><span class="n num">${brl(rs.a_vencer_7d)}</span><span class="muted small">Vence nos próximos 7 dias</span></div>
      <div class="cartao-num"><span class="n num" style="color:var(--verde)">${brl(rs.recebido_mes)}</span><span class="muted small">Recebido no mês</span></div>
    </div>
    <div class="painel filtros" style="margin-top:16px">
      <div class="chips" style="margin-bottom:12px">${abas.map(([k, n]) => `<button class="chip ${f.filtro === k ? 'ativo' : ''}" data-f="${k}">${n}</button>`).join('')}</div>
      <div class="linha-form" style="margin-bottom:12px">
        <label class="campo" style="flex:2">Buscar<input type="search" id="fin-busca" value="${esc(f.busca)}" placeholder="Pedido ou cliente"></label>
        <label class="campo">De<input type="date" id="fin-de" value="${esc(f.de)}"></label>
        <label class="campo">Até<input type="date" id="fin-ate" value="${esc(f.ate)}"></label>
      </div>
      <p class="small muted" style="margin:0 0 10px">Parcelas pagas são filtradas pela data do pagamento; as demais, pelo vencimento.</p>
      ${tabelaParcelas(r.recebimentos, true)}
      ${rodapeLista('receber', r.recebimentos.length, r.total, 'parcela(s)', `Total filtrado: ${brl(r.valor_total)}`)}
    </div>
    ${edita ? `<div class="painel filtros" style="margin-top:16px">${blocoExp('fin-creditos', 'Créditos de clientes', '<div id="fin-creditos"></div>', false)}</div>` : ''}`;
  ligarMais(el, 'receber', recarregar);
  if (conf && conf.recebimentos.length) ligarAConferir(el);
  const cx = $('#fin-creditos', el);
  if (cx) {
    const det = cx.closest('details'), abrir = () => creditosClientes(cx);
    if (det.open) await abrir(); else det.addEventListener('toggle', () => { if (det.open && !cx.innerHTML) abrir(); });
  }
  const filtrar = () => { zerarLista('receber'); recarregar(); };
  $$('[data-f]').forEach(b => b.onclick = () => { f.filtro = b.dataset.f; filtrar(); });
  let t; $('#fin-busca').oninput = e => { f.busca = e.target.value; clearTimeout(t); t = setTimeout(filtrar, 450); };
  $('#fin-de').onchange = e => { f.de = e.target.value; filtrar(); };
  $('#fin-ate').onchange = e => { f.ate = e.target.value; filtrar(); };
});

/* ---------- PAGAMENTOS A CONFERIR (D318): marcados como pagos à mão (dinheiro, maquininha); só aparecem quando há algum ---------- */
function blocoAConferir(r) {
  r.recebimentos.forEach(x => S.parcelas[x.id] = x);
  return `<div class="painel filtros" style="margin-bottom:16px">${blocoExp('fin-conferir', `<b>${esc(r.pendentes)} ${Number(r.pendentes) === 1 ? 'pagamento' : 'pagamentos'} a conferir</b> · <span class="num">${brl(r.valor_total)}</span>`, `
    <div class="tabela-wrap"><table>
      <thead><tr><th>Pago em</th><th>Pedido</th><th>Forma</th><th class="dir">Valor</th><th></th></tr></thead>
      <tbody>${r.recebimentos.map(x => `<tr>
        <td class="num">${data(x.pago_em)}</td>
        <td><a href="#/pedido/${esc(x.pedido_id)}"><b>#${esc(x.pedido_numero)}</b></a> · ${esc(x.cliente_nome)}<div class="small muted">marcado por ${esc(x.baixado_por_nome || '—')}</div></td>
        <td>${esc(FORMAS[x.forma_pagamento] || '—')}${x.tem_comprovante ? `<div><button class="btn link peq" onclick="verComprovante('${esc(x.id)}')">Ver comprovante</button></div>` : ''}</td>
        <td class="dir num">${brl(x.valor)}</td>
        <td class="dir" style="white-space:nowrap"><button class="btn prim peq" data-ok="${esc(x.id)}">Confirmar</button> <button class="btn link peq" data-dev="${esc(x.id)}">Devolver</button></td></tr>`).join('')}</tbody></table></div>
    ${r.total > r.recebimentos.length ? `<p class="small muted" style="margin:8px 0 0">Mostrando ${r.recebimentos.length} de ${esc(r.total)}.</p>` : ''}`, false)}</div>`;
}
function ligarAConferir(el) {
  $$('[data-ok]', el).forEach(b => b.onclick = async () => {
    let x; try { x = await ocupado(b, () => api('conferir_recebimentos', { ids: [b.dataset.ok] })); } catch { return; }
    toast(`${x.quantidade} pagamento(s) conferido(s).`); recarregar();
  });
  $$('[data-dev]', el).forEach(b => b.onclick = () => devolverPagamentos([b.dataset.dev]));
}
function devolverPagamentos(ids) {
  const soma = ids.reduce((s, id) => s + Number(S.parcelas[id]?.valor || 0), 0);
  const m = abrirModal({ titulo: 'Devolver pagamento', corpo: `
    <p style="margin:0 0 12px">${ids.length > 1 ? `${ids.length} pagamentos` : '1 pagamento'} · <b>${brl(soma)}</b>. A parcela volta a ficar em aberto, a comissão é estornada e o motivo aparece para o vendedor no pedido.</p>
    <label class="campo">Motivo *<textarea id="dev-motivo" placeholder="Ex.: Pix não entrou na conta; valor diferente do extrato"></textarea></label>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn perigo" data-s>Devolver</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async () => {
    const motivo = $('#dev-motivo', m.el).value.trim();
    if (!motivo) return toast('Informe o motivo da devolução.', true);
    const x = await api('conferir_recebimentos', { ids, devolver: true, motivo }); m.fechar(); toast(`${x.quantidade} pagamento(s) devolvido(s).`); recarregar();
  };
}

/* ---------- CONCILIAÇÃO (D317): o extrato do Inter, com a classificação na própria linha ----------
   O banco decide a conta de cada movimento (fn_mov_partes). Entrada que já pagou pedido mostra o pedido. */
const TIPOS_MOV = { PIX: 'Pix', TRANSFERENCIA: 'Transferência', BOLETO_COBRANCA: 'Boleto', PAGAMENTO: 'Pagamento', INVESTIMENTO: 'Investimento', ESTORNO: 'Estorno', CAMBIO: 'Câmbio', OUTROS: 'Outros' };
const FILTRO_EXT = { operacao: 'T', busca: '', de: '', ate: '', sem_pedido: false, sem_conta: false, conta_id: '' };
// abre a Conciliação já filtrada (ex.: "Ver" no Resultado)
function abrirExtrato(filtro) {
  S.cache.filtroExt = { ...FILTRO_EXT, ...filtro }; zerarLista('ext');
  const v = VISTAS.get('conciliacao'); if (v) v.sujo = true;
  location.hash = '#/conciliacao';
}
rota('conciliacao', async (_p, el) => {
  if (!pode('edita_financeiro')) throw new Error('Seu perfil não faz a conciliação.');
  definirTopoEm(el, 'Conciliação', '<button class="btn" onclick="atualizarExtratoInter(this)">Atualizar extrato</button>');
  const g = S.cache.filtroExt || (S.cache.filtroExt = { ...FILTRO_EXT });
  const [r, plano] = await Promise.all([api('banco_movimentos', { ...g, limite: limLista('ext') }), api('plano_contas')]);
  S.plano = plano;
  const mov = r.movimentos, u = r.ultima_leitura; S.movClass = Object.fromEntries(mov.map(m => [m.id, m]));
  const leitura = !u ? 'O extrato ainda não foi lido.'
    : u.situacao === 'erro' ? `<span style="color:var(--vermelho)">Última leitura com erro (${esc(dataHora(u.concluida_em || u.criada_em))}): ${esc(u.erro || '')}</span>`
    : u.situacao === 'lendo' ? 'Lendo o extrato agora…' : `Lido em ${esc(dataHora(u.concluida_em))}`;
  const ativo = g.sem_conta ? 'S' : g.operacao;
  const ops = [['T', 'Todas'], ['C', 'Entradas'], ['D', 'Saídas'], ['S', 'Sem classificação']];
  el.innerHTML = `
    <div class="painel filtros">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
        <div class="chips">${ops.map(([k, n]) => `<button class="chip ${ativo === k ? 'ativo' : ''}" data-op="${k}">${n}</button>`).join('')}
          ${g.conta_id ? `<button class="chip ativo" data-tira-conta title="Tirar este filtro">${esc(nomeConta(g.conta_id))} ×</button>` : ''}</div>
        <span class="small muted">${leitura}</span></div>
      <div class="linha-form" style="margin-bottom:12px;align-items:flex-end">
        <label class="campo" style="flex:2">Buscar<input type="search" id="ext-busca" value="${esc(g.busca)}" placeholder="Nome ou valor (ex.: 150,00)"></label>
        <label class="campo">De<input type="date" id="ext-de" value="${esc(g.de)}"></label>
        <label class="campo">Até<input type="date" id="ext-ate" value="${esc(g.ate)}"></label>
        ${ativo === 'C' ? `<label class="check"><input type="checkbox" id="ext-sp" ${g.sem_pedido ? 'checked' : ''}> Só sem pedido</label>` : ''}
      </div>
      ${!mov.length ? `<div class="vazio">${g.sem_conta ? 'Nada para classificar.' : 'Nenhum movimento neste filtro.'}</div>` : `
      <div class="tabela-wrap"><table>
        <thead><tr>${g.sem_conta ? '<th style="width:26px"><input type="checkbox" id="cl-todos" aria-label="Selecionar todos"></th>' : ''}<th>Data</th><th>De / para</th><th>Classificação</th><th class="dir">Valor</th></tr></thead>
        <tbody>${mov.map(m => `<tr>
          ${g.sem_conta ? `<td><input type="checkbox" class="sel-cl" value="${esc(m.id)}" aria-label="Selecionar"></td>` : ''}
          <td class="num">${data(m.data)}</td>
          <td>${esc(m.nome || m.descricao || m.titulo || '—')}<div class="small muted">${esc([TIPOS_MOV[m.tipo] || m.tipo, m.descricao_pix].filter(Boolean).join(' · '))}</div></td>
          <td>${celulaClassificacao(m)}</td>
          <td class="dir num" style="white-space:nowrap;color:var(${m.operacao === 'C' ? '--verde' : '--vermelho'})">${m.operacao === 'D' ? '− ' : ''}${brl(m.valor)}</td>
        </tr>`).join('')}</tbody></table></div>
      ${g.sem_conta ? `<div class="barra-acao"><span id="cl-cont">Nenhum selecionado</span>
        <button class="btn" id="cl-sug" disabled>Aceitar sugestões</button>
        <button class="btn prim" id="cl-ok" disabled>Classificar selecionados</button></div>` : ''}`}
      ${rodapeLista('ext', mov.length, r.total, 'movimento(s)', ativo === 'C' || ativo === 'D' ? `Total: ${brl(Math.abs(Number(r.saldo_periodo)))}` : `Entradas − saídas: ${brl(r.saldo_periodo)}`)}
    </div>`;
  ligarMais(el, 'ext', recarregar);
  const filtrar = () => { zerarLista('ext'); recarregar(); };
  $$('[data-op]', el).forEach(b => b.onclick = () => { const k = b.dataset.op; g.sem_conta = k === 'S'; g.operacao = k === 'S' ? 'T' : k; g.sem_pedido = false; filtrar(); });
  const tc = $('[data-tira-conta]', el); if (tc) tc.onclick = () => { g.conta_id = ''; filtrar(); };
  const sp = $('#ext-sp', el); if (sp) sp.onchange = () => { g.sem_pedido = sp.checked; filtrar(); };
  let t; $('#ext-busca', el).oninput = e => { g.busca = e.target.value; clearTimeout(t); t = setTimeout(filtrar, 450); };
  $('#ext-de', el).onchange = e => { g.de = e.target.value; filtrar(); };
  $('#ext-ate', el).onchange = e => { g.ate = e.target.value; filtrar(); };
  $$('[data-cl]', el).forEach(b => b.onclick = () => classificarNaLinha(b.closest('td'), S.movClass[b.dataset.cl]));
  if (g.sem_conta && mov.length) ligarClassificarVarios(el);
});
const contaSemNumero = id => nomeConta(id).replace(/^\d+ · /, '');
function celulaClassificacao(m) {
  if (m.e_devolucao || (m.usos || []).length) return usoMovimento(m);
  const dev = Number(m.devolvido) > 0 ? `<div class="small" style="color:var(--vermelho)">devolvido ${brl(m.devolvido)}</div>` : '';
  if (m.conta_id) return `<button class="btn link peq cl-conta" data-cl="${esc(m.id)}" title="Mudar a classificação">${esc(contaSemNumero(m.conta_id))}</button>${eEstorno(m) ? '<span class="small muted">estorno</span>' : ''}${m.pode_usar && Number(m.saldo) > 0 && m.origem === 'padrao' ? '<span class="small muted">sem pedido</span>' : ''}${dev}`;
  return `<button class="btn peq cl-falta" data-cl="${esc(m.id)}">${m.sugestao_conta_id ? esc(contaSemNumero(m.sugestao_conta_id)) + '?' : 'Classificar'}</button>${dev}`;
}
// classifica sem sair da linha: escolhe a conta, marca "Sempre" (cria a regra do CPF/CNPJ) e salva
function classificarNaLinha(cel, m) {
  const natureza = m.operacao === 'C' ? 'entrada' : 'saida', sel = m.conta_id || m.sugestao_conta_id || '', cid = 'cl-l-' + m.id;
  const lista = listaContasBusca(natureza, natureza === 'entrada', sel);
  cel.innerHTML = `<div class="cl-linha">${campoContaBusca(cid, sel, lista, '')}
    ${m.tem_documento ? '<label class="check small" title="Os próximos movimentos deste CPF/CNPJ entram sozinhos nesta conta"><input type="checkbox" data-sempre> Sempre</label>' : ''}
    <button class="btn prim peq" data-s>Salvar</button><button class="btn link peq" data-mais>Mais opções</button><button class="btn link peq" data-x aria-label="Cancelar">×</button></div>`;
  const inp = cel.querySelector('input[type=text]');
  const fechar = () => { cel.innerHTML = celulaClassificacao(m); const b = $('[data-cl]', cel); if (b) b.onclick = () => classificarNaLinha(cel, m); };
  prepararContaBusca(inp, lista); inp.focus(); inp.select();
  const salvar = async () => {
    const conta = valorContaBusca(inp), sempre = !!$('[data-sempre]', cel)?.checked;
    if (!conta) return toast('Escolha uma conta da lista.', true);
    // pagamento de fornecedor: pede também o fornecedor, para entrar na conta corrente dele
    if (/^29 · /.test(nomeConta(conta))) { fechar(); modalClassificar([m.id], conta, sempre); return; }
    try { await ocupado($('[data-s]', cel), () => api('movimento_classificar', { ids: [m.id], conta_id: conta, regra: sempre })); } catch { return; }
    toast(sempre ? 'Classificado. Os próximos entram sozinhos.' : 'Classificado.'); recarregar();
  };
  $('[data-s]', cel).onclick = salvar;
  inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); salvar(); } if (e.key === 'Escape') fechar(); };
  $('[data-x]', cel).onclick = fechar;
  $('[data-mais]', cel).onclick = () => { const c = valorContaBusca(inp); fechar(); modalClassificar([m.id], c || '', false); };
}
function ligarClassificarVarios(el) {
  const selecionados = () => $$('.sel-cl:checked', el).map(c => c.value);
  const comSug = ids => ids.filter(id => S.movClass[id].sugestao_conta_id);
  const atualizar = () => {
    const ids = selecionados(), soma = ids.reduce((s, id) => s + Number(S.movClass[id].valor), 0);
    $('#cl-cont', el).textContent = ids.length ? `${ids.length} selecionado(s) · ${brl(soma)}` : 'Nenhum selecionado';
    $('#cl-ok', el).disabled = !ids.length; $('#cl-sug', el).disabled = !comSug(ids).length;
  };
  $$('.sel-cl', el).forEach(c => c.onchange = atualizar);
  $('#cl-todos', el).onchange = e => { $$('.sel-cl', el).forEach(c => c.checked = e.target.checked); atualizar(); };
  $('#cl-ok', el).onclick = () => modalClassificar(selecionados());
  $('#cl-sug', el).onclick = async e => {
    const ids = comSug(selecionados()), grupos = {}; let n = 0;
    ids.forEach(id => (grupos[S.movClass[id].sugestao_conta_id] ||= []).push(id));
    try { await ocupado(e.currentTarget, async () => { for (const [conta_id, lista] of Object.entries(grupos)) n += (await api('movimento_classificar', { ids: lista, conta_id })).alterados; }); }
    catch { recarregar(); return; }
    toast(`${n} movimento(s) classificado(s).`); recarregar();
  };
}
// coluna "Pedido" do extrato: onde a entrada foi usada (e quanto sobra); na devolução, o Pix que voltou ao cliente
function usoMovimento(m) {
  if (m.e_devolucao) {
    const d = m.devolucao;
    if (!d) return '<span class="small muted">Pix de origem não achado</span>';
    const peds = (d.pedidos || []).map(p => `<a href="#/pedido/${esc(p.pedido_id)}">#${esc(p.numero)}</a>`).join(', ');
    return `<span class="small">Devolve o Pix de ${data(d.data)} (${brl(d.valor)})</span>${peds ? '<br>' + peds : ''}`;
  }
  const dev = Number(m.devolvido) > 0 ? `<div class="small" style="color:var(--vermelho)">devolvido ${brl(m.devolvido)}</div>` : '';
  const usos = (m.usos || []).map(u => `<a href="#/pedido/${esc(u.pedido_id)}">#${esc(u.numero)}</a>${u.credito ? ' <span class="small muted">→ crédito do cliente</span>' : ''}${u.juros ? ' <span class="small muted">→ juros/multa do boleto</span>' : ''}${(m.usos.length > 1 || Number(u.valor) !== Number(m.valor)) ? ` <span class="small muted">${brl(u.valor)}</span>` : ''}${u.origem === 'automatico' ? ' <span class="small muted">(automático)</span>' : ''}`);
  const sobra = m.pode_usar && Number(m.saldo) > 0;
  return usos.join('<br>') + (sobra ? `${usos.length ? `<div class="small muted">sobra ${brl(m.saldo)}</div>` : badge('Sem pedido', 'b-ambar')}` : '') + dev || '—';
}
async function atualizarExtratoInter(btn) {
  let x; try { x = await ocupado(btn, () => api('inter_extrato_atualizar')); } catch { recarregar(); return; }
  toast(x.recente ? 'O extrato acabou de ser lido. Tente de novo em 1 minuto.' : `Extrato atualizado: ${x.novos || 0} movimento(s) novo(s).`);
  recarregar();
}

/* ---------- CONFIRMAR PAGAMENTO PELO EXTRATO DO INTER (Módulo 6, Fase 2 Parte B; D148, D154, D158) ----------
   O banco escolhe as entradas que servem (até 5) e confere tudo de novo na hora de confirmar. */
const esperar = ms => new Promise(r => setTimeout(r, ms));
// lê o Inter antes de buscar (no máximo 1 leitura por minuto no sistema inteiro); se outra pessoa está lendo, espera terminar
async function lerExtratoAgora(params) {
  let aviso = '';
  try {
    const x = await api('inter_extrato_atualizar', {}, true, true);
    if (x.recente && x.situacao === 'lendo') {
      for (let i = 0; i < 8; i++) {
        await esperar(2500);
        const c = await api('buscar_pix_extrato', params, true, true);
        if (!c.ultima_leitura || c.ultima_leitura.situacao !== 'lendo') return { cab: c, aviso };
      }
      aviso = 'O extrato ainda está sendo lido; a lista pode não ter os últimos minutos.';
    }
  } catch { aviso = 'Não deu para ler o Inter agora; a lista usa a última leitura.'; }
  return { cab: await api('buscar_pix_extrato', params), aviso };
}
function confirmarPagamentoExtrato(id) { return janelaExtrato({ id }); }
// na criação do pedido (ainda sem parcela): só escolhe a entrada. Devolve a entrada, null ("Não achei") ou undefined (fechou)
function escolherEntradaExtrato(cliente_id, valor) { return new Promise(res => janelaExtrato({ cliente_id, valor: Number(valor), aoEscolher: res })); }
async function janelaExtrato(o) {
  const escolher = !!o.aoEscolher, id = o.id;
  const base = escolher ? { cliente_id: o.cliente_id, valor_pedido: o.valor } : { id };
  let devolvido = false; const devolver = x => { if (escolher && !devolvido) { devolvido = true; o.aoEscolher(x); } };
  const m = abrirModal({ titulo: escolher ? 'Buscar o pagamento no extrato' : 'Confirmar pagamento', corpo: '<div id="cp-corpo" class="cp-corpo"><p class="small muted" style="margin:0"><span class="roda"></span> Lendo o extrato do Inter…</p></div>',
    rodape: `<button class="btn" data-v>Voltar</button>${escolher ? '<button class="btn" data-nao>Não achei</button>' : ''}<button class="btn prim" data-s disabled>${escolher ? 'Usar esta entrada' : 'Confirmar'}</button>` });
  m.el.querySelector('.modal').classList.add('estreito');
  const corpo = $('#cp-corpo', m.el), btnOk = m.el.querySelector('[data-s]');
  m.el.querySelector('[data-v]').onclick = m.fechar;
  if (escolher) {
    m.el.querySelector('[data-nao]').onclick = () => { devolver(null); m.fechar(); };
    // fechou pelo ×, Esc ou clique fora: nada escolhido
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); devolver(undefined); } });
    obs.observe($('#modais'), { childList: true });
  }
  let cab, aviso;
  try { ({ cab, aviso } = await lerExtratoAgora(escolher ? { ...base, valor: o.valor } : base)); } catch (e) { corpo.innerHTML = `<div class="vazio">${esc(e.message)}</div>`; return; }
  if (!document.body.contains(m.el)) return;   // fechou enquanto lia
  if (!cab.aberta) { corpo.innerHTML = '<div class="vazio">Esta parcela não está mais em aberto. Atualize a tela.</div>'; return; }

  const st = { escolha: 'parcela', valor: Number(cab.parcela), mov: null, entradas: [], manual: false,
               sobra: { destino: null, valor: '', numero: '', info: null } };   // pagou a mais: o que fazer com a sobra (D156)
  const opcoes = [['parcela', escolher ? 'Valor' : 'Esta parcela', cab.parcela]];
  if (!escolher && Number(cab.em_aberto) !== Number(cab.parcela)) opcoes.push(['tudo', 'Tudo em aberto', cab.em_aberto]);
  if (!escolher && ![Number(cab.parcela), Number(cab.em_aberto)].includes(Number(cab.metade))) opcoes.push(['metade', 'Metade (sinal)', cab.metade]);
  if (!escolher) opcoes.push(['outro', 'Outro valor', null]);
  const ultima = cab.ultima_ok ? `Extrato lido em ${esc(dataHora(cab.ultima_ok))}` : 'O extrato ainda não foi lido';
  corpo.innerHTML = `
    <p class="small" style="margin:0">${escolher ? `Novo pagamento · ${esc(cab.cliente)} · <b>${brl(cab.parcela)}</b>` : `Pedido <b>#${esc(cab.pedido_numero)}</b> · ${esc(cab.cliente)} · falta pagar <b>${brl(cab.em_aberto)}</b>`}</p>
    <div class="${escolher ? 'hidden' : ''}"><div class="small muted" style="margin-bottom:6px">Quanto o cliente pagou?</div>
      <div class="chips">${opcoes.map(([k, n, v]) => `<button class="chip ${k === st.escolha ? 'ativo' : ''}" data-val="${k}">${esc(n)}${v !== null ? ' · ' + brl(v) : ''}</button>`).join('')}</div>
      <label class="campo hidden" id="cp-outro" style="margin-top:8px;max-width:200px">Valor (R$)<input type="number" step="0.01" min="0.01" max="${esc(cab.em_aberto)}"></label></div>
    <div id="cp-lista"></div>
    <div id="cp-nota" class="small muted"></div>
    <div id="cp-sobra" class="cp-sobra hidden"></div>
    ${blocoExp('cp-manual', 'Não é nenhuma destas? Buscar manualmente', `
      <div class="linha-form" style="flex-wrap:wrap">
        <label class="campo">Valor (R$)<input type="number" step="0.01" min="0.01" data-m="valor"></label>
        <label class="campo" style="flex:2">Nome<input type="search" data-m="nome" placeholder="Nome de quem pagou"></label>
        <label class="campo">De<input type="date" data-m="de"></label>
        <label class="campo">Até<input type="date" data-m="ate"></label>
      </div><div><button class="btn peq" id="cp-buscar">Buscar</button></div>`, false, 'leve')}
    <p class="small muted" style="margin:0">${aviso ? `<span style="color:var(--vermelho)">${esc(aviso)}</span> · ` : ''}${ultima} · <button class="btn link peq" id="cp-ler">Ler de novo</button></p>`;

  const lista = $('#cp-lista', m.el), nota = $('#cp-nota', m.el), outro = $('#cp-outro', m.el);
  const valorFinal = () => st.mov ? Math.min(st.valor, Number(st.mov.saldo)) : st.valor;
  // pagou a mais (D156): a entrada é maior que tudo o que falta pagar e o valor escolhido paga tudo → escolher o destino da sobra
  const caixaSobra = $('#cp-sobra', m.el), so = st.sobra;
  const pedidoId = escolher ? null : (S.parcelas[id] && S.parcelas[id].pedido_id) || null;
  const limite = Number(escolher ? cab.parcela : cab.em_aberto);
  const cent = x => Math.round(Number(x) * 100);
  const sobraAtual = () => { if (!st.mov) return 0; const s = cent(st.mov.saldo), v = cent(valorFinal()); return v >= cent(limite) && s > v ? (s - v) / 100 : 0; };
  const sobraPronta = () => {
    if (!so.destino) return false;
    if (so.destino !== 'pedido') return true;
    const v = cent(so.valor);
    return !!so.info && !so.info.cancelado && !so.info.mesmo_pedido && v > 0 && v <= cent(sobraAtual()) && v <= cent(so.info.em_aberto);
  };
  const desenharSobra = () => {
    const sob = sobraAtual();
    caixaSobra.classList.toggle('hidden', !sob);
    if (!sob) return;
    if (so.destino === 'pedido' && !so.valor) so.valor = sob.toFixed(2);
    const i = so.info;
    const infoPed = !i ? '' : i.cancelado ? '<span style="color:var(--vermelho)">Este pedido está cancelado.</span>'
      : i.mesmo_pedido ? '<span style="color:var(--vermelho)">Escolha outro pedido.</span>'
      : `Pedido <b>#${esc(i.numero)}</b> · ${esc(i.cliente || '—')} · vendedor ${esc(i.vendedor || '—')} · falta pagar <b>${brl(i.em_aberto)}</b>${!Number(i.em_aberto) ? ' · <span style="color:var(--vermelho)">nada em aberto</span>' : (!i.mesmo_cliente || !i.mesmo_vendedor) ? ' · <span style="color:var(--vermelho)">outro cliente ou vendedor: vai pedir confirmação</span>' : ''}`;
    caixaSobra.innerHTML = `<div class="small" style="margin-bottom:6px"><b>O cliente pagou ${brl(sob)} a mais.</b> O que fazer com a sobra?</div>
      <div class="chips">${[['credito', 'Crédito do cliente'], ['pedido', 'Outro pedido'], ['fatima', 'Deixar para a Fátima']].map(([k, n]) => `<button type="button" class="chip ${so.destino === k ? 'ativo' : ''}" data-sob="${k}">${n}</button>`).join('')}</div>
      ${so.destino === 'credito' ? `<p class="small muted" style="margin:6px 0 0">${brl(sob)} ficam de crédito para o cliente usar num próximo pedido (em "Outros" ou no botão "Usar crédito").</p>` : ''}
      ${so.destino === 'fatima' ? '<p class="small muted" style="margin:6px 0 0">A sobra continua no extrato ("Sem pedido") e a Fátima recebe uma tarefa para decidir.</p>' : ''}
      ${so.destino === 'pedido' ? `<div class="linha-form" style="margin-top:8px">
          <label class="campo" style="max-width:140px">Nº do pedido<input type="text" data-sobc="numero" value="${esc(so.numero)}" inputmode="numeric"></label>
          <label class="campo" style="max-width:160px">Valor (R$)<input type="number" step="0.01" min="0.01" max="${sob.toFixed(2)}" data-sobc="valor" value="${esc(so.valor)}"></label>
          <div style="align-self:flex-end"><button type="button" class="btn peq" data-sob-buscar>Conferir</button></div></div>
        ${infoPed ? `<p class="small" style="margin:6px 0 0">${infoPed}</p>` : ''}` : ''}`;
    caixaSobra.querySelectorAll('[data-sob]').forEach(b => b.onclick = () => { so.destino = b.dataset.sob; desenharSobra(); atualizarBotao(); });
    const num = caixaSobra.querySelector('[data-sobc=numero]');
    if (!num) return;
    const conferirPedido = async () => {
      so.numero = num.value.trim().replace(/^#/, ''); so.info = null;
      if (so.numero) { try { so.info = await api('buscar_pedido_sobra', { numero: so.numero, pedido_id: pedidoId }, false, true); } catch { /* erro já avisado */ } }
      desenharSobra(); atualizarBotao();
    };
    num.onchange = conferirPedido;
    num.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); conferirPedido(); } };
    caixaSobra.querySelector('[data-sob-buscar]').onclick = conferirPedido;
    caixaSobra.querySelector('[data-sobc=valor]').oninput = e => { so.valor = e.target.value; atualizarBotao(); };
  };
  let ultimaSobra = 0;
  const atualizarBotao = () => {
    const v = valorFinal(), tem = st.mov && v > 0, sob = sobraAtual();
    if (sob !== ultimaSobra) { ultimaSobra = sob; desenharSobra(); }
    btnOk.disabled = !tem || (sob > 0 && !sobraPronta());
    btnOk.textContent = escolher ? 'Usar esta entrada' : tem ? `Confirmar ${brl(v)}` : 'Confirmar';
    if (!tem) { nota.textContent = ''; return; }
    const s = Number(st.mov.saldo), partes = [];
    if (s < st.valor) partes.push(`A entrada é menor: ${escolher ? 'vai confirmar' : 'confirma'} ${brl(s)} e o resto (${brl(st.valor - s)}) continua em aberto.`);
    if (s > st.valor && !sob) partes.push(cent(s) > cent(limite)
      ? `A entrada (${brl(s)}) é maior que tudo o que falta pagar: escolha "Tudo em aberto" para resolver a sobra.`
      : `Sobram ${brl(s - st.valor)} desta entrada no extrato, para outro pagamento.`);
    if (v > Number(cab.parcela)) partes.push('Paga esta parcela e as próximas em aberto do pedido.');
    nota.textContent = partes.join(' ');
  };
  const desenhar = (r, manual) => {
    st.entradas = r.entradas; st.mov = null;
    lista.innerHTML = !r.entradas.length
      ? `<div class="vazio">${manual ? 'Nada encontrado com estes filtros.' : 'Nenhuma entrada do extrato com este valor ou com o nome do cliente.'} ${manual ? '' : 'Use a busca manual abaixo.'}</div>`
      : `<div class="cp-lista">${r.entradas.map(e => `
        <label class="cp-opcao"><input type="radio" name="cp-mov" value="${esc(e.id)}">
          <div><b>${esc(e.nome || '—')}</b>${e.motivo ? ' ' + badge(e.motivo, e.motivo === 'Valor e nome batem' ? 'b-verde' : 'b-cinza') : ''}
            <div class="small muted">${data(e.data)} · ${esc(TIPO_ENTRADA[e.tipo] || e.tipo)}${e.documento ? ' · ' + esc(e.documento.length === 14 ? fmtDoc(e.documento) : e.documento) : ''}${e.descricao ? ' · ' + esc(e.descricao) : ''}</div></div>
          <div class="dir num"><b>${brl(e.valor)}</b>${Number(e.saldo) < Number(e.valor) ? `<div class="small muted">sobra ${brl(e.saldo)}</div>` : ''}</div>
        </label>`).join('')}</div>${r.total > r.entradas.length ? `<p class="small muted" style="margin:6px 0 0">Há mais ${r.total - r.entradas.length}. Refine a busca.</p>` : ''}`;
    lista.querySelectorAll('[name=cp-mov]').forEach(i => i.onchange = () => { st.mov = st.entradas.find(e => e.id === i.value); atualizarBotao(); });
    atualizarBotao();
  };
  const buscar = async () => {
    if (!(st.valor > 0)) { lista.innerHTML = ''; st.mov = null; atualizarBotao(); return; }
    st.manual = false;
    try { desenhar(await api('buscar_pix_extrato', { ...base, valor: st.valor }, false, true), false); } catch { /* erro já avisado */ }
  };
  const buscarManual = async () => {
    const f = {}; m.el.querySelectorAll('[data-m]').forEach(i => { if (i.value.trim()) f[i.dataset.m] = i.value.trim(); });
    if (!Object.keys(f).length) return toast('Informe o valor, o nome ou a data para buscar.', true);
    st.manual = true;
    try { desenhar(await ocupado($('#cp-buscar', m.el), () => api('buscar_pix_extrato', { ...base, manual: true, ...f })), true); } catch { /* erro já avisado */ }
  };
  m.el.querySelectorAll('[data-val]').forEach(b => b.onclick = () => {
    m.el.querySelectorAll('[data-val]').forEach(x => x.classList.toggle('ativo', x === b));
    st.escolha = b.dataset.val; outro.classList.toggle('hidden', st.escolha !== 'outro');
    const o = opcoes.find(x => x[0] === st.escolha);
    if (st.escolha === 'outro') { st.valor = Number(outro.querySelector('input').value) || 0; outro.querySelector('input').focus(); }
    else st.valor = Number(o[2]);
    if (st.manual) atualizarBotao(); else buscar();
  });
  let t; outro.querySelector('input').oninput = e => {
    st.valor = Math.round(Number(e.target.value) * 100) / 100 || 0;
    clearTimeout(t); t = setTimeout(() => { if (st.manual) atualizarBotao(); else buscar(); }, 450);
  };
  $('#cp-buscar', m.el).onclick = buscarManual;
  m.el.querySelectorAll('[data-m]').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); buscarManual(); } });
  $('#cp-ler', m.el).onclick = async e => {
    try { await ocupado(e.currentTarget, () => api('inter_extrato_atualizar', {}, true)); } catch { toast('Não deu para ler o Inter agora.', true); }
    st.manual ? buscarManual() : buscar();
  };
  btnOk.onclick = async () => {
    const v = valorFinal();
    if (!st.mov || !(v > 0)) return;
    const sob = sobraAtual(); let sobra = null;
    if (sob) {
      if (!sobraPronta()) return;
      sobra = { destino: so.destino };
      if (so.destino === 'credito') sobra.valor = sob.toFixed(2);
      if (so.destino === 'pedido') {
        sobra.valor = Number(so.valor).toFixed(2); sobra.pedido_numero = so.info.numero;
        // outro cliente ou outro vendedor (ou pedido ainda sendo criado): segunda confirmação
        if (escolher || !so.info.mesmo_cliente || !so.info.mesmo_vendedor) {
          if (!await confirmar(`Mandar ${brl(Number(sobra.valor))} da sobra para o pedido #${so.info.numero} (${so.info.cliente || '—'}, vendedor ${so.info.vendedor || '—'})?`, 'Mandar para este pedido')) return;
          sobra.confirmado = true;
        }
      }
    }
    if (escolher) { devolver({ ...st.mov, sobra }); m.fechar(); return; }
    try { await ocupado(btnOk, () => api('confirmar_pagamento_extrato', { id, movimento_id: st.mov.id, valor: v.toFixed(2), sobra })); }
    catch { buscar(); return; }
    m.fechar(); toast(`Pagamento de ${brl(v)} confirmado.${textoSobra(sobra)}`); recarregar();
  };
  buscar();
}
const textoSobra = s => !s ? '' : s.destino === 'credito' ? ` A sobra (${brl(Number(s.valor))}) virou crédito do cliente.`
  : s.destino === 'pedido' ? ` A sobra foi para o pedido #${s.pedido_numero}.` : ' A sobra ficou para a Fátima resolver.';

/* ---------- CRÉDITO DO CLIENTE (Módulo 6, Parte C1; D156) ----------
   Nasce da sobra de um pagamento; é usado em "Outros" ao criar o pedido ou no botão "Usar crédito" da parcela.
   O banco confere o saldo; só o financeiro ajusta (com motivo). */
const TIPOS_CRED = { sobra: 'Sobra de pagamento', uso: 'Usado', uso_desfeito: 'Uso desfeito', ajuste: 'Ajuste', devolucao: 'Pix devolvido', cancelamento: 'Pedido cancelado', cancelamento_desfeito: 'Cancelamento desfeito' };
// no pedido: se o cliente tem crédito, mostra "Usar crédito" nas parcelas em aberto
async function creditoNoPedido(p, el) {
  if (!pode('ve_financeiro') || p.status === 'cancelado') return;
  const bts = [...el.querySelectorAll('[data-usar-credito]')]; if (!bts.length) return;
  let r; try { r = await api('buscar_credito_cliente', { pedido_id: p.id }, true, true); } catch { return; }
  const saldo = Number(r.saldo) || 0; if (saldo <= 0) return;
  bts.forEach(b => { b.classList.remove('hidden'); b.textContent = `Usar crédito (${brl(saldo)})`; b.onclick = () => usarCredito(b.dataset.usarCredito, saldo); });
}
async function usarCredito(id, saldo) {
  const r = S.parcelas[id]; if (!r) return;
  const v = Math.min(Number(r.valor), saldo);
  const msg = `Usar o crédito do cliente nesta parcela? Saldo: ${brl(saldo)}. Vai pagar ${brl(v)}${v < Number(r.valor) ? ` e o resto (${brl(Number(r.valor) - v)}) continua em aberto` : ''}. Entra pago e conferido.`;
  if (!await confirmar(msg, 'Usar crédito')) return;
  const x = await api('usar_credito_cliente', { id }); toast(`Pago com o crédito do cliente: ${brl(x.valor)}.`); recarregar();
}
// aba "Créditos de clientes" da Conciliação (só o financeiro)
async function creditosClientes(el) {
  const g = S.cache.filtroCred || (S.cache.filtroCred = { busca: '', todos: false });
  const r = await api('listar_creditos_clientes', { ...g, limite: limLista('cred') });
  el.innerHTML = `
    <div>
      <div class="linha-form" style="margin-bottom:12px;align-items:flex-end">
        <label class="campo" style="flex:2">Buscar<input type="search" id="cred-busca" value="${esc(g.busca)}" placeholder="Nome do cliente"></label>
        <label class="check" style="white-space:normal"><input type="checkbox" id="cred-todos" ${g.todos ? 'checked' : ''}> Mostrar também quem já usou tudo</label>
      </div>
      ${!r.clientes.length ? '<div class="vazio">Nenhum cliente com crédito.</div>' : `
      <div class="tabela-wrap"><table>
        <thead><tr><th>Cliente</th><th>Último movimento</th><th class="dir">Saldo</th><th></th></tr></thead>
        <tbody>${r.clientes.map(c => `<tr>
          <td>${esc(c.nome)}</td>
          <td class="num">${esc(dataHora(c.ultimo))}</td>
          <td class="dir num"><b>${brl(c.saldo)}</b></td>
          <td class="dir"><button class="btn link peq" data-cred="${esc(c.cliente_id)}">Ver histórico</button></td>
        </tr>`).join('')}</tbody></table></div>`}
      ${rodapeLista('cred', r.clientes.length, r.total, 'cliente(s)', `Saldo total: ${brl(r.saldo_total)}`)}
    </div>`;
  ligarMais(el, 'cred', () => creditosClientes(el));
  const filtrar = () => { zerarLista('cred'); creditosClientes(el); };
  let t; $('#cred-busca', el).oninput = e => { g.busca = e.target.value; clearTimeout(t); t = setTimeout(filtrar, 450); };
  $('#cred-todos', el).onchange = e => { g.todos = e.target.checked; filtrar(); };
  $$('[data-cred]', el).forEach(b => b.onclick = () => historicoCredito(b.dataset.cred, (r.clientes.find(c => c.cliente_id === b.dataset.cred) || {}).nome));
}
async function historicoCredito(cliente_id, nome) {
  const r = await api('listar_creditos_clientes', { cliente_id, todos: true, limite: 1 });
  const h = r.historico || [];
  const m = abrirModal({ titulo: 'Crédito de ' + (nome || 'cliente'), largo: true, corpo: `
    <p style="margin:0 0 12px">Saldo: <b>${brl(r.saldo_cliente)}</b></p>
    ${!h.length ? '<div class="vazio">Sem movimentos.</div>' : `<div class="tabela-wrap"><table>
      <thead><tr><th>Data</th><th>O quê</th><th>Pedido</th><th>Por</th><th class="dir">Valor</th></tr></thead>
      <tbody>${h.map(x => `<tr>
        <td class="num">${esc(dataHora(x.criado_em))}</td>
        <td>${esc(TIPOS_CRED[x.tipo] || x.tipo)}${x.observacao ? `<div class="small muted">${esc(x.observacao)}</div>` : ''}</td>
        <td>${x.pedido_id ? `<a href="#/pedido/${esc(x.pedido_id)}">#${esc(x.pedido_numero)}</a>` : '—'}</td>
        <td>${esc(x.usuario || 'Sistema')}</td>
        <td class="dir num" style="color:var(${Number(x.valor) >= 0 ? '--verde' : '--vermelho'})">${Number(x.valor) < 0 ? '− ' : '+ '}${brl(Math.abs(Number(x.valor)))}</td>
      </tr>`).join('')}</tbody></table></div>`}
    ${blocoExp('cred-ajuste', 'Ajustar o saldo', `
      <div class="linha-form" style="flex-wrap:wrap">
        <label class="campo" style="max-width:190px">O que fazer<select id="aj-sinal"><option value="-1">Tirar do saldo</option><option value="1">Acrescentar ao saldo</option></select></label>
        <label class="campo" style="max-width:150px">Valor (R$)<input type="number" step="0.01" min="0.01" id="aj-valor"></label>
        <label class="campo" style="flex:2">Motivo *<input type="text" id="aj-motivo" maxlength="400" placeholder="Ex.: devolvido ao cliente por Pix em 27/11"></label>
      </div>
      <button class="btn peq" id="aj-salvar">Salvar ajuste</button>`, false, 'leve')}`,
    rodape: '<button class="btn" data-v>Fechar</button>' });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  $('#aj-salvar', m.el).onclick = async e => {
    const v = Math.round(Number($('#aj-valor', m.el).value) * 100) / 100, motivo = $('#aj-motivo', m.el).value.trim();
    if (!(v > 0)) return toast('Informe o valor do ajuste.', true);
    if (!motivo) return toast('Informe o motivo do ajuste.', true);
    let x; try { x = await ocupado(e.currentTarget, () => api('ajustar_credito_cliente', { cliente_id, valor: (v * Number($('#aj-sinal', m.el).value)).toFixed(2), motivo })); }
    catch { return; }
    m.fechar(); toast(`Ajuste salvo. Saldo: ${brl(x.saldo)}.`); recarregar();
  };
}

/* ---------- COMISSÕES ---------- */
rota('comissoes', async (_p, el) => {
  definirTopoEm(el, 'Comissões', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  const visao = S.cache.visaoComissao || 'mes';
  const abasVisao = `<div class="chips" style="margin-bottom:14px"><button class="chip ${visao === 'mes' ? 'ativo' : ''}" data-visao="mes">Por mês</button><button class="chip ${visao === 'pedidos' ? 'ativo' : ''}" data-visao="pedidos">Por pedido</button></div>`;
  const ligarVisao = () => $$('[data-visao]').forEach(b => b.onclick = () => { S.cache.visaoComissao = b.dataset.visao; recarregar(); });
  if (visao === 'pedidos') { await comissoesPorPedido(el, abasVisao); ligarVisao(); return; }
  const comp = S.cache.compComissao || hoje().slice(0, 7);
  const r = await api('listar_comissoes', { competencia: comp + '-01' });
  const nomeMes = iso => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const doMes = r.fechamentos.filter(x => x.competencia === r.competencia);
  const devidos = doMes.filter(x => x.recebe_comissao);
  const economizado = doMes.reduce((s, x) => s + Number(x.valor_economizado || 0), 0);
  const SIT = { aberto: ['Mês em andamento', 'b-cinza'], fechado: ['Aguardando repasse', 'b-ambar'], pago: ['Repassado', 'b-verde'] };
  el.innerHTML = `${abasVisao}
    <div class="painel filtros"><div class="linha-form">
      <label class="campo" style="max-width:220px">Mês dos pagamentos<input type="month" id="c-mes" value="${comp}"></label>
      <p class="small muted" style="flex:3;margin:0 0 9px">A comissão é de 5% sobre cada valor pago pelo cliente, contada no mês em que o pagamento entrou. O repasse acontece no 5º dia útil do mês seguinte.</p>
    </div></div>
    <div class="grade g3" style="margin-top:16px">
      ${devidos.map(x => `<div class="cartao-num"><span class="n num">${brl(x.valor_devido)}</span><span class="muted small">${esc(x.vendedor_nome)} · repasse ${data(x.data_repasse_prevista)}</span>
        <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${badge(...SIT[x.situacao])}
        ${pode('gerencia_comissoes') && x.situacao === 'fechado' ? `<button class="btn prim peq" onclick="pagarComissao('${x.id}')">Marcar repasse feito</button>` : ''}
        ${pode('gerencia_comissoes') && x.situacao === 'pago' ? `<button class="btn link peq" onclick="pagarComissao('${x.id}',true)">Desfazer</button>` : ''}</div></div>`).join('')}
      ${economizado > 0 ? `<div class="cartao-num" style="border-color:var(--verde)"><span class="n num" style="color:var(--verde)">${brl(economizado)}</span><span class="muted small">Comissão economizada em vendas da diretoria</span></div>` : ''}
      ${!doMes.length ? `<div class="vazio painel" style="grid-column:1/-1">Nenhum pagamento de cliente gerou comissão em ${nomeMes(r.competencia)}.</div>` : ''}
    </div>
    ${r.lancamentos.length ? `<div class="painel" style="margin-top:16px"><div class="painel-cab"><h2>Pagamentos que geraram comissão em ${nomeMes(r.competencia)}</h2></div>
      <div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Pedido</th><th>Cliente</th><th>Vendedor</th><th class="dir">Valor pago</th><th class="dir">Comissão</th><th>Repasse</th></tr></thead><tbody>
      ${r.lancamentos.map(l => `<tr><td class="num">${data(l.pago_em || l.created_at)}</td><td>${l.pedido_id ? `<a href="#/pedido/${l.pedido_id}">${esc(l.pedido_numero)}</a>` : '—'}</td>
        <td>${esc(l.cliente_nome || '')}</td><td>${esc(l.vendedor_nome)}</td><td class="dir num">${brl(l.valor_base)}</td>
        <td class="dir num" style="${l.valor_comissao < 0 ? 'color:var(--vermelho)' : ''}">${brl(l.valor_comissao)}</td>
        <td>${situacaoLancamento(l)}</td></tr>`).join('')}
      </tbody></table></div></div>` : ''}
    ${r.fechamentos.length ? `<div class="painel" style="margin-top:16px"><div class="painel-cab"><h2>Últimos 12 meses</h2></div>
      <div class="tabela-wrap"><table><thead><tr><th>Mês</th><th>Vendedor</th><th class="dir">Devido</th><th class="dir">Economizado</th><th>Repasse</th><th>Situação</th></tr></thead><tbody>
      ${r.fechamentos.map(x => `<tr><td>${nomeMes(x.competencia)}</td><td>${esc(x.vendedor_nome)}</td><td class="dir num">${brl(x.valor_devido)}</td>
        <td class="dir num">${Number(x.valor_economizado) ? brl(x.valor_economizado) : '—'}</td><td class="num">${x.pago_em ? 'Feito em ' + data(x.pago_em) : data(x.data_repasse_prevista)}</td><td>${badge(...SIT[x.situacao])}</td></tr>`).join('')}
      </tbody></table></div></div>` : ''}`;
  $('#c-mes').onchange = e => { S.cache.compComissao = e.target.value; recarregar(); };
  ligarVisao();
});
function situacaoLancamento(l) {
  if (!l.devida) return badge('Economizada', 'b-verde');
  if (l.tipo === 'estorno') return `${badge(l.repasse_feito_em ? 'Descontado em ' + data(l.repasse_feito_em) : 'Desconto no repasse de ' + data(l.repasse_previsto), 'b-vermelho')}<div class="small muted">${esc(l.motivo || '')}</div>`;
  if (l.estornado) return `${badge('Repassada e estornada', 'b-cinza')}<div class="small muted">${esc(l.motivo || '')}</div>`;
  return l.repasse_feito_em ? badge('Repassada em ' + data(l.repasse_feito_em), 'b-verde') : badge('A repassar em ' + data(l.repasse_previsto), 'b-ambar');
}
async function comissoesPorPedido(el, abasVisao) {
  const f = S.cache.filtroComPed || (S.cache.filtroComPed = { filtro: 'todos', busca: '', vendedor_id: '' });
  const r = await api('listar_comissoes', { visao: 'pedidos', ...f, limite: limLista('comped') });
  const todas = pode('ve_todas_comissoes');
  const abas = [['todos', 'Todos'], ['a_repassar', 'A repassar / descontar'], ['cancelados', 'Pedidos cancelados']];
  el.innerHTML = `${abasVisao}
    <div class="painel filtros">
      <div class="chips" style="margin-bottom:12px">${abas.map(([k, n]) => `<button class="chip ${f.filtro === k ? 'ativo' : ''}" data-fc="${k}">${n}</button>`).join('')}</div>
      <div class="linha-form" style="margin-bottom:12px">
        <label class="campo" style="flex:2">Buscar<input type="search" id="cp-busca" value="${esc(f.busca)}" placeholder="Pedido ou cliente"></label>
        ${todas ? `<label class="campo">Vendedor<select id="cp-vend"><option value="">Todos</option>${S.base.vendedores.map(v => `<option value="${v.id}" ${v.id === f.vendedor_id ? 'selected' : ''}>${esc(v.nome)}</option>`).join('')}</select></label>` : ''}
      </div>
      <p class="small muted" style="margin:0 0 10px">Cada pedido que já teve pagamento do cliente, com a comissão gerada e quanto já foi repassado. Se um pedido com comissão repassada for cancelado, o valor é descontado do vendedor no próximo repasse.</p>
      ${r.pedidos.length ? `<div class="tabela-wrap"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>Vendedor</th><th class="dir">Pago pelo cliente</th><th class="dir">Comissão</th><th class="dir">Repassada</th><th class="dir">A repassar</th><th>Situação</th></tr></thead><tbody>
      ${r.pedidos.map(p => { const ar = Number(p.a_repassar || 0); return `<tr>
        <td><a href="#/pedido/${p.pedido_id}"><b>${esc(p.pedido_numero)}</b></a></td><td>${esc(p.cliente_nome)}</td><td>${esc(p.vendedor_nome)}</td>
        <td class="dir num">${brl(p.pago_cliente)}</td>
        <td class="dir num">${p.devida ? brl(p.comissao_liquida) : `<span class="muted">${brl(p.comissao_liquida)}</span>`}</td>
        <td class="dir num">${brl(p.repassada)}</td>
        <td class="dir num" style="${ar < 0 ? 'color:var(--vermelho)' : ''}">${ar < 0 ? 'Descontar ' + brl(-ar) : brl(ar)}</td>
        <td>${p.pedido_status === 'cancelado' ? `${badge('Pedido cancelado', 'b-vermelho')}<div class="small muted">${esc(p.motivo_cancelamento || '')}</div>`
             : !p.devida ? badge('Economizada (diretoria)', 'b-verde')
             : ar === 0 ? badge('Repassada', 'b-verde') : badge('A repassar', 'b-ambar')}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<div class="vazio">Nenhum pedido com comissão neste filtro.</div>'}
      ${rodapeLista('comped', r.pedidos.length, r.total, 'pedido(s)')}
    </div>`;
  ligarMais(el, 'comped', recarregar);
  const filtrar = () => { zerarLista('comped'); recarregar(); };
  $$('[data-fc]').forEach(b => b.onclick = () => { f.filtro = b.dataset.fc; filtrar(); });
  let t; $('#cp-busca').oninput = e => { f.busca = e.target.value; clearTimeout(t); t = setTimeout(filtrar, 450); };
  if ($('#cp-vend')) $('#cp-vend').onchange = e => { f.vendedor_id = e.target.value; filtrar(); };
}
/* ---------- Boleto emitido pelo sistema no Inter (Módulo 6, Fase 4A) ----------
   O banco confere permissão (vendedor do pedido ou financeiro), parcela e cadastro do cliente;
   o [GVH] Inter emite, guarda o PDF na pasta Financeiro do pedido e registra. */
function htmlBoleto(r) {
  if (!r.boleto_id) return '';
  const s = r.boleto_situacao;
  if (s === 'emitindo') return `<div>${badge('Boleto sendo emitido…', 'b-ambar')}</div>`;
  if (s === 'na_fila') return `<div>${badge('Boleto na fila do Inter', 'b-ambar')} <span class="small muted">sai em alguns minutos</span></div>`;
  if (s === 'falhou' && r.situacao === 'aberto') return `<div class="small" style="color:var(--vermelho)">Boleto não emitido: ${esc(r.boleto_erro || 'o Inter recusou')}</div>`;
  if (s === 'cancelado' && r.situacao === 'aberto') return `<div class="small muted">Boleto cancelado${r.boleto_cancelado_no_inter_em ? '' : ' · cancelando no Inter…'}</div>`;
  if (s !== 'ativo' && s !== 'pago') return '';
  const pdf = urlSegura(r.boleto_pdf_url);
  // Fase 4B: como foi pago, juros/multa guardados à parte e pago no Inter sem baixa automática
  const como = { PIX: ' pelo Pix do boleto', BOLETO: ' pelo código de barras' }[r.boleto_origem] || '';
  const pago = 'Boleto pago' + como + (r.boleto_pago_em ? ' em ' + data(r.boleto_pago_em) : '');
  const juros = Number(r.boleto_juros) > 0 ? ` <span class="muted">· inclui ${esc(brl(r.boleto_juros))} de juros/multa</span>` : '';
  const problema = s === 'pago' && r.boleto_problema
    ? `<div class="small" style="color:var(--vermelho)">Pago no Inter sem baixa automática: ${esc(r.boleto_problema)}. O financeiro confere.</div>` : '';
  return `${problema}<div class="small">${s === 'pago' ? esc(pago) + juros : 'Boleto vence ' + esc(data(r.boleto_vencimento))}
    <button class="btn link peq" onclick="baixarBoleto('${r.id}')" title="Baixa o PDF do boleto direto do Inter">Baixar PDF</button>
    ${pdf ? ` · <a href="${esc(pdf)}" target="_blank" rel="noopener">Ver no Drive</a>` : ''}
    ${s === 'ativo' && r.boleto_linha ? `<button class="btn link peq" onclick="copiarBoleto('${r.id}', 'linha')">Copiar linha</button>` : ''}
    ${s === 'ativo' && r.boleto_pix ? `<button class="btn link peq" onclick="copiarBoleto('${r.id}', 'pix')">Copiar Pix</button>` : ''}</div>`;
}
function botoesBoleto(r) {
  if (r.boleto_situacao === 'ativo' || r.boleto_situacao === 'emitindo')
    return `<button class="btn link peq" onclick="cancelarBoleto('${r.id}')" title="Cancela o boleto no Inter; o cliente não consegue mais pagar">Cancelar boleto</button>`;
  if (r.boleto_situacao === 'pago' || r.boleto_situacao === 'na_fila') return '';   // pago sem baixa: o financeiro resolve; na fila: já vai sair
  return `<button class="btn peq" onclick="emitirBoleto('${r.id}')">Emitir boleto</button>`;
}
// busca o PDF no Inter na hora (não depende da cópia no Drive) e salva no computador: "Pedido 8 boleto 1 de 3.pdf"
async function baixarBoleto(id) {
  let res;
  try { res = await aguarde('Buscando o PDF do boleto no Inter…', () => api('inter_boleto_pdf', { id })); } catch { return; }
  if (!res.pdf) return toast('O Inter não entregou o PDF. Tente de novo em instantes.', true);
  const bin = atob(res.pdf); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a'); a.href = url; a.download = res.nome || 'Boleto.pdf';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
async function copiarBoleto(id, qual) {
  const r = S.parcelas[id] || {};
  const t = qual === 'pix' ? r.boleto_pix : r.boleto_linha;
  if (t && await copiarTexto(t)) toast(qual === 'pix' ? 'Pix copia e cola copiado.' : 'Linha digitável copiada.');
}
function emitirBoleto(id) {
  const r = S.parcelas[id]; if (!r) return;
  const venc = r.vencimento && r.vencimento >= hoje() ? r.vencimento : hoje();
  const m = abrirModal({ titulo: 'Emitir boleto no Inter', corpo: `
    <p class="small" style="margin:0 0 10px">Boleto de <b>${brl(r.valor)}</b>${r.parcela_num ? ` (parcela ${esc(r.parcela_num)}${r.parcelas_total ? '/' + esc(r.parcelas_total) : ''})` : ''}
      no nome do cliente do pedido, com o número do pedido. Sai com código de barras e Pix, multa e juros por atraso.</p>
    <label class="campo" style="max-width:220px">Vencimento<input type="date" data-venc value="${esc(venc)}" min="${esc(hoje())}"></label>
    <p class="small muted" style="margin:8px 0 0">O PDF fica na pasta Financeiro do pedido. Se o pagamento mudar (valor, vencimento, forma) ou for excluído, o boleto é cancelado no Inter sozinho.</p>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Emitir boleto</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async () => {
    const vencimento = m.el.querySelector('[data-venc]').value;
    if (!vencimento) return toast('Escolha o vencimento.', true);
    let res;
    try { res = await aguarde('Emitindo o boleto no Inter… (leva alguns segundos)', () => api('inter_boleto_emitir', { id, vencimento })); }
    catch { recarregar(); return; }
    m.fechar(); recarregar();
    mostrarBoletoEmitido(res, id);
  };
}
function mostrarBoletoEmitido(res, id) {
  if (!res.linha) return toast('Boleto emitido. A linha digitável e o PDF aparecem no pagamento em alguns minutos.');
  const m = abrirModal({ titulo: 'Boleto emitido', corpo: `
    <p class="small" style="margin:0 0 10px">Mande ao cliente o PDF (botão "Baixar PDF") ou a linha digitável. Quando ele pagar, a baixa é feita pelo extrato do Inter.</p>
    <label class="campo">Linha digitável<input type="text" readonly value="${esc(res.linha)}" data-lin style="width:100%"></label>
    ${res.pix ? `<label class="campo" style="margin-top:8px">Pix copia e cola<input type="text" readonly value="${esc(res.pix)}" data-pix style="width:100%"></label>` : ''}`,
    rodape: `<button class="btn" data-v>Fechar</button><button class="btn" data-pdf>Baixar PDF</button>${res.pix ? '<button class="btn" data-cp>Copiar Pix</button>' : ''}<button class="btn prim" data-cl>Copiar linha</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-pdf]').onclick = () => baixarBoleto(id);
  m.el.querySelectorAll('input[readonly]').forEach(i => i.onfocus = e => e.target.select());
  m.el.querySelector('[data-cl]').onclick = async () => { if (await copiarTexto(res.linha)) toast('Linha digitável copiada.'); };
  const cp = m.el.querySelector('[data-cp]'); if (cp) cp.onclick = async () => { if (await copiarTexto(res.pix)) toast('Pix copia e cola copiado.'); };
}
async function cancelarBoleto(id) {
  if (!await confirmar('Cancelar este boleto? Ele é cancelado no Inter em até 30 minutos e o cliente não consegue mais pagar. O pagamento continua em aberto.', 'Cancelar boleto', true)) return;
  try { await api('inter_boleto_cancelar', { id }); } catch { return; }
  toast('Boleto cancelado. Ele sai do Inter em até 30 minutos.'); recarregar();
}

async function pagarComissao(id, desfazer = false) {
  if (!await confirmar(desfazer ? 'Desfazer o registro deste repasse?' : 'Confirmar que o repasse desta comissão foi feito hoje?', desfazer ? 'Desfazer' : 'Confirmar repasse')) return;
  await api('pagar_comissao', { id, desfazer }); toast(desfazer ? 'Registro desfeito.' : 'Repasse registrado.'); recarregar();
}


/* ---------- COBRANÇA DO CLIENTE (Fase 4C, D168) ----------
   No cadastro do cliente: "por pedido" (normal) ou "pedido da semana" (os boletos saem sozinhos na segunda 8h, pela faixa de valor),
   e-mails da cobrança e instruções livres. Só o financeiro altera (o banco confere); os outros só veem. */
const COB_FAIXAS_PADRAO = [{ ate: 999.99, dias: [15] }, { ate: 1999.99, dias: [15, 30] }, { ate: 2999.99, dias: [15, 30, 60] }, { ate: null, dias: [15, 30, 60, 90] }];
function textoFaixas(fx) {
  let ant = 0;
  return (fx && fx.length ? fx : COB_FAIXAS_PADRAO).map(f => {
    const txt = f.ate == null ? `acima de ${brl(ant)}` : `até ${brl(f.ate)}`; ant = f.ate;
    return `${txt}: ${f.dias.length}x (${f.dias.join('/')} dias)`;
  });
}
function blocoCobrancaCliente(box, c) {
  if (!box) return;
  const edita = pode('edita_financeiro');
  const st = { tipo: c.cobranca_tipo || 'normal', emails: c.cobranca_emails || '', instr: c.cobranca_instrucoes || '',
               faixas: (c.cobranca_faixas && c.cobranca_faixas.length ? c.cobranca_faixas : COB_FAIXAS_PADRAO).map(f => ({ ate: f.ate == null ? '' : String(f.ate), dias: f.dias.join('/') })) };
  if (!edita && st.tipo === 'normal' && !st.emails && !st.instr) return;
  const resumo = () => st.tipo === 'semanal' ? `<b>Cobrança:</b> pedido da semana ${badge('boletos na segunda 8h', 'b-azul')}` : '<b>Cobrança:</b> <span class="muted">por pedido</span>';
  const leitura = () => `<div class="small">${st.tipo === 'semanal'
      ? `<div>Os pedidos da semana (segunda a domingo) são fechados na segunda às 8h: o sistema emite os boletos pela faixa de valor, contando os dias a partir da sexta.</div><ul style="margin:6px 0">${textoFaixas(c.cobranca_faixas).map(t => `<li>${esc(t)}</li>`).join('')}</ul>`
      : '<div>Cada pedido tem a própria forma de pagamento.</div>'}
    ${st.emails ? `<div style="margin-top:4px"><span class="muted">E-mails da cobrança:</span> ${esc(st.emails)}</div>` : ''}
    ${st.instr ? `<div style="margin-top:4px"><span class="muted">Instruções:</span> ${esc(st.instr)}</div>` : ''}</div>`;
  const linhaFaixa = (f, k, ultima) => `<div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap">
      <span class="small" style="min-width:60px">${ultima ? (k ? 'Acima disso' : 'Qualquer valor') : 'Até R$'}</span>
      ${ultima ? '' : `<input type="number" step="0.01" min="0.01" value="${esc(f.ate)}" data-fx="${k}" data-fc="ate" style="max-width:120px;text-align:right">`}
      <span class="small muted">vencimentos (dias depois da sexta)</span>
      <input type="text" value="${esc(f.dias)}" data-fx="${k}" data-fc="dias" placeholder="15/30" style="max-width:140px">
      ${ultima ? '' : `<button type="button" class="btn link peq" data-fx-rm="${k}">Remover</button>`}</div>`;
  const edicao = () => `
    <label class="campo" style="max-width:360px">Como cobrar<select data-cob-tipo>
      <option value="normal" ${st.tipo === 'normal' ? 'selected' : ''}>Por pedido (normal)</option>
      <option value="semanal" ${st.tipo === 'semanal' ? 'selected' : ''}>Pedido da semana (boletos na segunda 8h)</option></select></label>
    ${st.tipo === 'semanal' ? `<div class="small muted" style="margin-top:8px">Os pedidos de segunda a domingo são fechados na segunda às 8h. A faixa é escolhida pela soma dos pedidos da semana; os dias contam a partir da sexta (último dia útil da semana).</div>
      <div data-cob-faixas>${st.faixas.map((f, k) => linhaFaixa(f, k, k === st.faixas.length - 1)).join('')}</div>
      <button type="button" class="btn link peq" data-fx-add style="margin-top:6px">Adicionar faixa</button>` : ''}
    <label class="campo" style="margin-top:10px">E-mails da cobrança <span class="muted small">(separados por vírgula)</span><input type="text" data-cob-emails value="${esc(st.emails)}" placeholder="financeiro@cliente.com.br"></label>
    <label class="campo" style="margin-top:8px">Instruções de cobrança <span class="muted small">(uso interno)</span><textarea data-cob-instr maxlength="1000">${esc(st.instr)}</textarea></label>
    <div style="margin-top:10px"><button type="button" class="btn prim peq" data-cob-salvar>Salvar cobrança</button></div>`;
  const desenhar = () => {
    box.innerHTML = blocoExp('cli-cob-' + c.id, resumo(), `<div data-cob-corpo>${edita ? edicao() : leitura()}</div>`, st.tipo === 'semanal');
    if (edita) ligar();
  };
  const ler = () => {
    st.emails = box.querySelector('[data-cob-emails]').value; st.instr = box.querySelector('[data-cob-instr]').value;
    box.querySelectorAll('[data-fx]').forEach(i => { st.faixas[i.dataset.fx][i.dataset.fc] = i.value; });
  };
  const ligar = () => {
    box.querySelector('[data-cob-tipo]').onchange = e => { ler(); st.tipo = e.target.value; desenhar(); };
    const add = box.querySelector('[data-fx-add]');
    if (add) add.onclick = () => { ler(); if (st.faixas.length >= 10) return toast('No máximo 10 faixas.', true); st.faixas.splice(st.faixas.length - 1, 0, { ate: '', dias: '15' }); desenhar(); };
    box.querySelectorAll('[data-fx-rm]').forEach(b => b.onclick = () => { ler(); st.faixas.splice(Number(b.dataset.fxRm), 1); desenhar(); });
    box.querySelector('[data-cob-salvar]').onclick = async () => {
      ler();
      const faixas = st.tipo === 'semanal' ? st.faixas.map((f, k) => ({ ate: k === st.faixas.length - 1 ? null : Number(f.ate),
        dias: String(f.dias).split(/[^\d]+/).filter(Boolean).map(Number) })) : null;
      let r; try { r = await api('salvar_cobranca_cliente', { id: c.id, cobranca_tipo: st.tipo, cobranca_faixas: faixas, cobranca_emails: st.emails, cobranca_instrucoes: st.instr }); } catch { return; }
      c.cobranca_tipo = st.tipo; c.cobranca_faixas = r.cobranca_faixas; c.cobranca_instrucoes = st.instr.trim() || null;
      c.cobranca_emails = st.emails.split(/[,;\s]+/).filter(Boolean).map(e => e.toLowerCase()).join(', ') || null;
      st.emails = c.cobranca_emails || '';
      if (r.cobranca_faixas) st.faixas = r.cobranca_faixas.map(f => ({ ate: f.ate == null ? '' : String(f.ate), dias: f.dias.join('/') }));
      toast('Cobrança salva.'); desenhar();
    };
  };
  desenhar();
}

/* ---------- FECHAR A SEMANA (Fase 4C, Parte 2) ----------
   Prévia dos boletos do pedido da semana (quem vê o financeiro) e "Fechar a semana" (só o financeiro).
   Fechar cria as parcelas e põe os boletos na fila do Inter (o n8n emite um a cada 2 min). Sozinho: toda segunda 8h. */
async function previaSemana(pedidoId) {
  let r; try { r = await api('buscar_cobranca_semana', { pedido_id: pedidoId }); } catch { return; }
  const bols = r.boletos || [], peds = r.pedidos || [], falta = r.falta || [], varios = peds.length > 1;
  const faixa = r.faixa || {}, n = bols.length;
  const linhas = bols.map(b => `<tr><td>${n > 1 ? esc(b.n + '/' + n) : 'Único'}</td><td>${data(b.vencimento)} <span class="small muted">(${esc(b.dias)} dias)</span></td>
      <td class="dir num"><b>${brl(b.valor)}</b>${varios ? `<div class="small muted">${b.partes.map(x => `#${esc(x.numero)} ${brl(x.valor)}`).join(' · ')}</div>` : ''}</td></tr>`).join('');
  const m = abrirModal({ titulo: `Boletos da semana de ${data(r.semana_inicio)} a ${data(r.semana_fim)}`, largo: true, corpo: `
    <p class="small" style="margin:0 0 10px">${esc(r.cliente)} · ${varios ? `pedidos ${peds.map(x => '#' + esc(x.numero)).join(', ')}` : `pedido #${esc((peds[0] || {}).numero || '')}`}
      · total <b>${brl(r.soma)}</b> → <b>${n}x</b> ${faixa.ate != null ? `(faixa até ${brl(faixa.ate)})` : '(última faixa)'}. Os dias contam a partir da sexta, ${data(r.sexta)}.</p>
    ${n ? `<div class="tabela-wrap"><table><thead><tr><th>Boleto</th><th>Vencimento</th><th class="dir">Valor</th></tr></thead><tbody>${linhas}</tbody></table></div>` : '<p class="small muted">Nenhum pedido da semana com valor para cobrar.</p>'}
    ${falta.length ? `<div class="alerta erro" style="margin-top:10px">Para emitir, complete o cadastro do cliente. Falta: ${esc(falta.join(', '))}.</div>` : ''}
    <div class="small muted" style="margin-top:10px">${r.emails ? `E-mail da cobrança: ${esc(r.emails)} (o envio entra numa próxima etapa).` : 'Sem e-mail de cobrança no cadastro.'}
      Sem ninguém clicar, a semana fecha sozinha na segunda às 8h.</div>`,
    rodape: `<button class="btn" data-v>Fechar janela</button>${r.pode_fechar ? `<button class="btn escuro" data-f ${!n || falta.length ? 'disabled' : ''}>Fechar a semana e emitir</button>` : ''}` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  const bt = m.el.querySelector('[data-f]');
  if (bt) bt.onclick = async () => {
    if (!await confirmar(`Fechar a semana agora? Serão criados ${n} boleto${n > 1 ? 's' : ''} de verdade no Inter (total ${brl(r.soma)}). Depois disso, ${varios ? 'esses pedidos não aceitam' : 'o pedido não aceita'} item novo nem mudança de valor.`, 'Fechar e emitir', true)) return;
    bt.disabled = true;
    try { await api('cobranca_fechar_semana', { pedido_id: pedidoId }); } catch { bt.disabled = false; return; }
    m.fechar(); toast('Semana fechada. Os boletos saem no Inter em alguns minutos (um a cada 2 minutos).'); recarregar();
  };
}

/* ---------- COBRANÇA (Módulo 6, fase Cobrança, Parte 1) ----------
   Parcelas em aberto por etapa (em andamento, atrasados, vencidos, cobrança manual), por pedido ou por cliente.
   A etapa é calculada no banco (fn_cobranca_parcelas; limites em config_sistema). A Fátima registra contatos e promessas:
   promessa no prazo volta a parcela uma etapa; promessa quebrada leva para a cobrança manual. */
const CANAIS_COB = { telefone: 'Telefone', whatsapp: 'WhatsApp', email: 'E-mail', pessoalmente: 'Pessoalmente', outro: 'Outro' };
const BOLETO_COB = { pagavel: ['Boleto ainda pode ser pago', 'b-cinza'], expirado: ['Boleto não pode mais ser pago', 'b-vermelho'],
                     sem_boleto: ['Sem boleto emitido', 'b-ambar'], emitindo: ['Boleto sendo emitido', 'b-azul'] };
const ETAPAS_COB = [['andamento', 'Pagamentos em andamento'], ['atrasado', 'Pagamentos atrasados'], ['vencido', 'Pagamentos vencidos'], ['manual', 'Cobrança manual']];
const diasAtraso = n => { n = Number(n);
  return n > 0 ? `${n} dia${n === 1 ? '' : 's'} de atraso` : n === 0 ? 'vence hoje' : `vence em ${-n} dia${n === -1 ? '' : 's'}`; };
const badgePrazo = n => badge(diasAtraso(n), Number(n) > 2 ? 'b-vermelho' : Number(n) >= 0 ? 'b-ambar' : 'b-cinza');
const badgePromessa = (d, estado) => !d ? '' : estado === 'ativa' ? badge('Prometeu pagar até ' + data(d), 'b-verde') : badge('Promessa vencida em ' + data(d), 'b-ambar');
const textoAviso = a => !a ? '' : `<br><span class="small muted">Aviso por e-mail: ${a.marco < 0 ? (-a.marco) + ' dia' + (a.marco === -1 ? '' : 's') + ' antes do vencimento' : a.marco === 0 ? 'no vencimento' : a.marco + ' dia' + (a.marco === 1 ? '' : 's') + ' depois do vencimento'} · ${esc(dataHora(a.em))}${a.teste ? ' (teste)' : ''}</span>`;
function textoAnotacao(n) {
  if (!n) return '';
  const o = n.tipo === 'promessa' ? `Prometeu pagar até ${data(n.promessa_data)}${n.texto ? ' · ' + n.texto : ''}` : (n.canal ? CANAIS_COB[n.canal] + ': ' : '') + (n.texto || '');
  return `${esc(o)} <span class="muted">(${esc(dataHora(n.em))}${n.por ? ', ' + esc(n.por) : ''})</span>`;
}
rota('cobranca', async (_p, el) => {
  if (!pode('ve_cobranca')) throw new Error('Seu perfil não acessa a cobrança.');
  definirTopoEm(el, 'Cobrança', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  // etapa vazia = o banco abre na mais urgente que tiver algo; depois fica a que a pessoa escolheu
  if (S.cache.filtroCob && 'filtro' in S.cache.filtroCob) S.cache.filtroCob = null;   // filtro antigo (antes das etapas)
  const f = S.cache.filtroCob || (S.cache.filtroCob = { visao: 'pedido', etapa: null, busca: '' });
  const r = await api('cobranca_painel', { ...f, limite: limLista('cob') });
  f.etapa = r.etapa;
  const rs = r.resumo, itens = r.itens, porCliente = r.visao === 'cliente', edita = pode('edita_financeiro');
  const mapa = S.cache.cobItens = {};
  const visoes = [['pedido', 'Por pedido'], ['cliente', 'Por cliente']];
  const abrir = itens.length === 1 || (f.busca && itens.length <= 3);
  // promessa só faz sentido quando já há parcela vencida (a linha pode estar em "andamento" por causa de uma promessa)
  const botoes = (k, x) => edita ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="btn peq" data-cob="contato" data-k="${k}">Registrar contato</button>
      ${Number(x.dias_atraso) > 0 ? `<button class="btn peq" data-cob="promessa" data-k="${k}">Prometeu pagar até…</button>` : ''}
      <button class="btn link peq" data-cob="notas" data-k="${k}">Ver anotações</button></div>`
    : `<div style="margin-top:10px"><button class="btn link peq" data-cob="notas" data-k="${k}">Ver anotações</button></div>`;
  const ultima = x => x.ultima ? `<p class="small" style="margin:10px 0 0">Última anotação: ${textoAnotacao(x.ultima)}</p>` : '<p class="small muted" style="margin:10px 0 0">Nenhuma anotação de cobrança.</p>';
  const blocoPedido = x => {
    const k = 'p' + x.pedido_id; mapa[k] = x;
    const resumo = `<b>#${esc(x.pedido_numero)}</b> · ${esc(x.cliente_nome)} · <b class="num">${brl(x.valor)}</b> ${badgePrazo(x.dias_atraso)}
      ${badgePromessa(x.promessa_data, x.promessa_estado)} ${x.boleto_expirado ? badge('Boleto não pode mais ser pago', 'b-vermelho') : ''}`;
    const corpo = `
      <div class="tabela-wrap"><table><thead><tr><th>Parcela</th><th>Vencimento</th><th>Prazo</th><th>Forma</th><th class="dir">Valor</th></tr></thead>
        <tbody>${x.parcelas.map(p => `<tr>
          <td>${p.parcela ? esc(p.parcela + (p.de ? '/' + p.de : '')) : 'Única'}</td>
          <td class="num">${data(p.vencimento)}</td>
          <td>${esc(diasAtraso(p.dias_atraso))}</td>
          <td>${esc(FORMAS[p.forma] || p.forma || '—')}${p.boleto_estado ? ' ' + badge(...BOLETO_COB[p.boleto_estado]) : ''}${textoAviso(p.aviso)}</td>
          <td class="dir num">${brl(p.valor)}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted" style="margin:8px 0 0">Vendedor: ${esc(x.vendedor_nome || '—')} · <a href="#/pedido/${esc(x.pedido_id)}">Abrir o pedido</a></p>
      ${ultima(x)}${botoes(k, x)}`;
    return blocoExp('cob-' + k, resumo, corpo, abrir);
  };
  const blocoCliente = x => {
    const k = 'c' + x.cliente_id; mapa[k] = x;
    const prom = x.promessa_ate ? badge('Prometeu pagar até ' + data(x.promessa_ate), 'b-verde')
      : x.promessa_vencida ? badge('Promessa vencida', 'b-ambar') : '';
    const resumo = `<b>${esc(x.cliente_nome)}</b> · <b class="num">${brl(x.valor)}</b> · ${esc(x.n_pedidos)} pedido${Number(x.n_pedidos) === 1 ? '' : 's'}
      ${badgePrazo(x.dias_atraso)} ${prom} ${x.boleto_expirado ? badge('Boleto não pode mais ser pago', 'b-vermelho') : ''}`;
    const corpo = `
      <div class="tabela-wrap"><table><thead><tr><th>Pedido</th><th>Prazo</th><th>Promessa</th><th class="dir">Valor</th></tr></thead>
        <tbody>${x.pedidos.map(p => `<tr>
          <td><a href="#/pedido/${esc(p.pedido_id)}"><b>#${esc(p.numero)}</b></a></td>
          <td>${esc(diasAtraso(p.dias_atraso))}</td>
          <td>${badgePromessa(p.promessa_data, p.promessa_estado) || '<span class="muted">—</span>'}</td>
          <td class="dir num">${brl(p.valor)}</td></tr>`).join('')}</tbody></table></div>
      ${ultima(x)}${botoes(k, x)}`;
    return blocoExp('cob-' + k, resumo, corpo, abrir);
  };
  const vazio = { andamento: 'Nenhuma parcela em aberto para vencer.', atrasado: 'Nenhum pagamento atrasado.',
                  vencido: 'Nenhum pagamento vencido.', manual: 'Nada em cobrança manual.' };
  el.innerHTML = `
    <div class="grade g4">${ETAPAS_COB.map(([k, n]) => { const e = rs[k] || {}, at = f.etapa === k;
      return `<button type="button" class="cartao-num ${k === 'manual' && Number(e.parcelas) ? 'alerta-num' : ''}" data-e="${k}" aria-pressed="${at}"
        style="text-align:left;cursor:pointer;font:inherit;${at ? 'border-color:var(--grafite);box-shadow:inset 0 0 0 1px var(--grafite)' : ''}">
        <span class="n num">${brl(e.valor)}</span><span class="small" style="display:block;font-weight:${at ? 600 : 400}">${n}</span>
        <span class="muted small">${esc(e.pedidos || 0)} pedido(s)</span></button>`; }).join('')}
    </div>
    <div class="painel filtros" style="margin-top:16px">
      <h3 style="margin:0 0 10px">${esc((ETAPAS_COB.find(([k]) => k === f.etapa) || [])[1] || '')}</h3>
      <div class="chips" style="margin-bottom:12px">${visoes.map(([k, n]) => `<button class="chip ${f.visao === k ? 'ativo' : ''}" data-v="${k}">${n}</button>`).join('')}</div>
      <label class="campo" style="margin-bottom:8px">Buscar<input type="search" id="cob-busca" value="${esc(f.busca)}" placeholder="Pedido ou cliente"></label>
      ${blocoExp('cob-como', 'Como funciona', `<p class="small muted" style="margin:0">Cada parcela em aberto fica numa etapa:
        <b>em andamento</b> (ainda não venceu), <b>atrasados</b> (até 2 dias depois do vencimento), <b>vencidos</b> (3 a 8 dias) e
        <b>cobrança manual</b> (9 dias ou mais, cobrada pessoalmente). O <b>boleto</b> conta pelo vencimento dele; o resto
        (Pix, cartão, restante, sinal, "Outros") só entra <b>depois da entrega</b> e vence no dia em que o pedido foi entregue. Quem cobra registra cada contato e a <b>promessa de pagamento</b>:
        com a promessa no prazo, a parcela volta uma etapa e mostra "Prometeu pagar até"; se a data passar sem pagamento, vai para a cobrança manual.
        A promessa vale para o pedido ou para todos os pedidos do cliente (só as parcelas já vencidas). Quando o pagamento entra, a parcela sai daqui sozinha.</p>`, false, 'leve')}
      ${!itens.length ? `<div class="vazio">${f.busca ? 'Nada encontrado com esta busca.' : vazio[f.etapa]}</div>`
        : `<div class="lista-exp" style="margin-top:8px">${itens.map(porCliente ? blocoCliente : blocoPedido).join('')}</div>`}
      ${rodapeLista('cob', itens.length, r.total, porCliente ? 'cliente(s)' : 'pedido(s)', `Total: ${brl(r.valor_total)}`)}
    </div>`;
  ligarMais(el, 'cob', recarregar);
  const filtrar = () => { zerarLista('cob'); recarregar(); };
  $$('[data-v]', el).forEach(b => b.onclick = () => { f.visao = b.dataset.v; filtrar(); });
  $$('[data-e]', el).forEach(b => b.onclick = () => { f.etapa = b.dataset.e; filtrar(); });
  let t; $('#cob-busca', el).oninput = e => { f.busca = e.target.value; clearTimeout(t); t = setTimeout(filtrar, 450); };
  $$('[data-cob]', el).forEach(b => b.onclick = () => {
    const x = mapa[b.dataset.k]; if (!x) return;
    if (b.dataset.cob === 'notas') return anotacoesCobranca(x);
    modalAnotacaoCobranca(x, b.dataset.cob);
  });
});
// pedidos que a anotação pode cobrir (linha de pedido: só ele; linha de cliente: os pedidos em atraso dele)
const pedidosCob = x => x.pedidos ? x.pedidos.map(p => ({ id: p.pedido_id, numero: p.numero })) : [{ id: x.pedido_id, numero: x.pedido_numero }];
function modalAnotacaoCobranca(x, tipo) {
  const prom = tipo === 'promessa', peds = pedidosCob(x), doPedido = !x.pedidos;
  const opcoesAlc = (doPedido ? `<option value="${esc(peds[0].id)}">Só o pedido #${esc(peds[0].numero)}</option>` : '')
    + `<option value="">Todos os pedidos do cliente</option>`
    + (doPedido ? '' : peds.map(p => `<option value="${esc(p.id)}">Só o pedido #${esc(p.numero)}</option>`).join(''));
  const m = abrirModal({ titulo: (prom ? 'Promessa de pagamento · ' : 'Contato de cobrança · ') + x.cliente_nome, corpo: `
    <label class="campo">Vale para<select id="ca-alc">${opcoesAlc}</select></label>
    ${prom ? `<label class="campo" style="max-width:220px">Prometeu pagar até *<input type="date" id="ca-data" min="${hoje()}" max="${somaDias(hoje(), 60)}"></label>
      <p class="small muted" style="margin:0 0 10px">Até esta data, os avisos automáticos de cobrança ficam parados. Uma promessa nova substitui a anterior.</p>`
    : `<label class="campo" style="max-width:220px">Como foi o contato<select id="ca-canal">${Object.entries(CANAIS_COB).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>`}
    <label class="campo">${prom ? 'Observação' : 'O que foi conversado *'}<textarea id="ca-texto" maxlength="500" placeholder="${prom ? 'Ex.: vai pagar por Pix' : 'Ex.: não atendeu; mandei mensagem no WhatsApp'}"></textarea></label>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async e => {
    const d = { cliente_id: x.cliente_id, pedido_id: $('#ca-alc', m.el).value || null, tipo, texto: $('#ca-texto', m.el).value.trim() };
    if (prom) { d.promessa_data = $('#ca-data', m.el).value; if (!d.promessa_data) return toast('Informe até quando o cliente prometeu pagar.', true); }
    else { d.canal = $('#ca-canal', m.el).value; if (!d.texto) return toast('Escreva o que foi conversado.', true); }
    try { await ocupado(e.currentTarget, () => api('cobranca_registrar', d)); } catch { return; }
    m.fechar(); toast(prom ? 'Promessa registrada.' : 'Contato registrado.'); recarregar();
  };
}
async function anotacoesCobranca(x) {
  const d = { cliente_id: x.cliente_id }; if (!x.pedidos) d.pedido_id = x.pedido_id;
  let r; try { r = await api('cobranca_anotacoes', d); } catch { return; }
  const lista = r.anotacoes || [], edita = pode('edita_financeiro');
  const m = abrirModal({ titulo: 'Anotações de cobrança · ' + x.cliente_nome, largo: true, corpo: !lista.length
    ? '<div class="vazio">Nenhuma anotação ainda.</div>'
    : `<div class="lista-exp">${lista.map(n => `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:8px 0">
        <div class="small">${n.tipo === 'promessa' ? badge('Promessa', 'b-verde') : badge('Contato', 'b-cinza')}
          ${n.pedido_numero ? `<b>#${esc(n.pedido_numero)}</b> · ` : '<span class="muted">Todos os pedidos</span> · '}${textoAnotacao(n)}</div>
        ${edita ? `<button class="btn link peq" data-des="${esc(n.id)}">Desfazer</button>` : ''}</div>`).join('')}</div>
      ${r.total > lista.length ? `<p class="small muted" style="margin:8px 0 0">Mostrando as ${lista.length} mais recentes de ${esc(r.total)}.</p>` : ''}`,
    rodape: `<button class="btn" data-v>Fechar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelectorAll('[data-des]').forEach(b => b.onclick = async () => {
    if (!await confirmar('Desfazer esta anotação? Ela some da cobrança (fica guardada no sistema). Se for uma promessa, os avisos automáticos voltam a valer.', 'Desfazer', true)) return;
    try { await api('cobranca_desfazer', { id: b.dataset.des }); } catch { return; }
    m.fechar(); toast('Anotação desfeita.'); recarregar();
  });
}
