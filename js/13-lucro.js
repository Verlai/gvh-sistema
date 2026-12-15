/* ---------- LUCRO POR PEDIDO (D223–D228): aba em "Resultado e contas", só para o Diretor ---------- */
// o banco calcula na hora e só responde ao Diretor; aqui só mostra
const ehDiretor = () => !!(S.usuario && S.usuario.perfil === 'diretor');

async function lucroPedidos(el, chips) {
  const f = S.cache.filtroRes;
  if (!f.mesLucro) f.mesLucro = f.mes || hoje().slice(0, 7);
  const r = await api('lucro_pedidos', { mes: f.mesLucro, limite: limLista('lucro') });
  const rs = r.resumo || {}, par = r.parametros || {};
  const pctTxt = v => v === null || v === undefined ? '—' : String(v).replace('.', ',') + '%';
  const NOME_PAR = { lucro_das_pct: 'DAS estimado', lucro_minimo_pct: 'Lucro mínimo' };
  const pedidos = r.pedidos.map(p => blocoExp('lucro-p-' + p.id,
    `<span style="display:inline-flex;justify-content:space-between;gap:12px;width:calc(100% - 28px);vertical-align:middle;flex-wrap:wrap">
       <span><b>#${esc(p.numero)}</b> · ${esc(p.cliente || 'Sem cliente')} <span class="small muted">· ${esc(p.vendedor || '')} · ${data(p.criado_em)}</span></span>
       ${linhaLucro(p.lucro, 'p' + p.id)}</span>`,
    `<table><thead><tr><th>Material</th><th class="dir">Venda</th><th class="dir">Lucro</th></tr></thead><tbody>
      ${p.itens.map((i, n) => `<tr><td>${esc(i.descricao)}</td><td class="dir num">${brl(i.venda)}</td><td class="dir">${linhaLucro(i, 'p' + p.id + '-' + n)}</td></tr>`).join('')}
      ${Number(p.lucro.frete) ? `<tr><td class="muted">Frete</td><td class="dir num">${brl(p.lucro.frete)}</td><td></td></tr>` : ''}
    </tbody></table>
    <p class="small" style="margin:8px 0 0"><a href="#/pedido/${p.id}">Abrir o pedido</a></p>`, false)).join('');
  el.innerHTML = `
    <div class="painel filtros">${chips}
      <div class="linha-form" style="margin-bottom:12px">
        <label class="campo" style="max-width:220px">Mês (pedidos criados)<input type="month" id="lucro-mes" value="${esc(f.mesLucro)}"></label>
      </div>
      <div class="grade g4" style="margin-bottom:14px">
        <div class="cartao-num"><span class="n num ${Number(rs.lucro) < 0 ? 'lucro-menos' : 'lucro-mais'}">${brl(rs.lucro)}</span><span class="muted small">Lucro estimado (${pctTxt(rs.pct)})</span></div>
        <div class="cartao-num"><span class="n num">${brl(rs.venda)}</span><span class="muted small">Vendas · ${esc(rs.pedidos_qtd || 0)} pedido(s)</span></div>
        <div class="cartao-num"><span class="n num lucro-menos">${brl(rs.descontado)}</span><span class="muted small">Descontado (custo, comissão, designer, Cielo, DAS)</span></div>
        <div class="cartao-num ${Number(rs.sem_custo_qtd) ? 'alerta-num' : ''}"><span class="n num">${esc(rs.sem_custo_qtd || 0)}</span><span class="muted small">Materiais sem custo (o lucro deles fica de fora)</span></div>
      </div>
      <div class="lista-exp">${pedidos || '<div class="vazio">Nenhum pedido criado neste mês.</div>'}</div>
      ${rodapeLista('lucro', r.pedidos.length, r.total, 'pedido(s), do menor lucro para o maior')}
      <div style="margin-top:16px">${blocoExp('lucro-par', 'Parâmetros do lucro', `
        <p class="small muted" style="margin:0 0 10px">O DAS vale para este lucro estimado e para o <b>DAS projetado</b> da cobertura e do Fluxo de caixa; o Resultado do mês continua com o DAS pago. Trocar um valor muda o lucro de todos os pedidos, inclusive os antigos.</p>
        <form id="lucro-par-form" class="linha-form" style="align-items:flex-end">
          <label class="campo" style="max-width:200px">DAS estimado (%)<input type="text" inputmode="decimal" name="das_pct" value="${esc(String(par.das_pct ?? '').replace('.', ','))}"></label>
          <label class="campo" style="max-width:200px">Lucro mínimo (%)<input type="text" inputmode="decimal" name="minimo_pct" value="${esc(String(par.minimo_pct ?? '').replace('.', ','))}"></label>
          <button class="btn prim" type="submit" style="margin-bottom:6px">Salvar</button>
        </form>
        <p class="small muted" style="margin:6px 0 0">DAS de 14% é prévia até o contador confirmar. Abaixo do lucro mínimo, a % fica âmbar.</p>
        ${r.historico.length ? `<div style="margin-top:12px"><b class="small">Alterações</b>${r.historico.map(h =>
          `<div class="small muted">${dataHora(h.em)} · ${esc(h.usuario || '')} · ${esc(NOME_PAR[h.chave] || h.chave)}: ${esc(String(h.antes ?? '—').replace('.', ','))}% → ${esc(String(h.depois).replace('.', ','))}%</div>`).join('')}</div>` : ''}`, false)}</div>
      ${blocoExp('lucro-como', 'Como funciona', `<p class="small muted" style="margin:0">Lucro estimado = venda − custo do fornecedor − comissão − designer − taxa da Cielo − DAS estimado. Despesas fixas (aluguel, salários) não entram. Cada material recebe a sua parte do desconto; o frete fica só no pedido. Até o pagamento, a comissão usa a % do vendedor, o designer usa o valor do tipo de arte e o cartão usa a taxa Visa/Master à vista. Material sem custo mostra "Sem custo ainda".</p>`, false)}
    </div>`;
  $('#lucro-mes').onchange = e => { if (e.target.value) { f.mesLucro = e.target.value; zerarLista('lucro'); recarregar(); } };
  ligarMais(el, 'lucro', recarregar);
  $('#lucro-par-form').onsubmit = async e => {
    e.preventDefault();
    const b = e.target.querySelector('button');
    await ocupado(b, async () => { await api('lucro_parametros_salvar', formDados(e.target)); toast('Parâmetros salvos.'); recarregar(); });
  };
}

/* ---------- PRÓ-LABORE (D308–D316): saldo no Início e janela com os gastos, só para o Diretor ---------- */
// o banco só manda estes números para o Diretor; toda saída em conta "pessoal" do plano abate sozinha
const mesAnoPL = m => String(m || '').slice(5, 7) + '/' + String(m || '').slice(0, 4);
function blocoProlabore(p) {
  const valor = Number(p.valor), usado = Number(p.usado), saldo = Number(p.saldo), aberto = Number(p.aberto);
  const cor = { zerado: '--vermelho', baixo: '--ambar' }[p.nivel] || '--verde';
  const frase = saldo < 0 ? `Passou <b class="num">${brl(-saldo)}</b> do pró-labore` : `Pró-labore: restam <b class="num">${brl(saldo)}</b>`;
  return `<button type="button" class="prolabore" onclick="modalProlabore()" title="Ver os gastos do mês">
      <span class="prolabore-topo"><span style="color:var(${cor})">${frase}</span><span class="small muted">gasto ${brl(usado)} de ${brl(valor)} · ver gastos</span></span>
      <span class="prolabore-barra"><span style="width:${Math.min(100, Math.max(0, Math.round(usado / valor * 100)))}%;background:var(${cor})"></span></span>
      ${aberto > 0 ? `<span class="small" style="color:var(${aberto > saldo ? '--vermelho' : '--texto-2'})">Contas pessoais a pagar até o fim do mês: ${brl(aberto)}${aberto > saldo ? ' (mais que o saldo)' : ''}</span>` : ''}
    </button>`;
}

async function modalProlabore(mes) {
  let r; try { r = await api('prolabore', { mes: mes || '' }); } catch { return; }
  const p = r.resumo, atual = r.mes === hoje().slice(0, 7);
  const tabela = (itens, rotData, campo) => `<div class="tabela-wrap"><table><thead><tr><th>${rotData}</th><th>Quem</th><th>Conta</th><th class="dir">Valor</th></tr></thead><tbody>
    ${itens.map(g => `<tr><td class="num">${data(g[campo])}</td><td>${esc(g.quem || '')}${g.origem === 'fora do extrato' ? ' <span class="small muted">(fora do extrato)</span>' : ''}</td>
      <td class="small">${esc(g.conta)}</td><td class="dir num">${brl(g.valor)}</td></tr>`).join('')}</tbody></table></div>`;
  const m = abrirModal({ titulo: `Pró-labore · ${mesAnoPL(r.mes)}`, largo: true, corpo: `
    <label class="campo" style="max-width:200px">Mês<input type="month" id="pl-mes" max="${esc(hoje().slice(0, 7))}" value="${esc(r.mes)}"></label>
    ${p ? `<div class="grade g3" style="margin-bottom:14px">
      <div class="cartao-num"><span class="n num">${brl(p.valor)}</span><span class="muted small">Pró-labore do mês</span></div>
      <div class="cartao-num"><span class="n num">${brl(p.usado)}</span><span class="muted small">Gasto</span></div>
      <div class="cartao-num ${Number(p.saldo) < 0 ? 'alerta-num' : ''}"><span class="n num">${brl(p.saldo)}</span><span class="muted small">${Number(p.saldo) < 0 ? 'Passou do valor' : 'Saldo'}</span></div>
    </div>` : '<div class="alerta" style="margin-bottom:12px">O pró-labore ainda não era controlado neste mês. Abaixo, só os gastos pessoais.</div>'}
    ${r.gastos.length ? tabela(r.gastos, 'Pago em', 'data') : '<div class="vazio">Nenhum gasto pessoal neste mês.</div>'}
    <div class="lista-exp" style="margin-top:12px">
      ${r.abertas.length ? blocoExp('pl-abertas', `Contas pessoais a pagar · ${r.abertas.length}`, tabela(r.abertas, 'Vence', 'vencimento'), false) : ''}
      ${atual ? blocoExp('pl-valor', 'Mudar o valor', `
        <div class="linha-form" style="align-items:flex-end"><label class="campo" style="max-width:200px">Valor (R$)<input type="number" step="0.01" min="0.01" id="pl-valor" value="${esc(p?.valor ?? '')}"></label>
          <button class="btn prim" id="pl-salvar" style="margin-bottom:6px;flex:0 0 auto">Salvar</button></div>
        <p class="small muted" style="margin:0 0 8px">Vale deste mês em diante. Os meses anteriores não mudam.</p>
        ${r.historico.map(h => `<div class="small muted">${dataHora(h.em)} · ${esc(h.usuario || 'valor inicial')} · desde ${esc(h.mes)}: ${brl(h.valor)}</div>`).join('')}`, false) : ''}
      ${blocoExp('pl-como', 'Como funciona', `<p class="small muted" style="margin:0">Toda saída do Inter classificada em conta do plano com o selo "Pró-labore" abate o saldo sozinha. Conta pessoal marcada como paga fora do extrato também abate. Dinheiro devolvido volta para o saldo. O saldo recomeça todo mês: a sobra e o excesso não passam para o mês seguinte. Para marcar uma conta do plano como pessoal, abra Resultado e contas › Plano de contas.</p>`, false, 'leve')}
    </div>`,
    rodape: '<button class="btn" data-v>Fechar</button>' });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  $('#pl-mes', m.el).onchange = e => { if (e.target.value) { m.fechar(); modalProlabore(e.target.value); } };
  const salvar = $('#pl-salvar', m.el);
  if (salvar) salvar.onclick = async e => {
    const valor = $('#pl-valor', m.el).value;
    if (!(Number(valor) > 0)) return toast('Informe um valor maior que zero.', true);
    try { await ocupado(e.currentTarget, () => api('prolabore_salvar', { valor })); } catch { return; }
    m.fechar(); toast('Pró-labore salvo.'); recarregar();
  };
}
