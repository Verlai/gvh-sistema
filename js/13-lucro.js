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
        <p class="small muted" style="margin:0 0 10px">Valem <b>só para este lucro estimado</b>: nenhum outro relatório muda (o Resultado do mês continua com o DAS pago). Trocar um valor muda o lucro de todos os pedidos, inclusive os antigos.</p>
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
