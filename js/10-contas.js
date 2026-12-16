/* ---------- RESULTADO E PLANO DE CONTAS (Módulo 6, plano de contas; saiu do 07-financeiro.js em 01/12) ----------
   A classificação do extrato é feita no banco na hora da leitura: à mão > regra (CPF/CNPJ ou nome) > automático.
   Etapa 2: conta corrente por fornecedor (aba "Fornecedores").
   Só quem edita o financeiro (Diretor, Administrador, Financeiro). */
const GRUPOS_CONTA = [
  ['receita', 'Receitas'], ['deducao', 'Deduções da venda'],
  ['custo_direto_variavel', 'Custos diretos variáveis'], ['custo_indireto_variavel', 'Custos indiretos variáveis'],
  ['custo_direto_fixo', 'Custos diretos fixos'], ['custo_indireto_fixo', 'Custos indiretos fixos'],
  ['despesa_operacional', 'Despesas operacionais'], ['despesa_nao_operacional', 'Despesas não operacionais'],
  ['despesa_financeira', 'Despesas financeiras'], ['fora_resultado', 'Fora do resultado (só caixa)']];
const NOME_GRUPO = Object.fromEntries(GRUPOS_CONTA);
const NATUREZA_CONTA = { entrada: 'Entrada', saida: 'Saída', ambos: 'Entrada e saída' };
const ORIGEM_CLASSIF = { manual: 'à mão', conta_pagar: 'conta a pagar', regra: 'regra', padrao: 'automático' };
const nomeConta = id => { const c = (S.plano?.contas || []).find(x => x.id === Number(id)); return c ? `${c.codigo} · ${c.nome}` : '—'; };
const nomeCentro = id => ((S.plano?.centros || []).find(x => x.id === Number(id)) || {}).nome || '';
const optsContas = (sel, natureza) => GRUPOS_CONTA.map(([g, n]) => {
  const cs = S.plano.contas.filter(c => c.grupo === g && (c.ativo || c.id === Number(sel)) && (!natureza || c.natureza === 'ambos' || c.natureza === natureza));
  return cs.length ? `<optgroup label="${esc(n)}">${cs.map(c => `<option value="${c.id}" ${c.id === Number(sel) ? 'selected' : ''}>${esc(c.codigo + ' · ' + c.nome)}</option>`).join('')}</optgroup>` : '';
}).join('');
// entrada: contas de entrada + "Estorno de despesa" (dinheiro de um gasto que voltou fica na conta do gasto)
const optsEntrada = sel => optsContas(sel, 'entrada') + `<optgroup label="Estorno de despesa (devolve um gasto)">${
  S.plano.contas.filter(c => c.natureza === 'saida' && (c.ativo || c.id === Number(sel)))
    .map(c => `<option value="${c.id}" ${c.id === Number(sel) ? 'selected' : ''}>${esc(c.codigo + ' · ' + c.nome)} (estorno)</option>`).join('')}</optgroup>`;
const eEstorno = m => m.operacao === 'C' && ((S.plano?.contas || []).find(c => c.id === Number(m.conta_id)) || {}).natureza === 'saida';
// Conta do plano com busca (Parte 1C, 02/12): caixa de texto que completa "47 · Contador" (digitar o número ou parte do nome).
// listaContasBusca(natureza, comEstorno) → [{id, rot}]; campoContaBusca(id, sel, lista, rotulo) → HTML;
// valorContaBusca(input) → id da conta, '' (vazio) ou null (texto que não é conta da lista).
const rotuloConta = c => `${c.codigo} · ${c.nome}`;
function listaContasBusca(natureza, comEstorno, sel) {
  const vale = c => (c.ativo || c.id === Number(sel)) && (!natureza || c.natureza === 'ambos' || c.natureza === natureza);
  const l = S.plano.contas.filter(vale).sort((a, b) => a.codigo - b.codigo).map(c => ({ id: c.id, rot: rotuloConta(c), grupo: NOME_GRUPO[c.grupo] || '' }));
  if (comEstorno) S.plano.contas.filter(c => c.natureza === 'saida' && (c.ativo || c.id === Number(sel))).sort((a, b) => a.codigo - b.codigo)
    .forEach(c => l.push({ id: c.id, rot: rotuloConta(c) + ' (estorno)', grupo: 'Estorno de despesa' }));
  return l;
}
const opcoesContaBusca = lista => lista.map(x => `<option value="${esc(x.rot)}" label="${esc(x.grupo)}"></option>`).join('');
function campoContaBusca(id, sel, lista, rotulo = 'Conta do plano') {
  const atual = sel ? lista.find(x => String(x.id) === String(sel)) : null;
  return `<label class="campo" style="flex:2">${esc(rotulo)}<input type="text" id="${id}" list="${id}-l" autocomplete="off" value="${esc(atual ? atual.rot : '')}" placeholder="Digite o número ou parte do nome">
    <datalist id="${id}-l">${opcoesContaBusca(lista)}</datalist></label>`;
}
// guarda a lista no campo (chamar depois de pôr o HTML na tela) e troca a lista quando preciso
function prepararContaBusca(input, lista) {
  input._lista = lista;
  const dl = document.getElementById(input.getAttribute('list')); if (dl) dl.innerHTML = opcoesContaBusca(lista);
  input.onchange = () => { const id = valorContaBusca(input), x = id && input._lista.find(y => String(y.id) === id); if (x) input.value = x.rot; };
}
function valorContaBusca(input) {
  const lista = input._lista || [], t = input.value.trim();
  if (!t) return '';
  const exata = lista.find(x => x.rot === t); if (exata) return String(exata.id);
  const n = fn => String(fn).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const cod = t.match(/^(\d+)\s*$/);
  const achou = cod ? lista.filter(x => x.rot.startsWith(cod[1] + ' ·')) : lista.filter(x => n(x.rot).includes(n(t)));
  return achou.length === 1 ? String(achou[0].id) : null;
}
const optsCentros = (sel, vazio) => `<option value="">${esc(vazio)}</option>` + S.plano.centros.filter(c => c.ativo || c.id === Number(sel))
  .map(c => `<option value="${c.id}" ${c.id === Number(sel) ? 'selected' : ''}>${esc(c.nome)}</option>`).join('');
const valorRes = v => { const n = Number(v) || 0; return `<span class="num" style="white-space:nowrap;color:var(${n < 0 ? '--vermelho' : n > 0 ? '--verde' : '--texto-3'})">${n < 0 ? '− ' : ''}${brl(Math.abs(n))}</span>`; };

// abre o Resultado numa aba; a tela guardada precisa ser refeita
function abrirResultado(aba) {
  S.cache.filtroRes = { ...(S.cache.filtroRes || { mes: hoje().slice(0, 7), modo: 'caixa' }), aba };
  const v = VISTAS.get('resultado'); if (v) v.sujo = true;
}
function trocarAbaResultado(aba) { abrirResultado(aba); recarregar(); }
rota('resultado', async (_p, el) => {
  if (!pode('edita_financeiro')) throw new Error('Seu perfil não acessa o resultado.');
  const f = S.cache.filtroRes || (S.cache.filtroRes = { aba: 'resultado', mes: hoje().slice(0, 7), modo: 'caixa' });
  const config = ['contas', 'regras'].includes(f.aba);
  definirTopoEm(el, config ? 'Configurar contas' : 'Resultado', config
    ? `<button class="btn" onclick="trocarAbaResultado('resultado')">Voltar</button>` : `<button class="btn" onclick="trocarAbaResultado('contas')">Configurar</button>`);
  S.plano = await api('plano_contas');
  const abas = config ? [['contas', 'Plano de contas'], ['regras', 'Regras']] : [['resultado', 'Resultado'], ['fluxo', 'Fluxo de caixa'], ...(ehDiretor() ? [['lucro', 'Lucro por pedido']] : [])];
  if (!abas.some(([k]) => k === f.aba)) f.aba = 'resultado';
  const chips = `<div class="chips" style="margin-bottom:12px">${abas.map(([k, n]) => `<button class="chip ${f.aba === k ? 'ativo' : ''}" data-aba-res="${k}">${n}</button>`).join('')}</div>`;
  if (f.aba === 'fluxo') await fluxoCaixa(el, chips);
  else if (f.aba === 'lucro') await lucroPedidos(el, chips);
  else if (f.aba === 'contas') planoContasTela(el, chips);
  else if (f.aba === 'regras') regrasTela(el, chips);
  else await resultadoMes(el, chips, f);
  $$('[data-aba-res]', el).forEach(b => b.onclick = () => trocarAbaResultado(b.dataset.abaRes));
});

// aba "Resultado do mês": por caixa (o que entrou e saiu no Inter no mês) ou por competência (DRE, D212–D215), com CV%, DF% e margem
// quatro linhas que abrem: Entrou, Custos das vendas, Despesas da empresa, Pessoais e outras (D320)
const LINHAS_RES = [['entrou', 'Entrou', ['receita']], ['custos', 'Custos das vendas', ['deducao', 'custo_direto_variavel', 'custo_indireto_variavel']],
  ['despesas', 'Despesas da empresa', ['custo_direto_fixo', 'custo_indireto_fixo', 'despesa_operacional', 'despesa_financeira']],
  ['outras', 'Despesas pessoais e outras', ['despesa_nao_operacional']]];
async function resultadoMes(el, chips, f) {
  const comp = f.modo === 'competencia';
  const r = await api(comp ? 'resultado_competencia' : 'resultado_mes', { mes: f.mes });
  const pend = r.a_classificar || {}, vendas = Number(r.vendas) || 0;
  const linha = ([k, nome, grupos], fora) => {
    const cs = r.contas.filter(c => grupos.includes(c.grupo)); if (!cs.length) return '';
    const v = grupos.reduce((s, g) => s + (Number(r.grupos[g]) || 0), 0), pct = !fora && k !== 'entrou' && vendas > 0 ? Math.round(Math.abs(v) / vendas * 100) : null;
    return blocoExp('res-' + k, `<span style="display:inline-flex;justify-content:space-between;gap:12px;width:calc(100% - 28px);vertical-align:middle"><span>${nome}${pct !== null ? ` <span class="small muted">${pct}% das vendas</span>` : ''}</span>${valorRes(v)}</span>`,
      `<table><tbody>${cs.map(c => `<tr><td>${esc(c.nome)}</td><td class="dir">${valorRes(c.total)}</td>
        <td class="dir" style="width:60px">${Number(c.qtd) && !comp ? `<button class="btn link peq" data-ver-conta="${esc(c.id)}">Ver</button>` : ''}</td></tr>`).join('')}</tbody></table>`, false);
  };
  el.innerHTML = `
    <div class="painel filtros">${chips}
      <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:12px">
        <label class="campo" style="max-width:220px;margin:0">Mês<input type="month" id="res-mes" value="${esc(f.mes)}"></label>
        <button class="btn link peq" id="res-modo" title="${comp ? 'Cada valor no dia em que entrou ou saiu do Inter' : 'Cada venda e cada custo no mês do pedido'}">${comp ? 'Ver o que entrou e saiu no mês' : 'Ver pelas vendas do mês'}</button></div>
      ${comp ? '<p class="small muted" style="margin:0 0 10px">Pelas vendas do mês, mesmo que o dinheiro ainda não tenha entrado.</p>' + avisosCompetencia(r) : ''}
      ${Number(pend.qtd) ? `<div class="alerta" style="margin-bottom:12px">${esc(pend.qtd)} ${Number(pend.qtd) === 1 ? 'movimento' : 'movimentos'} sem classificação (${brl(pend.valor)}). <button class="btn link peq" id="res-ir-fila">Classificar</button></div>` : ''}
      ${!r.contas.length ? '<div class="vazio">Nenhum movimento neste mês.</div>' : `<div class="lista-exp">${LINHAS_RES.map(l => linha(l)).join('')}</div>
      <div style="display:flex;justify-content:space-between;padding:14px 4px;border-top:2px solid var(--linha);font-size:18px"><b>${Number(r.resultado) < 0 ? 'Faltou' : 'Sobrou'}</b><b>${valorRes(r.resultado)}</b></div>
      <div class="lista-exp">${linha(['fora', 'Fora do resultado <span class="small muted">aplicações, empréstimos, transferências</span>', ['fora_resultado']], true)}</div>`}
      ${comp ? '' : blocoCielo(r.cielo || {})}
    </div>`;
  const [a, mm] = f.mes.split('-').map(Number), periodo = { de: f.mes + '-01', ate: `${f.mes}-${String(new Date(a, mm, 0).getDate()).padStart(2, '0')}` };
  $('#res-mes', el).onchange = e => { if (e.target.value) { f.mes = e.target.value; recarregar(); } };
  $('#res-modo', el).onclick = () => { f.modo = comp ? 'caixa' : 'competencia'; recarregar(); };
  const ir = $('#res-ir-fila', el); if (ir) ir.onclick = () => abrirExtrato({ ...periodo, sem_conta: true });
  $$('[data-ver-conta]', el).forEach(b => b.onclick = () => abrirExtrato({ ...periodo, conta_id: b.dataset.verConta }));
}

// avisos do DRE por competência (D215): prévia / antes do início, DAS ainda não pago, itens sem custo
function avisosCompetencia(r) {
  const sc = r.sem_custo || {}, mm = v => String(v || '').slice(5, 7) + '/' + String(v || '').slice(0, 4);
  const av = [];
  if (r.antes_inicio) av.push(`<div class="alerta" style="margin-bottom:12px">Os pedidos de ${esc(mm(r.mes))} estão no Imprima Store: o sistema começou a valer em ${esc(mm(r.inicio))}. A receita e os custos deste mês ficam incompletos.</div>`);
  else if (r.previa) av.push('<div class="alerta" style="margin-bottom:12px">Prévia: o mês de início do uso real ainda não foi escolhido. Os meses em que os pedidos ainda estavam no Imprima Store aparecem com receita baixa.</div>');
  if (!r.das_pago) av.push(`<div class="alerta" style="margin-bottom:12px">DAS de ${esc(mm(r.mes))} ainda não pago: o imposto entra quando for pago, no mês seguinte.</div>`);
  if (Number(sc.qtd)) av.push(blocoExp('res-sem-custo', `${esc(sc.qtd)} item(ns) sem custo (${brl(sc.valor)} de venda): o custo do fornecedor está incompleto`,
    `<table><tbody>${(sc.itens || []).map(i => `<tr><td><a href="#/pedido/${esc(i.pedido_id)}">#${esc(i.pedido_numero)}</a></td><td>${esc(i.descricao || '')}</td><td class="dir">${brl(i.valor)}</td></tr>`).join('')}</tbody></table>
     ${Number(sc.qtd) > (sc.itens || []).length ? `<p class="small muted">Mostrando ${(sc.itens || []).length} de ${esc(sc.qtd)}.</p>` : ''}`, Number(sc.qtd) <= 3, 'leve'));
  return av.join('');
}

// bloco "Cartão (Cielo)" do Resultado: taxa prevista (tabela de taxas × vendas pelo link, menos o devolvido nos estornos)
// e a comparação com o Pix da Cielo no mês. Só informa: não cria tarefa nem mexe em pedido.
function blocoCielo(c) {
  if (!Number(c.vendas) && !Number(c.estornos) && !Number(c.pix)) return '';
  const dif = Number(c.diferenca) || 0;
  const linha = (rot, v, forte) => `<tr><td>${forte ? `<b>${esc(rot)}</b>` : esc(rot)}</td><td class="dir">${forte ? `<b>${valorRes(v)}</b>` : valorRes(v)}</td></tr>`;
  const leitura = Math.abs(dif) < 0.05 ? 'Bateu: a Cielo cobrou o combinado.'
    : dif > 0 ? 'Recebeu mais que o previsto: quase sempre é venda feita fora do sistema (maquininha ou link feito no site da Cielo).'
    : 'Recebeu menos que o previsto: vale olhar no site da Cielo (taxa diferente, contestação ou estorno feito fora do sistema).';
  const resumo = `<span style="display:inline-flex;justify-content:space-between;gap:12px;width:calc(100% - 28px);vertical-align:middle"><span>Cartão (Cielo) · taxa prevista ${brl(Math.abs(Number(c.taxa) || 0))}</span><span class="small">diferença ${valorRes(dif)}</span></span>`;
  const corpo = `<table><tbody>
      ${linha(`Vendas pelo sistema (${c.vendas} venda(s)${Number(c.estornos) ? `, ${c.estornos} estorno(s)` : ''})`, c.bruto)}
      ${linha('Taxa prevista (já com a taxa devolvida nos estornos)', -(Number(c.taxa) || 0))}
      ${linha('Deveria ter recebido', c.previsto, true)}
      ${linha(`Recebido da Cielo (${c.pix} Pix no extrato)`, c.recebido, true)}
      ${linha('Diferença', dif, true)}</tbody></table>
    <p class="small muted" style="margin:8px 0 0">${esc(leitura)}${Number(c.sem_tabela) ? ` ${esc(c.sem_tabela)} venda(s) com bandeira ou parcelas fora da tabela de taxas.` : ''}</p>`;
  return `<div class="lista-exp" style="margin-top:12px">${blocoExp('res-cielo', resumo, corpo, false)}</div>`;
}

/* ---------- DIVIDIR um movimento em várias contas (rateio, D324) ----------
   As contas a pagar que estão no cartão aparecem para marcar: cada uma vira uma parte e fica paga (D325).
   O que faltar dividir fica "Sem classificação" e continua na fila. O banco confere a soma. */
async function modalDividir(mv) {
  let r; try { r = await api('movimento_partes', { id: mv.id }); } catch { return; }
  const saida = mv.operacao === 'D', total = Math.round(Number(mv.valor) * 100), dividido = r.partes.length > 0;
  // contas do cartão: as que já estão nesta divisão (pagas por ela) e as que ainda estão em aberto
  const doCartao = r.partes.filter(p => p.conta_pagar_id).map(p => ({ id: p.conta_pagar_id, nome: p.nome, descricao: '', valor: p.valor, conta_id: p.conta_id, marcada: true }));
  if (saida) r.cartao.forEach(c => { const j = doCartao.find(x => x.id === c.id);
    if (j) j.valor = Math.round((Number(j.valor) + Number(c.valor)) * 100) / 100; else doCartao.push({ ...c, marcada: !dividido && c.fatura <= diaMais(mv.data, 5) }); });
  const lista = listaContasBusca(saida ? 'saida' : 'entrada', !saida); let seq = 0;
  const m = abrirModal({ titulo: dividido ? 'Mudar a divisão' : 'Dividir', largo: true, corpo: `
    <p style="margin:0 0 12px"><b>${esc(mv.nome || mv.descricao || mv.titulo || '—')}</b> · ${data(mv.data)} · <b class="num">${brl(mv.valor)}</b></p>
    ${doCartao.length ? `<div style="margin-bottom:14px"><b class="small">Contas no cartão</b>
      ${doCartao.map(c => `<div class="dv-linha" data-cc="${esc(c.id)}"><label class="check" style="flex:1;white-space:normal"><input type="checkbox" ${c.marcada ? 'checked' : ''}> ${esc([c.nome, c.descricao].filter(Boolean).join(' · '))}
          <span class="small muted">${esc(c.conta_id ? contaSemNumero(c.conta_id) : 'sem conta')}${c.fatura ? ` · fatura ${esc(data(c.fatura).slice(0, 5))}` : ''}</span></label>
        <input type="number" step="0.01" min="0.01" class="dv-valor" value="${esc(c.valor)}" aria-label="Valor"></div>`).join('')}</div>` : ''}
    <div id="dv-partes"></div>
    <button type="button" class="btn peq" id="dv-mais" style="margin-top:10px;width:auto;align-self:flex-start;justify-self:start">Acrescentar parte</button>
    <p id="dv-falta" style="margin:14px 0 0"></p>`,
    rodape: `<button class="btn" data-v>Voltar</button>${dividido ? '<button class="btn" data-des>Desfazer a divisão</button>' : ''}<button class="btn prim" data-s>Salvar</button>` });
  const caixa = $('#dv-partes', m.el), cent = v => Math.round(Number(v || 0) * 100);
  const linhasCC = () => $$('[data-cc]', m.el).filter(l => $('input[type=checkbox]', l).checked);
  const soma = () => linhasCC().concat($$('[data-parte]', caixa)).reduce((s, l) => s + cent($('.dv-valor', l).value), 0);
  const atualizar = () => {
    const f = total - soma();
    $('#dv-falta', m.el).innerHTML = f === 0 ? '<b style="color:var(--verde)">Tudo dividido.</b>' : f > 0 ? `Falta dividir <b class="num">${brl(f / 100)}</b> <span class="small muted">· fica sem classificação</span>`
      : `<b style="color:var(--vermelho)">Passou ${brl(-f / 100)} do valor.</b>`;
  };
  const nova = (p = {}) => {
    const n = ++seq, div = document.createElement('div'); div.className = 'dv-linha'; div.dataset.parte = n;
    div.innerHTML = `${campoContaBusca('dv-c' + n, p.conta_id || '', lista, '')}
      <select class="dv-forn" aria-label="Fornecedor" hidden><option value="">Qual fornecedor?</option>${S.plano.fornecedores.map(x => `<option value="${esc(x.id)}" ${x.id === p.fornecedor_id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>
      <input type="text" class="dv-desc" maxlength="200" placeholder="Descrição" aria-label="Descrição" value="${esc(p.descricao || '')}">
      <input type="number" step="0.01" min="0.01" class="dv-valor" placeholder="Valor" aria-label="Valor" value="${esc(p.valor ?? '')}">
      <button type="button" class="btn link peq" aria-label="Tirar esta parte">×</button>`;
    caixa.appendChild(div);
    const inp = $('.campo input', div), forn = $('.dv-forn', div); prepararContaBusca(inp, lista);
    const verForn = () => { const id = valorContaBusca(inp); forn.hidden = !(id && /^29 · /.test(nomeConta(id))); }, antes = inp.onchange;
    inp.onchange = () => { antes(); verForn(); }; verForn();
    $('button', div).onclick = () => { div.remove(); atualizar(); };
    return div;
  };
  r.partes.filter(p => !p.conta_pagar_id && (p.conta_id || p.descricao)).forEach(nova);
  if (!caixa.children.length) { nova(); if (!doCartao.length) nova(); }
  m.el.addEventListener('input', atualizar); m.el.addEventListener('change', atualizar); atualizar();
  $('#dv-mais', m.el).onclick = () => { const f = total - soma(), l = nova({ valor: f > 0 ? (f / 100).toFixed(2) : '' }); atualizar(); $('.campo input', l).focus(); };
  m.el.querySelector('[data-v]').onclick = m.fechar;
  const des = m.el.querySelector('[data-des]');
  if (des) des.onclick = async () => {
    if (!await confirmar(`Desfazer a divisão? O movimento volta a ficar sem classificação${doCartao.some(c => c.marcada) ? ' e as contas voltam para o cartão' : ''}.`, 'Desfazer')) return;
    try { await ocupado(des, () => api('movimento_dividir', { id: mv.id, desfazer: true })); } catch { return; }
    m.fechar(); toast('Divisão desfeita.'); recarregar();
  };
  m.el.querySelector('[data-s]').onclick = async e => {
    const partes = [];
    for (const l of linhasCC()) { const v = cent($('.dv-valor', l).value); if (v <= 0) return toast('Informe o valor das contas marcadas.', true); partes.push({ conta_pagar_id: l.dataset.cc, valor: (v / 100).toFixed(2) }); }
    for (const l of $$('[data-parte]', caixa)) {
      const inp = $('.campo input', l), v = cent($('.dv-valor', l).value), conta = valorContaBusca(inp), desc = $('.dv-desc', l).value.trim();
      if (!v && !conta && !desc && !inp.value.trim()) continue;   // linha vazia
      if (conta === null) return toast('Escolha a conta da lista.', true);
      if (v <= 0) return toast('Informe o valor de cada parte.', true);
      partes.push({ conta_id: conta, valor: (v / 100).toFixed(2), descricao: desc, fornecedor_id: $('.dv-forn', l).hidden ? '' : $('.dv-forn', l).value });
    }
    const f = total - soma();
    if (f < 0) return toast('As partes passam do valor do movimento.', true);
    if (f > 0) partes.push({ valor: (f / 100).toFixed(2) });
    if (partes.length < 2 && !(partes[0] && partes[0].conta_pagar_id)) return toast('Divida em pelo menos 2 partes.', true);
    try { await ocupado(e.currentTarget, () => api('movimento_dividir', { id: mv.id, partes })); } catch { return; }
    m.fechar(); toast(`Dividido em ${partes.length}.`); recarregar();
  };
}
// janela para classificar vários de uma vez, ou com centro de custo e fornecedor (na linha: classificarNaLinha, no 07)
function modalClassificar(ids, contaInicial, sempre) {
  const movs = ids.map(id => S.movClass[id]).filter(Boolean);
  if (!movs.length) return;
  const ops = [...new Set(movs.map(m => m.operacao))];
  const natureza = ops.length === 1 ? (ops[0] === 'C' ? 'entrada' : 'saida') : null;
  const semDoc = movs.some(m => !m.tem_documento), soma = movs.reduce((s, m) => s + Number(m.valor), 0);
  const manual = movs.some(m => m.origem === 'manual'), um = movs.length === 1 ? movs[0] : null;
  const sel = contaInicial || (um ? (um.conta_id || um.sugestao_conta_id || '') : '');
  const m = abrirModal({ titulo: 'Classificar', corpo: `
    <p class="small" style="margin:0 0 12px">${um ? `<b>${esc(um.nome || um.titulo || '—')}</b> · ${data(um.data)} · ${um.operacao === 'D' ? 'saída' : 'entrada'} de <b>${brl(um.valor)}</b>`
      : `${movs.length} movimentos · <b>${brl(soma)}</b>`}</p>
    ${!natureza ? '<p class="small" style="color:var(--vermelho);margin:0 0 10px">Há entradas e saídas juntas: só aparecem as contas que servem para as duas.</p>' : ''}
    ${campoContaBusca('mc-conta', sel, listaContasBusca(natureza || 'ambos', natureza === 'entrada', sel), 'Conta *')}
    ${natureza === 'entrada' ? '<p class="small muted" style="margin:-4px 0 8px">Dinheiro de um gasto que voltou (Uber que não entregou, fornecedor que devolveu): escolha a conta do gasto, em "Estorno de despesa". Ela diminui esse gasto no resultado.</p>' : ''}
    <label class="campo">Centro de custo<select id="mc-centro">${optsCentros(um && um.origem === 'manual' ? um.centro_id : '', 'O da conta')}</select></label>
    <label class="check" style="white-space:normal;margin-top:8px"><input type="checkbox" id="mc-regra" ${semDoc ? 'disabled' : sempre ? 'checked' : ''}>
      Sempre que for ${movs.length > 1 ? 'estes CPFs/CNPJs' : 'este CPF/CNPJ'} (cria uma regra; vale também para os movimentos antigos)</label>
    ${semDoc ? '<p class="small muted" style="margin:4px 0 0">Há movimento sem CPF/CNPJ no extrato: dá para classificar, mas não para criar regra.</p>' : ''}
    <label class="campo" id="mc-forn-c" style="margin-top:8px">Fornecedor do cadastro (opcional: entra na conta corrente dele)<select id="mc-forn"><option value="">Nenhum</option>${S.plano.fornecedores.map(x => `<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('')}</select></label>`,
    rodape: `<button class="btn" data-v>Voltar</button>${manual ? '<button class="btn" data-des>Desfazer à mão</button>' : ''}<button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  const regra = $('#mc-regra', m.el), conta = $('#mc-conta', m.el);
  prepararContaBusca(conta, listaContasBusca(natureza || 'ambos', natureza === 'entrada', sel));
  const des = m.el.querySelector('[data-des]');
  if (des) des.onclick = async () => {
    try { await ocupado(des, () => api('movimento_classificar', { ids, conta_id: null })); } catch { return; }
    m.fechar(); toast('Classificação à mão desfeita: vale a regra ou o automático.'); recarregar();
  };
  m.el.querySelector('[data-s]').onclick = async e => {
    const contaId = valorContaBusca(conta);
    if (!contaId) return toast(contaId === null ? 'Escolha uma conta da lista (digite o número ou parte do nome).' : 'Escolha a conta.', true);
    const d = { ids, conta_id: contaId, centro_id: $('#mc-centro', m.el).value, regra: regra.checked, fornecedor_id: $('#mc-forn', m.el).value };
    let x; try { x = await ocupado(e.currentTarget, () => api('movimento_classificar', d)); } catch { return; }
    m.fechar(); toast(d.regra ? `Regra salva (${x.regras}). Os movimentos desta pessoa ou empresa entram sozinhos nesta conta.` : `${x.alterados} movimento(s) classificado(s).`); recarregar();
  };
}

// aba "Plano de contas": contas por grupo e centros de custo (nada é apagado; desativa)
function planoContasTela(el, chips) {
  const P = S.plano;
  const grupos = GRUPOS_CONTA.map(([g, n]) => {
    const cs = P.contas.filter(c => c.grupo === g);
    if (!cs.length) return '';
    return blocoExp('pc-' + g, `${esc(n)} <span class="small muted">· ${cs.filter(c => c.ativo).length} conta(s)</span>`,
      `<table><tbody>${cs.map(c => `<tr${c.ativo ? '' : ' style="opacity:.55"'}>
        <td class="num" style="width:60px"><b>${esc(c.codigo)}</b></td>
        <td>${esc(c.nome)}${c.amortizacao ? ' ' + badge('Amortização', 'b-ambar') : ''}${c.pessoal ? ' ' + badge('Pró-labore', 'b-digital') : ''}${c.ativo ? '' : ' ' + badge('Desativada', 'b-cinza')}
          ${c.observacao ? `<div class="small muted">${esc(c.observacao)}</div>` : ''}</td>
        <td class="small">${esc(nomeCentro(c.centro_id) || '—')}</td>
        <td class="small muted">${esc(NATUREZA_CONTA[c.natureza] || '')}${Number(c.regras) ? ` · ${esc(c.regras)} regra(s)` : ''}</td>
        <td class="dir"><button class="btn link peq" data-pc="${c.id}">Editar</button></td></tr>`).join('')}</tbody></table>`, false);
  }).join('');
  el.innerHTML = `
    <div class="painel filtros">${chips}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn prim" id="pc-nova">Nova conta</button></div>
      <div class="lista-exp">${grupos}</div>
      ${blocoExp('pc-centros', `Centros de custo <span class="small muted">· ${P.centros.filter(c => c.ativo).length}</span>`, `
        <div class="chips" style="margin-bottom:10px">${P.centros.map(c => `<button class="chip ${c.ativo ? '' : 'inativo'}" data-cc="${c.id}" title="Editar">${esc(c.nome)}${c.ativo ? '' : ' (desativado)'}</button>`).join('')}</div>
        <button class="btn peq" id="cc-novo">Novo centro</button>`, false)}
      ${blocoExp('pc-cartao', `Cartão de crédito <span class="small muted">· fatura dia ${esc(P.cartao_dia)}</span>`, `
        <div class="linha-form" style="align-items:flex-end"><label class="campo" style="max-width:180px">Dia do vencimento<input type="number" id="cart-dia" min="1" max="28" value="${esc(P.cartao_dia)}"></label>
          <button class="btn prim" id="cart-ok" style="margin-bottom:6px;flex:0 0 auto">Salvar</button></div>`, false)}
    </div>`;
  $('#cart-ok').onclick = async e => {
    try { await ocupado(e.currentTarget, () => api('cartao_dia_salvar', { dia: $('#cart-dia').value })); } catch { return; }
    toast('Dia da fatura salvo.'); recarregar();
  };
  $('#pc-nova').onclick = () => modalConta();
  $$('[data-pc]').forEach(b => b.onclick = () => modalConta(P.contas.find(c => c.id === Number(b.dataset.pc))));
  $('#cc-novo').onclick = () => modalCentro();
  $$('[data-cc]').forEach(b => b.onclick = () => modalCentro(P.centros.find(c => c.id === Number(b.dataset.cc))));
}
function modalConta(c) {
  const novo = !c; c = c || { ativo: true, natureza: 'saida', grupo: 'despesa_operacional' };
  const m = abrirModal({ titulo: novo ? 'Nova conta' : 'Editar conta', corpo: `
    <div class="linha-form">
      <label class="campo" style="max-width:110px">Código *<input type="number" id="ct-cod" min="1" value="${esc(c.codigo ?? '')}"></label>
      <label class="campo" style="flex:3">Nome *<input type="text" id="ct-nome" maxlength="120" value="${esc(c.nome || '')}"></label>
    </div>
    <label class="campo">Grupo *<select id="ct-grupo">${GRUPOS_CONTA.map(([g, n]) => `<option value="${g}" ${g === c.grupo ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <div class="linha-form">
      <label class="campo">Usada em<select id="ct-nat">${Object.entries(NATUREZA_CONTA).map(([k, n]) => `<option value="${k}" ${k === c.natureza ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label class="campo">Centro de custo<select id="ct-centro">${optsCentros(c.centro_id, 'Nenhum')}</select></label>
    </div>
    <label class="campo">Observação<input type="text" id="ct-obs" maxlength="300" value="${esc(c.observacao || '')}"></label>
    <label class="check" style="white-space:normal"><input type="checkbox" id="ct-amort" ${c.amortizacao ? 'checked' : ''}> Parcela de empréstimo (amortização)</label>
    <label class="check" style="white-space:normal"><input type="checkbox" id="ct-pessoal" ${c.pessoal ? 'checked' : ''}> Gasto pessoal do Diretor (abate o pró-labore do mês)</label>
    ${novo ? '' : `<label class="check"><input type="checkbox" id="ct-ativo" ${c.ativo ? 'checked' : ''}> Ativa</label>`}`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async e => {
    const d = { id: c.id || '', codigo: $('#ct-cod', m.el).value, nome: $('#ct-nome', m.el).value.trim(), grupo: $('#ct-grupo', m.el).value,
                natureza: $('#ct-nat', m.el).value, centro_id: $('#ct-centro', m.el).value, observacao: $('#ct-obs', m.el).value.trim(),
                amortizacao: $('#ct-amort', m.el).checked, pessoal: $('#ct-pessoal', m.el).checked };
    if (!novo) d.ativo = $('#ct-ativo', m.el).checked;
    if (!d.codigo || !d.nome) return toast('Informe o código e o nome.', true);
    try { await ocupado(e.currentTarget, () => api('plano_conta_salvar', d)); } catch { return; }
    m.fechar(); toast('Conta salva.'); recarregar();
  };
}
function modalCentro(c) {
  const novo = !c;
  const m = abrirModal({ titulo: novo ? 'Novo centro de custo' : 'Editar centro de custo', corpo: `
    <label class="campo">Nome *<input type="text" id="cc-nome" maxlength="60" value="${esc(c ? c.nome : '')}"></label>
    ${novo ? '' : `<label class="check"><input type="checkbox" id="cc-ativo" ${c.ativo ? 'checked' : ''}> Ativo</label>`}`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async e => {
    const d = { id: c ? c.id : '', nome: $('#cc-nome', m.el).value.trim() };
    if (!novo) d.ativo = $('#cc-ativo', m.el).checked;
    if (!d.nome) return toast('Informe o nome.', true);
    try { await ocupado(e.currentTarget, () => api('centro_custo_salvar', d)); } catch { return; }
    m.fechar(); toast('Centro de custo salvo.'); recarregar();
  };
}

// aba "Regras": quem vai para qual conta (CPF/CNPJ nasce no "Classificar"; por nome nasce aqui)
function regrasTela(el, chips) {
  const rs = S.plano.regras;
  el.innerHTML = `
    <div class="painel filtros">${chips}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn prim" id="rg-nova">Nova regra por nome</button></div>
      ${!rs.length ? '<div class="vazio">Nenhuma regra.</div>' : `
      <div class="tabela-wrap"><table>
        <thead><tr><th>Quem</th><th>Entrada/saída</th><th>Conta</th><th>Fornecedor</th><th></th></tr></thead>
        <tbody>${rs.map(x => `<tr${x.ativo ? '' : ' style="opacity:.55"'}>
          <td>${esc(x.descricao || x.valor)}<div class="small muted">${x.tipo === 'documento' ? 'CPF/CNPJ ' + esc(x.valor.length === 14 ? fmtDoc(x.valor) : x.valor) : 'Nome com "' + esc(x.valor) + '"'}${x.ativo ? '' : ' · desativada'}</div></td>
          <td>${x.operacao === 'C' ? 'Entrada' : x.operacao === 'D' ? 'Saída' : 'As duas'}</td>
          <td>${esc(nomeConta(x.conta_id))}${x.centro_id ? `<div class="small muted">${esc(nomeCentro(x.centro_id))}</div>` : ''}</td>
          <td>${esc(x.fornecedor || '—')}</td>
          <td class="dir"><button class="btn link peq" data-rg="${esc(x.id)}">Editar</button></td></tr>`).join('')}</tbody></table></div>`}
    </div>`;
  $('#rg-nova').onclick = () => modalRegra();
  $$('[data-rg]').forEach(b => b.onclick = () => modalRegra(rs.find(x => x.id === b.dataset.rg)));
}
// lista de contas da regra conforme vale para entradas (C, com estorno), saídas (D) ou as duas
const listaRegra = (op, sel) => op === 'C' ? listaContasBusca('entrada', true, sel) : listaContasBusca(op === 'D' ? 'saida' : 'ambos', false, sel);
function modalRegra(x) {
  const novo = !x; x = x || { ativo: true, operacao: 'D' };
  const m = abrirModal({ titulo: novo ? 'Nova regra por nome' : 'Editar regra', corpo: `
    ${novo ? `<label class="campo">Trecho do nome *<input type="text" id="rg-valor" maxlength="80" placeholder="Ex.: receita federal"></label>
      <label class="campo">Vale para<select id="rg-op"><option value="D">Saídas</option><option value="C">Entradas</option><option value="">As duas</option></select></label>`
      : `<p class="small" style="margin:0 0 12px"><b>${esc(x.descricao || x.valor)}</b> · ${x.tipo === 'documento' ? 'CPF/CNPJ' : 'nome'}</p>`}
    ${campoContaBusca('rg-conta', x.conta_id, listaRegra(x.operacao, x.conta_id), 'Conta *')}
    <label class="campo">Centro de custo<select id="rg-centro">${optsCentros(x.centro_id, 'O da conta')}</select></label>
    <label class="campo">Fornecedor do cadastro<select id="rg-forn"><option value="">Nenhum</option>${S.plano.fornecedores.map(f => `<option value="${esc(f.id)}" ${f.id === x.fornecedor_id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label>
    <label class="campo">Descrição<input type="text" id="rg-desc" maxlength="120" value="${esc(x.descricao || '')}"></label>
    ${novo ? '' : `<label class="check"><input type="checkbox" id="rg-ativo" ${x.ativo ? 'checked' : ''}> Ativa</label>`}`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  prepararContaBusca($('#rg-conta', m.el), listaRegra(x.operacao, x.conta_id));
  if (novo) $('#rg-op', m.el).onchange = e => {
    const c = $('#rg-conta', m.el); c.value = ''; prepararContaBusca(c, listaRegra(e.target.value || null));
  };
  m.el.querySelector('[data-s]').onclick = async e => {
    const contaId = valorContaBusca($('#rg-conta', m.el));
    if (contaId === null) return toast('Escolha uma conta da lista (digite o número ou parte do nome).', true);
    const d = { id: x.id || '', conta_id: contaId, centro_id: $('#rg-centro', m.el).value,
                fornecedor_id: $('#rg-forn', m.el).value, descricao: $('#rg-desc', m.el).value.trim() };
    if (novo) { d.valor = $('#rg-valor', m.el).value.trim(); d.operacao = $('#rg-op', m.el).value; }
    else d.ativo = $('#rg-ativo', m.el).checked;
    if (!d.conta_id) return toast('Escolha a conta.', true);
    try { await ocupado(e.currentTarget, () => api('regra_classif_salvar', d)); } catch { return; }
    m.fechar(); toast('Regra salva.'); recarregar();
  };
}

/* ---------- CONTA CORRENTE POR FORNECEDOR (Etapa 2, D176) ----------
   Saldo = Pix enviados − devoluções − custo dos itens ± lançamentos avulsos (positivo = crédito da GVH; negativo = devendo).
   Vale a partir da data de início (config); sem data, é prévia desde o começo do extrato. */
const MODALIDADE_FORN = { credito: 'Crédito', por_pedido: 'Por pedido (às vezes paga quando fica pronto)', pix_na_hora: 'Pix na hora', misto: 'Crédito ou Pix por pedido' };
const TIPO_MOV_FORN = { pagamento: 'Pix enviado', devolucao: 'Devolução', item: 'Item produzido', saldo_inicial: 'Saldo inicial', rateio_balcao: 'Rateio do balcão', ajuste: 'Ajuste' };
const saldoForn = v => { const n = Number(v) || 0;
  return n > 0 ? `<span class="num" style="color:var(--verde);white-space:nowrap">crédito ${brl(n)}</span>`
    : n < 0 ? `<span class="num" style="color:var(--vermelho);white-space:nowrap">devendo ${brl(-n)}</span>` : '<span class="muted">zerado</span>'; };
async function fornecedoresSaldo(el, chips) {
  const r = await api('fornecedores_saldo');
  S.fornSaldo = Object.fromEntries(r.fornecedores.map(f => [f.id, f]));
  el.innerHTML = `
    <div class="painel filtros">${chips}
      <div class="alerta" style="margin-bottom:12px">${r.previa
        ? `<b>Prévia:</b> a conta corrente ainda não começou. Mostra os Pix desde ${data(r.inicio)}. Na véspera do uso real, escolha a data de início e lance o <b>saldo inicial</b> de cada fornecedor.`
        : `Valendo desde <b>${data(r.inicio)}</b>.`}
        <div class="linha-form" style="margin-top:8px;align-items:flex-end">
          <label class="campo" style="max-width:200px">Data de início<input type="date" id="fs-inicio" value="${r.previa ? '' : esc(r.inicio)}"></label>
          <div><button class="btn peq" id="fs-inicio-ok">${r.previa ? 'Começar nesta data' : 'Mudar a data'}</button></div>
        </div></div>
      ${!r.fornecedores.length ? '<div class="vazio">Nenhum fornecedor ativo.</div>' : `
      <div class="tabela-wrap"><table>
        <thead><tr><th>Fornecedor</th><th class="dir">Pago</th><th class="dir">Itens</th><th class="dir">Avulsos</th><th class="dir">Saldo</th><th></th></tr></thead>
        <tbody>${r.fornecedores.map(f => `<tr>
          <td><b>${esc(f.nome)}</b>${f.aviso ? ' ' + badge('Crédito abaixo do mínimo', 'b-vermelho') : ''}
            <div class="small muted">${esc(MODALIDADE_FORN[f.modalidade] || 'Sem modalidade')}${f.ultimo_pagamento ? ' · último Pix ' + data(f.ultimo_pagamento) : ''}</div></td>
          <td class="dir num">${brl(Number(f.pago) - Number(f.devolvido))}</td>
          <td class="dir num">${Number(f.consumido) ? valorRes(-f.consumido) : '—'}</td>
          <td class="dir num">${Number(f.avulsos) ? valorRes(f.avulsos) : '—'}</td>
          <td class="dir">${saldoForn(f.saldo)}</td>
          <td class="dir"><button class="btn link peq" data-fs="${esc(f.id)}">Ver</button></td></tr>`).join('')}</tbody></table></div>`}
    </div>`;
  $$('[data-fs]').forEach(b => b.onclick = () => extratoFornecedor(b.dataset.fs));
  $('#fs-inicio-ok').onclick = async e => {
    const v = $('#fs-inicio').value;
    if (!v) return toast('Escolha a data de início.', true);
    if (!await confirmar(`A conta corrente dos fornecedores passa a valer a partir de ${data(v)}. Depois, lance o saldo inicial de cada fornecedor nessa data. Continuar?`, 'Confirmar')) return;
    try { await ocupado(e.currentTarget, () => api('fornecedor_inicio_salvar', { inicio: v })); } catch { return; }
    toast('Data de início salva.'); recarregar();
  };
}
async function extratoFornecedor(id) {
  const f = S.fornSaldo[id]; if (!f) return;
  let r; try { r = await api('fornecedor_extrato', { fornecedor_id: id, limite: 200 }); } catch { return; }
  const avulso = t => ['saldo_inicial', 'rateio_balcao', 'ajuste'].includes(t);
  const m = abrirModal({ titulo: f.nome, largo: true, corpo: `
    <p style="margin:0 0 4px">Saldo: <b>${saldoForn(r.saldo)}</b> <span class="small muted">· desde ${data(r.inicio)} · ${esc(MODALIDADE_FORN[f.modalidade] || 'sem modalidade')}</span></p>
    ${!r.linhas.length ? '<div class="vazio">Nada no período.</div>' : `<div class="tabela-wrap" style="margin-top:10px"><table>
      <thead><tr><th>Data</th><th>O quê</th><th class="dir">Valor</th><th></th></tr></thead>
      <tbody>${r.linhas.map(l => `<tr>
        <td class="num">${data(l.data)}</td>
        <td>${esc(TIPO_MOV_FORN[l.tipo] || l.tipo)}<div class="small muted">${l.pedido_id ? `<a href="#/pedido/${esc(l.pedido_id)}">${esc(l.descricao || '')}</a>` : esc(l.descricao || '')}</div></td>
        <td class="dir">${valorRes(l.valor)}</td>
        <td class="dir">${avulso(l.tipo) ? `<button class="btn link peq" data-fl-des="${esc(l.ref_id)}">Desativar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
      ${r.total > r.linhas.length ? `<p class="small muted">Mostrando ${r.linhas.length} de ${r.total}.</p>` : ''}`}`,
    rodape: `<button class="btn" data-v>Fechar</button><button class="btn" data-mod>Modalidade</button><button class="btn prim" data-lanc>Lançamento avulso</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-mod]').onclick = () => { m.fechar(); modalModalidadeForn(f); };
  m.el.querySelector('[data-lanc]').onclick = () => { m.fechar(); modalLancamentoForn(f, r.inicio); };
  m.el.querySelectorAll('[data-fl-des]').forEach(b => b.onclick = async () => {
    if (!await confirmar('Desativar este lançamento? Ele deixa de contar no saldo (fica registrado).', 'Desativar', true)) return;
    try { await api('fornecedor_lancamento_salvar', { id: b.dataset.flDes }); } catch { return; }
    m.fechar(); toast('Lançamento desativado.'); recarregar();
  });
}
function modalModalidadeForn(f) {
  const m = abrirModal({ titulo: 'Modalidade · ' + f.nome, corpo: `
    <label class="campo">Como a GVH paga<select id="fm-mod"><option value="">Sem modalidade</option>${Object.entries(MODALIDADE_FORN).map(([k, n]) => `<option value="${k}" ${k === f.modalidade ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <label class="campo">Avisar quando o crédito ficar abaixo de (R$, opcional)<input type="number" step="0.01" min="0" id="fm-min" value="${esc(f.credito_minimo ?? '')}"></label>
    <p class="small muted" style="margin:0">O aviso vale para "Crédito" e "Crédito ou Pix por pedido".</p>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async e => {
    try { await ocupado(e.currentTarget, () => api('fornecedor_conta_salvar', { fornecedor_id: f.id, modalidade: $('#fm-mod', m.el).value, credito_minimo: $('#fm-min', m.el).value })); } catch { return; }
    m.fechar(); toast('Modalidade salva.'); recarregar();
  };
}
function modalLancamentoForn(f, inicio) {
  const m = abrirModal({ titulo: 'Lançamento avulso · ' + f.nome, corpo: `
    <label class="campo">Tipo<select id="fl-tipo"><option value="saldo_inicial">Saldo inicial</option><option value="rateio_balcao">Rateio do balcão (aluguel, luz, água, internet)</option><option value="ajuste">Ajuste</option></select></label>
    <label class="campo" id="fl-sinal-c">A GVH…<select id="fl-sinal"><option value="credito">tem crédito com o fornecedor</option><option value="debito">está devendo ao fornecedor</option></select></label>
    <div class="linha-form">
      <label class="campo" style="max-width:170px">Valor (R$) *<input type="number" step="0.01" min="0.01" id="fl-valor"></label>
      <label class="campo" style="max-width:190px">Data *<input type="date" id="fl-data" value="${esc(inicio || hoje())}"></label>
    </div>
    <label class="campo">Motivo<input type="text" id="fl-desc" maxlength="200" placeholder="Ex.: rateio de novembro descontado pela Ruth"></label>
    <p class="small muted" id="fl-nota" style="margin:0"></p>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  const tipo = $('#fl-tipo', m.el), sinalC = $('#fl-sinal-c', m.el), nota = $('#fl-nota', m.el), dt = $('#fl-data', m.el);
  const ajustar = () => {
    const t = tipo.value;
    sinalC.classList.toggle('hidden', t === 'rateio_balcao');
    if (t === 'ajuste') $('#fl-sinal', m.el).value = 'debito';
    dt.value = t === 'saldo_inicial' ? (inicio || hoje()) : hoje();
    nota.textContent = t === 'rateio_balcao' ? 'Desconta do saldo e, no resultado do mês, sai de "29 Fornecedor" e vai para "19 Rateio do balcão".'
      : t === 'saldo_inicial' ? 'Quanto a GVH tinha de crédito (ou devia) neste fornecedor na data de início.' : 'Escreva o motivo do ajuste.';
  };
  tipo.onchange = ajustar; ajustar();
  m.el.querySelector('[data-s]').onclick = async e => {
    const d = { fornecedor_id: f.id, tipo: tipo.value, sinal: $('#fl-sinal', m.el).value, valor: $('#fl-valor', m.el).value, data: dt.value, descricao: $('#fl-desc', m.el).value.trim() };
    if (!(Number(d.valor) > 0)) return toast('Informe o valor.', true);
    if (d.tipo !== 'saldo_inicial' && !d.descricao) return toast('Escreva o motivo.', true);
    try { await ocupado(e.currentTarget, () => api('fornecedor_lancamento_salvar', d)); } catch { return; }
    m.fechar(); toast('Lançamento salvo.'); recarregar();
  };
}
