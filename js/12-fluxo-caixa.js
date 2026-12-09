/* Fluxo de caixa (Módulo 6, Parte B; D216–D221): aba "Fluxo de caixa" em "Resultado e plano de contas".
   Saldo do Inter + o que vai entrar − o que vai sair, dia a dia nos próximos 60 dias, agrupado por semana.
   Também a conta a receber avulsa (dinheiro que entra e não vem de pedido). Regras e cálculos no banco (api_fluxo_caixa). */

const DIA_SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaCurto = iso => { const d = new Date(iso + 'T12:00:00'); return `${DIA_SEM[d.getDay()]} ${data(iso).slice(0, 5)}`; };
const valorFluxo = (v, lado) => `<span class="num" style="white-space:nowrap;color:var(${lado === 'saida' ? '--vermelho' : '--verde'})">${lado === 'saida' ? '− ' : '+ '}${brl(v)}</span>`;
const seloFluxo = s => !s ? '' : s.split(' · ').map(p => badge(p, /^Projeção|^Prevista|^A confirmar/.test(p) ? 'b-ambar' : /^Vencida/.test(p) ? 'b-vermelho' : 'b-cinza')).join(' ');

function linhaItemFluxo(i, comData) {
  const desc = i.pedido_id ? `<a href="#/pedido/${esc(i.pedido_id)}">${esc(i.descricao)}</a>` : esc(i.descricao);
  const lado = i.lado || 'entrada';
  return `<tr>${comData ? `<td class="num">${i.data ? data(i.data) : '—'}</td>` : ''}
    <td>${desc} ${seloFluxo(i.selo)}</td>
    <td class="dir">${valorFluxo(i.valor, lado)}</td></tr>`;
}

async function fluxoCaixa(el, chips) {
  const [r, cr] = await Promise.all([api('fluxo_caixa', { dias: 60 }), api('contas_receber', { aba: 'abertas', limite: 100 })]);
  const t = r.totais || {};
  const negativo = Number(t.menor_saldo) < 0;
  const semanas = (r.semanas || []).map((s, i) => {
    const dias = (r.dias || []).filter(d => d.data >= s.ini && d.data <= s.fim);
    const resumo = `<span style="display:inline-flex;justify-content:space-between;flex-wrap:wrap;gap:6px 14px;width:calc(100% - 28px);vertical-align:middle">
      <span>${esc(data(dias[0]?.data || s.ini).slice(0, 5))} a ${esc(data(s.fim).slice(0, 5))}</span>
      <span class="small">${valorFluxo(s.entradas, 'entrada')} &nbsp; ${valorFluxo(s.saidas, 'saida')} &nbsp; saldo ${valorRes(s.saldo_fim)}</span></span>`;
    const comItens = dias.filter(d => d.itens.length);
    const corpo = !comItens.length ? '<div class="small muted">Nada previsto nesta semana.</div>' : comItens.map(d => `
      <div style="margin:0 0 10px">
        <div style="display:flex;justify-content:space-between;gap:10px;padding:4px 0;border-bottom:1px solid var(--linha)">
          <b>${esc(diaCurto(d.data))}</b><span class="small">saldo ${valorRes(d.saldo)}</span></div>
        <table><tbody>${d.itens.map(i => linhaItemFluxo(i, false)).join('')}</tbody></table>
      </div>`).join('');
    return blocoExp('fc-sem-' + s.ini, resumo, corpo, i === 0);
  }).join('');

  const bloco = (chave, titulo, b, nota) => !Number(b.qtd) ? '' : blocoExp(chave,
    `<span style="display:inline-flex;justify-content:space-between;gap:12px;width:calc(100% - 28px);vertical-align:middle"><span>${esc(titulo)} · ${esc(b.qtd)}</span><span class="num">${brl(b.valor)}</span></span>`,
    `<p class="small muted" style="margin:0 0 8px">${esc(nota)}</p><div class="tabela-wrap"><table><thead><tr><th>Vencimento</th><th>O quê</th><th class="dir">Valor</th></tr></thead>
      <tbody>${b.itens.map(i => linhaItemFluxo({ ...i, lado: 'entrada' }, true)).join('')}</tbody></table></div>`, false);

  const fo = r.fornecedores || {};
  el.innerHTML = `
    <div class="painel filtros">${chips}
      ${r.sem_saldo
        ? '<div class="alerta" style="margin-bottom:12px">O saldo do Inter ainda não foi lido. O fluxo começa em R$ 0,00 até a próxima leitura do extrato.</div>'
        : `<p class="small muted" style="margin:0 0 10px">Saldo no Inter lido em ${esc(dataHora(r.saldo_lido_em))}.</p>`}
      <div class="grade g4" style="margin-bottom:14px">
        <div class="cartao-num"><span class="n num">${valorRes(r.saldo_inicial)}</span><span class="muted small">Saldo hoje no Inter</span></div>
        <div class="cartao-num"><span class="n num">${brl(t.entradas)}</span><span class="muted small">Entra em ${esc(r.dias_qtd)} dias</span></div>
        <div class="cartao-num"><span class="n num">${brl(t.saidas)}</span><span class="muted small">Sai em ${esc(r.dias_qtd)} dias</span></div>
        <div class="cartao-num"><span class="n num">${valorRes(t.saldo_final)}</span><span class="muted small">Saldo em ${esc(data(r.ate).slice(0, 5))}${negativo ? ` · menor ${valorRes(t.menor_saldo)} em ${esc(data(t.menor_dia).slice(0, 5))}` : ''}</span></div>
      </div>
      ${Number(fo.qtd) ? `<div class="alerta" style="margin-bottom:12px">${esc(fo.qtd)} fornecedor(es) de Pix na hora com saldo devedor: <b>${brl(fo.valor)}</b> (fora do fluxo). ${fo.lista.map(x => esc(x.nome) + ' ' + brl(x.devendo)).join(' · ')}${fo.previa ? ' <span class="small muted">(conta corrente em prévia)</span>' : ''}</div>` : ''}
      <div class="lista-exp" style="margin-bottom:12px">
        ${bloco('fc-atrasado', 'Atrasado (fora do saldo)', r.atrasado || {}, 'Parcelas e contas a receber vencidas e não pagas. Não entram no saldo; ficam aqui até serem pagas.')}
        ${bloco('fc-semdata', 'Sem data (fora do saldo)', r.sem_data || {}, 'Parcelas sem vencimento (ex.: "a combinar"). Não entram no saldo.')}
      </div>
      <h3 style="margin:6px 0 8px">Semana a semana</h3>
      <div class="lista-exp">${semanas}</div>
      <h3 style="margin:18px 0 8px">Contas a receber avulsas</h3>
      ${blocoContasReceber(cr)}
      ${blocoExp('fc-como', 'Como funciona', `<p class="small muted" style="margin:0">O fluxo começa no <b>saldo do Inter</b> (lido junto com o extrato) e soma, dia a dia, o que vai entrar e sair nos próximos ${esc(r.dias_qtd)} dias. <b>Entra:</b> as parcelas em aberto dos pedidos e os boletos, no vencimento; o cartão, no dia do repasse da Cielo (já sem a taxa prevista); as contas a receber avulsas. <b>Sai:</b> as contas a pagar em aberto, previstas e "A confirmar", no vencimento; a conta vencida e não paga entra hoje. <b>Projeção:</b> as contas "todo mês" e as parcelas que faltam, com o último valor; o salário pela ficha; a comissão e o designer dos próximos períodos pela média dos últimos 3 pagos. Vendas que ainda não aconteceram <b>não entram</b>, por isso o saldo costuma ficar negativo: isso é normal. Parcela atrasada ou sem data fica nos blocos de cima, fora do saldo. O que se deve aos fornecedores de Pix na hora aparece só no aviso.</p>`, false, 'leve')}
    </div>`;
  ligarContasReceber(el, cr);
}

// ---------- conta a receber avulsa (D221) ----------
function blocoContasReceber(cr) {
  const lista = cr.contas || [];
  return `<div style="margin-bottom:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px">
      <span class="small muted">${lista.length ? `${esc(cr.total)} em aberto · ${brl(cr.soma)}` : 'Nenhuma conta a receber em aberto.'}</span>
      <span><button class="btn link peq" id="cr-outras">Recebidas e canceladas</button> <button class="btn peq prim" id="cr-nova">Nova conta a receber</button></span>
    </div>
    ${lista.length ? `<div class="tabela-wrap"><table>
      <thead><tr><th>Vencimento</th><th>O quê</th><th class="dir">Valor</th><th></th></tr></thead>
      <tbody>${lista.map(c => `<tr>
        <td class="num">${data(c.vencimento)}${c.atrasada ? ' ' + badge('Atrasada', 'b-vermelho') : ''}</td>
        <td><b>${esc(c.descricao)}</b><div class="small muted">${esc([c.nome, c.conta_codigo ? c.conta_codigo + ' · ' + c.conta_nome : ''].filter(Boolean).join(' · '))}</div></td>
        <td class="dir num">${brl(c.valor)}</td>
        <td class="dir" style="white-space:nowrap"><button class="btn link peq" data-cr-rec="${esc(c.id)}">Recebida</button>
          <button class="btn link peq" data-cr-ed="${esc(c.id)}">Editar</button>
          <button class="btn link peq" data-cr-can="${esc(c.id)}">Cancelar</button></td></tr>`).join('')}</tbody></table></div>
      ${cr.total > lista.length ? `<p class="small muted">Mostrando ${lista.length} de ${esc(cr.total)}.</p>` : ''}` : ''}
  </div>`;
}
function ligarContasReceber(el, cr) {
  const acha = id => (cr.contas || []).find(c => c.id === id);
  $('#cr-nova', el).onclick = () => modalContaReceber(null);
  $('#cr-outras', el).onclick = () => modalOutrasContasReceber();
  $$('[data-cr-ed]', el).forEach(b => b.onclick = () => modalContaReceber(acha(b.dataset.crEd)));
  $$('[data-cr-rec]', el).forEach(b => b.onclick = () => modalReceberCR(acha(b.dataset.crRec)));
  $$('[data-cr-can]', el).forEach(b => b.onclick = () => modalCancelarCR(acha(b.dataset.crCan)));
}

function modalContaReceber(c) {
  const lista = listaContasBusca('entrada', false, c?.conta_id);
  const m = abrirModal({ titulo: c ? 'Editar conta a receber' : 'Nova conta a receber', corpo: `
    <label class="campo">Descrição *<input type="text" id="cr-desc" maxlength="200" value="${esc(c?.descricao || '')}" placeholder="Ex.: reembolso do frete, venda da guilhotina"></label>
    <div class="linha-form">
      <label class="campo" style="flex:2">De quem<input type="text" id="cr-nome" maxlength="120" value="${esc(c?.nome || '')}"></label>
      <label class="campo">CPF/CNPJ<input type="text" id="cr-doc" maxlength="18" value="${esc(c?.documento || '')}" placeholder="Para dar baixa sozinha"></label>
    </div>
    <div class="linha-form">
      <label class="campo" style="max-width:170px">Valor (R$) *<input type="number" step="0.01" min="0.01" id="cr-valor" value="${esc(c?.valor ?? '')}"></label>
      <label class="campo" style="max-width:190px">Vencimento *<input type="date" id="cr-venc" value="${esc(c?.vencimento || '')}"></label>
    </div>
    <div class="linha-form">${campoContaBusca('cr-conta', c?.conta_id, lista, 'Conta do plano *')}
      <label class="campo">Centro de custo<select id="cr-centro">${optsCentros(c?.centro_id, 'O da conta')}</select></label></div>
    <label class="campo">Observação<input type="text" id="cr-obs" maxlength="500" value="${esc(c?.observacao || '')}"></label>
    <p class="small muted" style="margin:0">Com o CPF/CNPJ, a conta dá baixa sozinha quando o extrato do Inter trouxer uma entrada dessa pessoa com o mesmo valor, até 5 dias do vencimento.</p>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  prepararContaBusca($('#cr-conta', m.el), lista);
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async e => {
    const conta = valorContaBusca($('#cr-conta', m.el));
    const d = { id: c?.id || '', descricao: $('#cr-desc', m.el).value.trim(), nome: $('#cr-nome', m.el).value.trim(), documento: $('#cr-doc', m.el).value.trim(),
      valor: $('#cr-valor', m.el).value, vencimento: $('#cr-venc', m.el).value, conta_id: conta || '', centro_id: $('#cr-centro', m.el).value, observacao: $('#cr-obs', m.el).value.trim() };
    if (!d.descricao) return toast('Escreva a descrição.', true);
    if (!(Number(d.valor) > 0)) return toast('Informe o valor.', true);
    if (!d.vencimento) return toast('Informe o vencimento.', true);
    if (!conta) return toast(conta === null ? 'Conta do plano não encontrada. Escolha uma da lista.' : 'Escolha a conta do plano.', true);
    let r; try { r = await ocupado(e.currentTarget, () => api('conta_receber_salvar', d)); } catch { return; }
    m.fechar(); toast(r.conta?.situacao === 'recebida' ? 'Salva. O extrato já tinha a entrada: a conta ficou recebida.' : 'Conta a receber salva.'); recarregar();
  };
}

async function modalReceberCR(c) {
  if (!c) return;
  let r; try { r = await api('conta_receber_entradas', { id: c.id }); } catch { return; }
  const linhas = r.entradas || [];
  const m = abrirModal({ titulo: 'Marcar como recebida', corpo: `
    <p style="margin:0 0 8px"><b>${esc(c.descricao)}</b> · ${brl(c.valor)} · vence ${data(c.vencimento)}</p>
    <h4 style="margin:10px 0 6px">Entradas do extrato do Inter</h4>
    ${linhas.length ? `<div class="tabela-wrap"><table><tbody>${linhas.map(x => `<tr>
        <td class="num">${data(x.data)}</td><td>${esc(x.descricao || '')}</td><td class="dir num">${brl(x.valor)}</td>
        <td class="dir"><button class="btn peq" data-ent="${esc(x.id)}">É esta</button></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="small muted" style="margin:0">Nenhuma entrada parecida no extrato (valor até 10% diferente, até 15 dias do vencimento).</p>'}
    <h4 style="margin:14px 0 6px">Ou recebida fora do Inter (ex.: dinheiro)</h4>
    <div class="linha-form" style="align-items:flex-end">
      <label class="campo" style="max-width:190px">Data<input type="date" id="crr-data" value="${esc(hoje())}" max="${esc(hoje())}"></label>
      <label class="campo" style="max-width:170px">Valor (R$)<input type="number" step="0.01" min="0.01" id="crr-valor" value="${esc(c.valor)}"></label>
      <div><button class="btn prim" data-manual>Recebida</button></div>
    </div>`,
    rodape: `<button class="btn" data-v>Voltar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  const baixar = async (btn, d) => {
    try { await ocupado(btn, () => api('conta_receber_baixar', { id: c.id, ...d })); } catch { return; }
    m.fechar(); toast('Conta marcada como recebida.'); recarregar();
  };
  m.el.querySelectorAll('[data-ent]').forEach(b => b.onclick = e => baixar(e.currentTarget, { movimento_id: b.dataset.ent }));
  m.el.querySelector('[data-manual]').onclick = e => {
    const dt = $('#crr-data', m.el).value;
    if (!dt) return toast('Informe a data.', true);
    baixar(e.currentTarget, { recebido_em: dt, valor_recebido: $('#crr-valor', m.el).value });
  };
}

function modalCancelarCR(c) {
  if (!c) return;
  const m = abrirModal({ titulo: 'Cancelar conta a receber', corpo: `
    <p style="margin:0 0 8px"><b>${esc(c.descricao)}</b> · ${brl(c.valor)}</p>
    <label class="campo">Motivo *<input type="text" id="crc-mot" maxlength="300"></label>
    <p class="small muted" style="margin:0">A conta sai do fluxo de caixa e fica registrada como cancelada.</p>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn perigo" data-s>Cancelar a conta</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async e => {
    const motivo = $('#crc-mot', m.el).value.trim();
    if (!motivo) return toast('Escreva o motivo.', true);
    try { await ocupado(e.currentTarget, () => api('conta_receber_cancelar', { id: c.id, motivo })); } catch { return; }
    m.fechar(); toast('Conta a receber cancelada.'); recarregar();
  };
}

async function modalOutrasContasReceber() {
  let rec, can;
  try { [rec, can] = await Promise.all([api('contas_receber', { aba: 'recebidas', limite: 50 }), api('contas_receber', { aba: 'canceladas', limite: 50 })]); } catch { return; }
  const tab = (l, recebida) => !l.contas.length ? '<div class="vazio">Nenhuma.</div>' : `<div class="tabela-wrap"><table><tbody>${l.contas.map(c => `<tr>
    <td class="num">${recebida ? data(c.recebido_em) : esc(dataHora(c.cancelado_em))}</td>
    <td><b>${esc(c.descricao)}</b><div class="small muted">${recebida ? (c.recebido_como === 'extrato' ? 'pelo extrato do Inter' : 'fora do Inter') : 'motivo: ' + esc(c.cancelado_motivo || '')}</div></td>
    <td class="dir num">${brl(recebida ? c.valor_recebido : c.valor)}</td>
    <td class="dir">${recebida ? `<button class="btn link peq" data-des="${esc(c.id)}">Desfazer</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    ${l.total > l.contas.length ? `<p class="small muted">Mostrando ${l.contas.length} de ${esc(l.total)}.</p>` : ''}`;
  const m = abrirModal({ titulo: 'Contas a receber: recebidas e canceladas', largo: true, corpo: `
    <h4 style="margin:0 0 6px">Recebidas (${esc(rec.total)})</h4>${tab(rec, true)}
    <h4 style="margin:14px 0 6px">Canceladas (${esc(can.total)})</h4>${tab(can, false)}`,
    rodape: `<button class="btn" data-v>Fechar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelectorAll('[data-des]').forEach(b => b.onclick = async () => {
    if (!await confirmar('Desfazer o recebimento? A conta volta para "em aberto" e entra de novo no fluxo.', 'Desfazer')) return;
    try { await api('conta_receber_baixar', { id: b.dataset.des, desfazer: true }); } catch { return; }
    m.fechar(); toast('Recebimento desfeito.'); recarregar();
  });
}
