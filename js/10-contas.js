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

rota('resultado', async (_p, el) => {
  if (!pode('edita_financeiro')) throw new Error('Seu perfil não acessa o resultado.');
  definirTopoEm(el, 'Resultado e plano de contas', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  const f = S.cache.filtroRes || (S.cache.filtroRes = { aba: 'resultado', mes: hoje().slice(0, 7), modo: 'caixa' });
  S.plano = await api('plano_contas');
  const abas = [['resultado', 'Resultado do mês'], ['fluxo', 'Fluxo de caixa'], ['classificar', 'Classificar'], ['fornecedores', 'Fornecedores'], ['contas', 'Plano de contas'], ['regras', 'Regras']];
  if (ehDiretor()) abas.splice(1, 0, ['lucro', 'Lucro por pedido']);
  else if (f.aba === 'lucro') f.aba = 'resultado';
  const chips = `<div class="chips" style="margin-bottom:12px">${abas.map(([k, n]) => `<button class="chip ${f.aba === k ? 'ativo' : ''}" data-aba-res="${k}">${n}</button>`).join('')}</div>`;
  if (f.aba === 'fluxo') await fluxoCaixa(el, chips);
  else if (f.aba === 'lucro') await lucroPedidos(el, chips);
  else if (f.aba === 'classificar') await filaClassificar(el, chips);
  else if (f.aba === 'fornecedores') await fornecedoresSaldo(el, chips);
  else if (f.aba === 'contas') planoContasTela(el, chips);
  else if (f.aba === 'regras') regrasTela(el, chips);
  else await resultadoMes(el, chips, f);
  $$('[data-aba-res]').forEach(b => b.onclick = () => { f.aba = b.dataset.abaRes; recarregar(); });
});

// aba "Resultado do mês": por caixa (o que entrou e saiu no Inter no mês) ou por competência (DRE, D212–D215), com CV%, DF% e margem
async function resultadoMes(el, chips, f) {
  const comp = f.modo === 'competencia';
  const r = await api(comp ? 'resultado_competencia' : 'resultado_mes', { mes: f.mes });
  const g = k => Number(r.grupos[k] || 0);
  const cie = r.cielo || {};
  const pct = v => v === null || v === undefined ? '—' : String(v).replace('.', ',') + '%';
  const grupo = k => {
    const cs = r.contas.filter(c => c.grupo === k);
    if (!cs.length) return '';
    return blocoExp('res-' + k, `<span style="display:inline-flex;justify-content:space-between;gap:12px;width:calc(100% - 28px);vertical-align:middle"><span>${esc(NOME_GRUPO[k])}</span>${valorRes(g(k))}</span>`,
      `<table><tbody>${cs.map(c => `<tr><td>${esc(c.codigo + ' · ' + c.nome)}${c.amortizacao ? ' ' + badge('Amortização', 'b-ambar') : ''}
        ${Number(c.qtd) ? `<span class="small muted">· ${esc(c.qtd)} mov.</span>` : ''}${Number(c.codigo) === 40 && Number(cie.taxa) ? '<span class="small muted"> · inclui a taxa prevista da Cielo</span>' : ''}</td>
        <td class="dir">${valorRes(c.total)}</td>
        <td class="dir">${Number(c.qtd) && !comp ? `<button class="btn link peq" data-ver-conta="${c.id}">Ver</button>` : ''}</td></tr>`).join('')}</tbody></table>`, false);
  };
  const sub = (rot, v) => `<div style="display:flex;justify-content:space-between;padding:10px 4px;border-top:2px solid var(--linha)"><b>${esc(rot)}</b><b>${valorRes(v)}</b></div>`;
  const mc = g('receita') + g('deducao') + g('custo_direto_variavel') + g('custo_indireto_variavel');
  const pend = r.a_classificar || {};
  const ind = r.indicadores || {};
  el.innerHTML = `
    <div class="painel filtros">${chips}
      <div class="linha-form" style="margin-bottom:12px">
        <label class="campo" style="max-width:220px">Mês<input type="month" id="res-mes" value="${esc(f.mes)}"></label>
        <div class="chips" style="align-self:flex-end;margin-bottom:6px">${[['caixa', 'Por caixa'], ['competencia', 'Por competência']].map(([k, n]) =>
          `<button class="chip ${(f.modo || 'caixa') === k ? 'ativo' : ''}" data-modo-res="${k}">${n}</button>`).join('')}</div>
      </div>
      ${comp ? avisosCompetencia(r) : ''}
      ${Number(pend.qtd) ? `<div class="alerta" style="margin-bottom:12px">${esc(pend.qtd)} ${comp ? 'lançamento(s)' : 'movimento(s)'} do mês ainda sem conta (${brl(pend.valor)}). O resultado fica incompleto até classificar. <button class="btn link peq" id="res-ir-fila">Classificar agora</button></div>` : ''}
      <div class="grade g4" style="margin-bottom:14px">
        <div class="cartao-num"><span class="n num">${brl(r.vendas)}</span><span class="muted small">Receitas de vendas</span></div>
        <div class="cartao-num"><span class="n num">${valorRes(r.resultado)}</span><span class="muted small">Resultado (${pct(ind.resultado_pct)})</span></div>
        <div class="cartao-num"><span class="n num">${pct(ind.cv_pct)}</span><span class="muted small">CV: custo variável sobre as vendas</span></div>
        <div class="cartao-num"><span class="n num">${pct(ind.df_pct)}</span><span class="muted small">DF: despesa fixa sobre as vendas</span></div>
      </div>
      <div class="lista-exp">
        ${grupo('receita')}${grupo('deducao')}${grupo('custo_direto_variavel')}${grupo('custo_indireto_variavel')}
        ${sub(`Margem de contribuição (${pct(ind.mc_pct)})`, mc)}
        ${grupo('custo_direto_fixo')}${grupo('custo_indireto_fixo')}${grupo('despesa_operacional')}${grupo('despesa_nao_operacional')}${grupo('despesa_financeira')}
        ${sub('Resultado do mês', r.resultado)}
        ${grupo('fora_resultado')}
      </div>
      ${!r.contas.length ? '<div class="vazio">Nenhum movimento classificado neste mês.</div>' : ''}
      ${comp ? '' : blocoCielo(cie)}
      ${comp ? blocoExp('res-como-comp', 'Como funciona', `<p class="small muted" style="margin:0">É o DRE <b>por competência</b>: cada venda e cada custo no mês a que pertencem, e não no mês em que o dinheiro entrou ou saiu. <b>Receita:</b> o valor total dos pedidos criados no mês (pedido cancelado ou excluído sai). <b>Fornecedor:</b> o custo dos itens desses pedidos (o Pix ao fornecedor não entra; a diferença fica na conta corrente do fornecedor). <b>Comissão:</b> a dos pedidos do mês (entra quando o pedido é pago). <b>Designer:</b> as artes prontas no mês. <b>Salário:</b> no mês de referência. <b>Contas a pagar:</b> no mês do vencimento ou no campo "Competência" da conta. <b>Pró-labore:</b> o valor do mês, uma vez; se os gastos pessoais passarem dele, entra o total gasto. <b>DAS:</b> o pago no mês seguinte. <b>Outras saídas do extrato:</b> no dia em que saíram. Devolução parcial e estorno parcial no cartão entram no mês em que foram feitos. O número é sempre recalculado: um custo corrigido depois muda o mês antigo.</p>`, false, 'leve') : blocoExp('res-como', 'Como funciona', `<p class="small muted" style="margin:0">É o resultado <b>por caixa</b>: tudo o que entrou e saiu da conta do Inter no mês, cada movimento na sua conta. Entradas de clientes (Pix, boleto, Cielo) vão sozinhas para "Receitas de vendas"; juros e multa de boleto, para "Receita de juros". O Pix da Cielo chega sem a taxa: a taxa prevista das vendas pelo link entra em "Taxa de maquininha e cartão" e o mesmo valor volta para "Receitas de vendas" (o resultado não muda; veja o bloco "Cartão (Cielo)"). As saídas são classificadas pelas regras (CPF/CNPJ ou nome); o que nenhuma regra pega vai para "Classificar". CV = deduções + custos variáveis; DF = custos fixos + despesas operacionais + financeiras; margem de contribuição = o que sobra das vendas depois do CV. A conta "Dívidas" (parcela de empréstimo) entra inteira, com principal e juros, por enquanto. O rateio do balcão (pago pela Ruth) ainda não aparece aqui: ele não passa pelo extrato.</p>`, false, 'leve')}
    </div>`;
  $('#res-mes').onchange = e => { if (e.target.value) { f.mes = e.target.value; recarregar(); } };
  $$('[data-modo-res]').forEach(b => b.onclick = () => { f.modo = b.dataset.modoRes; recarregar(); });
  const ir = $('#res-ir-fila'); if (ir) ir.onclick = () => { f.aba = 'classificar'; recarregar(); };
  $$('[data-ver-conta]').forEach(b => b.onclick = () => {
    const [a, mm] = f.mes.split('-').map(Number), fim = new Date(a, mm, 0).getDate();
    S.cache.filtroClass = { modo: 'todos', busca: '', de: f.mes + '-01', ate: `${f.mes}-${String(fim).padStart(2, '0')}`, conta_id: b.dataset.verConta };
    zerarLista('class'); f.aba = 'classificar'; recarregar();
  });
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
    <p class="small muted" style="margin:8px 0 0">${esc(leitura)}${Number(c.sem_tabela) ? ` ${esc(c.sem_tabela)} venda(s) com bandeira ou parcelas fora da tabela de taxas.` : ''}
    A taxa vem da tabela combinada com a Cielo e conta no dia do repasse (dia seguinte à venda ou ao estorno). Só entram as vendas pelo link do sistema. Para auditar, compare com o relatório de recebíveis no site da Cielo.</p>`;
  return `<div class="lista-exp" style="margin-top:12px">${blocoExp('res-cielo', resumo, corpo, false)}</div>`;
}

// aba "Classificar": fila do que nenhuma regra pegou (ou todos, para conferir e corrigir)
async function filaClassificar(el, chips) {
  const g = S.cache.filtroClass || (S.cache.filtroClass = { modo: 'pendentes', busca: '', de: '', ate: '', conta_id: '' });
  const r = await api('classificar_lista', { ...g, limite: limLista('class') });
  const mov = r.movimentos; S.movClass = Object.fromEntries(mov.map(m => [m.id, m]));
  const pend = g.modo === 'pendentes';
  el.innerHTML = `
    <div class="painel filtros">${chips}
      <div class="chips" style="margin-bottom:12px">
        <button class="chip ${pend ? 'ativo' : ''}" data-modo="pendentes">Sem conta</button>
        <button class="chip ${!pend ? 'ativo' : ''}" data-modo="todos">Todos</button></div>
      <div class="linha-form" style="margin-bottom:12px">
        <label class="campo" style="flex:2">Buscar<input type="search" id="cl-busca" value="${esc(g.busca)}" placeholder="Nome ou descrição"></label>
        ${!pend ? `<label class="campo" style="flex:2">Conta<select id="cl-conta"><option value="">Todas</option>${optsContas(g.conta_id)}</select></label>` : ''}
        <label class="campo">De<input type="date" id="cl-de" value="${esc(g.de)}"></label>
        <label class="campo">Até<input type="date" id="cl-ate" value="${esc(g.ate)}"></label>
      </div>
      ${blocoExp('cl-como', 'Como funciona', '<p class="small muted" style="margin:0">Sem datas, mostra os últimos 60 dias. "Sem conta" são os movimentos que nenhuma regra pegou. Marque um ou vários e clique em "Classificar". Com "Sempre que for este CPF/CNPJ", o sistema cria uma regra e os próximos pagamentos para a mesma pessoa ou empresa entram sozinhos (os antigos também). Pix pequeno para pessoa física chega com a sugestão "Entregas" (motoboy): confira e use "Aceitar sugestão". Dinheiro de um gasto que voltou (Uber que não entregou, fornecedor que devolveu) é <b>estorno</b>: classifique na conta do gasto, que diminui no resultado. A devolução de um Pix enviado a quem tem regra de saída vai sozinha para a conta dessa regra; um Pix comum de quem só recebe da GVH chega como "Parece estorno". A classificação à mão vale acima de qualquer regra.</p>', false, 'leve')}
      ${!mov.length ? `<div class="vazio">${pend ? 'Nada para classificar. Tudo em dia.' : 'Nenhum movimento neste filtro.'}</div>` : `
      <div class="tabela-wrap"><table>
        <thead><tr><th><input type="checkbox" id="cl-todos" aria-label="Selecionar todos"></th><th>Data</th><th>De / para</th><th>Conta</th><th class="dir">Valor</th><th></th></tr></thead>
        <tbody>${mov.map(m => `<tr>
          <td><input type="checkbox" class="sel-cl" value="${esc(m.id)}"></td>
          <td class="num">${data(m.data)}</td>
          <td>${esc(m.nome || m.titulo || '—')}<div class="small muted">${esc([m.pessoa === 'PF' ? 'Pessoa física' : m.pessoa === 'PJ' ? fmtDoc(m.documento) : '', TIPOS_MOV[m.tipo] || m.tipo, m.descricao_pix].filter(Boolean).join(' · '))}</div></td>
          <td>${m.conta_id ? `${esc(nomeConta(m.conta_id))}<div class="small muted">${eEstorno(m) ? 'estorno · ' : ''}${esc(ORIGEM_CLASSIF[m.origem] || '')}${m.centro_id ? ' · ' + esc(nomeCentro(m.centro_id)) : ''}${Number(m.juros) ? ' · juros ' + brl(m.juros) : ''}</div>`
              : m.sugestao_conta_id ? badge((m.operacao === 'C' ? 'Parece estorno: ' : 'Sugestão: ') + nomeConta(m.sugestao_conta_id), 'b-azul') : badge('Sem conta', 'b-ambar')}</td>
          <td class="dir num" style="color:var(${m.operacao === 'C' ? '--verde' : '--vermelho'})">${m.operacao === 'D' ? '− ' : ''}${brl(m.valor)}</td>
          <td class="dir"><button class="btn link peq" data-cl="${esc(m.id)}">${m.conta_id ? 'Mudar' : 'Classificar'}</button></td>
        </tr>`).join('')}</tbody></table></div>
      <div class="barra-acao"><span id="cl-cont">Nenhum selecionado</span>
        <button class="btn" id="cl-sug" disabled>Aceitar sugestão</button>
        <button class="btn prim" id="cl-ok" disabled>Classificar selecionados</button></div>`}
      ${rodapeLista('class', mov.length, r.total, 'movimento(s)', `Total: ${brl(r.soma)}`)}
    </div>`;
  ligarMais(el, 'class', recarregar);
  const filtrar = () => { zerarLista('class'); recarregar(); };
  $$('[data-modo]').forEach(b => b.onclick = () => { g.modo = b.dataset.modo; if (g.modo === 'pendentes') g.conta_id = ''; filtrar(); });
  let t; $('#cl-busca').oninput = e => { g.busca = e.target.value; clearTimeout(t); t = setTimeout(filtrar, 450); };
  $('#cl-de').onchange = e => { g.de = e.target.value; filtrar(); };
  $('#cl-ate').onchange = e => { g.ate = e.target.value; filtrar(); };
  const sc = $('#cl-conta'); if (sc) sc.onchange = e => { g.conta_id = e.target.value; filtrar(); };
  if (!mov.length) return;
  const selecionados = () => $$('.sel-cl:checked').map(c => c.value);
  const comSug = ids => ids.filter(id => !S.movClass[id].conta_id && S.movClass[id].sugestao_conta_id);
  const atualizar = () => {
    const ids = selecionados(), soma = ids.reduce((s, id) => s + Number(S.movClass[id].valor), 0);
    $('#cl-cont').textContent = ids.length ? `${ids.length} selecionado(s) · ${brl(soma)}` : 'Nenhum selecionado';
    $('#cl-ok').disabled = !ids.length; $('#cl-sug').disabled = !comSug(ids).length;
  };
  $$('.sel-cl').forEach(c => c.onchange = atualizar);
  $('#cl-todos').onchange = e => { $$('.sel-cl').forEach(c => c.checked = e.target.checked); atualizar(); };
  $$('[data-cl]').forEach(b => b.onclick = () => modalClassificar([b.dataset.cl]));
  $('#cl-ok').onclick = () => modalClassificar(selecionados());
  $('#cl-sug').onclick = async e => {
    const ids = comSug(selecionados()), grupos = {};
    ids.forEach(id => (grupos[S.movClass[id].sugestao_conta_id] ||= []).push(id));
    let n = 0;
    try { await ocupado(e.currentTarget, async () => { for (const [conta_id, lista] of Object.entries(grupos)) n += (await api('movimento_classificar', { ids: lista, conta_id })).alterados; }); }
    catch { recarregar(); return; }
    toast(`${n} movimento(s) classificado(s) pela sugestão.`); recarregar();
  };
}
function modalClassificar(ids) {
  const movs = ids.map(id => S.movClass[id]).filter(Boolean);
  if (!movs.length) return;
  const ops = [...new Set(movs.map(m => m.operacao))];
  const natureza = ops.length === 1 ? (ops[0] === 'C' ? 'entrada' : 'saida') : null;
  const semDoc = movs.some(m => !m.tem_documento), soma = movs.reduce((s, m) => s + Number(m.valor), 0);
  const manual = movs.some(m => m.origem === 'manual'), um = movs.length === 1 ? movs[0] : null;
  const sel = um ? (um.conta_id || um.sugestao_conta_id || '') : '';
  const m = abrirModal({ titulo: 'Classificar', corpo: `
    <p class="small" style="margin:0 0 12px">${um ? `<b>${esc(um.nome || um.titulo || '—')}</b> · ${data(um.data)} · ${um.operacao === 'D' ? 'saída' : 'entrada'} de <b>${brl(um.valor)}</b>`
      : `${movs.length} movimentos · <b>${brl(soma)}</b>`}</p>
    ${!natureza ? '<p class="small" style="color:var(--vermelho);margin:0 0 10px">Há entradas e saídas juntas: só aparecem as contas que servem para as duas.</p>' : ''}
    ${campoContaBusca('mc-conta', sel, listaContasBusca(natureza || 'ambos', natureza === 'entrada', sel), 'Conta *')}
    ${natureza === 'entrada' ? '<p class="small muted" style="margin:-4px 0 8px">Dinheiro de um gasto que voltou (Uber que não entregou, fornecedor que devolveu): escolha a conta do gasto, em "Estorno de despesa". Ela diminui esse gasto no resultado.</p>' : ''}
    <label class="campo">Centro de custo<select id="mc-centro">${optsCentros(um && um.origem === 'manual' ? um.centro_id : '', 'O da conta')}</select></label>
    <label class="check" style="white-space:normal;margin-top:8px"><input type="checkbox" id="mc-regra" ${semDoc ? 'disabled' : ''}>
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
    </div>`;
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
      ${blocoExp('rg-como', 'Como funciona', '<p class="small muted" style="margin:0">A regra por CPF/CNPJ nasce na aba "Classificar", marcando "Sempre que for este CPF/CNPJ". A regra por nome serve para quem muda de CPF/CNPJ ou não tem (ex.: um trecho como "receita federal"). Se duas regras servem, vale a do CPF/CNPJ; entre nomes, o trecho mais longo. Mudar ou desativar uma regra muda também os meses passados (menos o que foi classificado à mão).</p>', false, 'leve')}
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
      ${blocoExp('fs-como', 'Como funciona', '<p class="small muted" style="margin:0">Cada fornecedor tem um saldo: o que a GVH pagou (Pix enviados, reconhecidos pelas regras ou pelo fornecedor escolhido ao classificar) menos o custo dos itens que ele produziu (a partir do dia em que o item foi para produção) e os lançamentos avulsos. Saldo positivo é crédito da GVH no fornecedor; negativo, a GVH está devendo. O rateio do balcão (aluguel, luz, água e internet que a Ruth desconta do crédito na YquisAlpha) é lançado como avulso: desconta do saldo e, no resultado do mês, sai de "29 Fornecedor" e vai para "19 Rateio do balcão". O custo dos itens só aparece quando os pedidos reais estiverem no sistema.</p>', false, 'leve')}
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
