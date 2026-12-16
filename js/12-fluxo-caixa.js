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
    <td class="dir">${i.valor === null ? '<span class="small muted">valor só para o Diretor</span>' : valorFluxo(i.valor, lado)}</td></tr>`;
}

const diaMais = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
const fimDoMes = iso => { const [a, m] = iso.split('-').map(Number); return `${iso.slice(0, 7)}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}`; };
async function fluxoCaixa(el, chips) {
  // previsão: começa hoje e vai no máximo 120 dias à frente
  const g = S.cache.filtroFluxo || (S.cache.filtroFluxo = { de: '', ate: '' }), h = hoje(), max = diaMais(h, 119);
  const de = g.de > max ? max : g.de > h ? g.de : h, ate0 = g.ate || fimDoMes(h), ate = ate0 < de ? de : ate0 > max ? max : ate0;
  const dias = Math.round((new Date(ate + 'T12:00:00') - new Date(h + 'T12:00:00')) / 864e5) + 1;
  const [r, cr] = await Promise.all([api('fluxo_caixa', { dias }), api('contas_receber', { aba: 'abertas', limite: 100 })]);
  const lista = (r.dias || []).filter(d => d.data >= de && d.data <= ate), soma = k => lista.reduce((s, d) => s + Number(d[k]), 0);
  const ultimo = lista[lista.length - 1], fo = r.fornecedores || {};
  const atalhos = [['Este mês', ''], ['30 dias', diaMais(h, 29)], ['60 dias', diaMais(h, 59)]];
  const blocosDia = lista.filter(d => d.itens.length).map(d => `
    <div class="fc-dia"><div class="fc-dia-cab"><b>${esc(diaCurto(d.data))}</b><span class="small muted">saldo ${valorRes(d.saldo)}</span></div>
      <table><tbody>${d.itens.map(i => linhaItemFluxo(i, false)).join('')}</tbody></table></div>`);
  const bloco = (chave, titulo, b) => !Number(b.qtd) ? '' : blocoExp(chave,
    `<span style="display:inline-flex;justify-content:space-between;gap:12px;width:calc(100% - 28px);vertical-align:middle"><span>${esc(titulo)} <span class="small muted">· ${esc(b.qtd)}, fora do saldo</span></span><span class="num">${brl(b.valor)}</span></span>`,
    `<div class="tabela-wrap"><table><tbody>${b.itens.map(i => linhaItemFluxo({ ...i, lado: 'entrada' }, true)).join('')}</tbody></table></div>`, false);
  el.innerHTML = `
    <div class="painel filtros">${chips}
      <div class="linha-form" style="align-items:flex-end;margin-bottom:14px">
        <label class="campo" style="max-width:170px">De<input type="date" id="fc-de" min="${h}" max="${max}" value="${esc(de)}"></label>
        <label class="campo" style="max-width:170px">Até<input type="date" id="fc-ate" min="${h}" max="${max}" value="${esc(ate)}"></label>
        <div class="chips" style="margin-bottom:9px">${atalhos.map(([n, b], i) => `<button class="chip ${de === h && ate === (b || fimDoMes(h)) ? 'ativo' : ''}" data-fc="${i}">${n}</button>`).join('')}</div></div>
      ${r.sem_saldo ? '<div class="alerta" style="margin-bottom:12px">O saldo do Inter ainda não foi lido.</div>' : ''}
      <div class="grade g4" style="margin-bottom:14px">
        <div class="cartao-num"><span class="n num">${valorRes(r.saldo_inicial)}</span><span class="muted small">Saldo hoje no Inter</span></div>
        <div class="cartao-num"><span class="n num">${brl(soma('entradas'))}</span><span class="muted small">Entra</span></div>
        <div class="cartao-num"><span class="n num">${brl(soma('saidas'))}</span><span class="muted small">Sai</span></div>
        <div class="cartao-num"><span class="n num">${valorRes(ultimo ? ultimo.saldo : r.saldo_inicial)}</span><span class="muted small">Saldo em ${esc(data(ate).slice(0, 5))}</span></div>
      </div>
      ${fo.previa ? '<div class="alerta" style="margin-bottom:12px">Falta lançar o saldo inicial dos fornecedores, em Contas a pagar › Fornecedores.</div>' : ''}
      ${blocosDia.length ? listaComMais('fc-mais', blocosDia, 15, 'dias') : '<div class="vazio">Nada previsto neste período.</div>'}
      <div class="lista-exp" style="margin-top:12px">
        ${bloco('fc-atrasado', 'A receber com data vencida', r.atrasado || {})}
        ${bloco('fc-semdata', 'A receber sem data', r.sem_data || {})}
        ${blocoExp('fc-avulsas', `Contas a receber avulsas${cr.total ? ` <span class="small muted">· ${esc(cr.total)}</span>` : ''}`, blocoContasReceber(cr), false)}
      </div>
    </div>`;
  const mudar = (a, b) => { g.de = a; g.ate = b; recarregar(); };
  $('#fc-de', el).onchange = e => mudar(e.target.value, ate);
  $('#fc-ate', el).onchange = e => mudar(de === h ? '' : de, e.target.value);
  $$('[data-fc]', el).forEach(b => b.onclick = () => mudar('', atalhos[b.dataset.fc][1]));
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

/* ---------- COBERTURA DO MÊS no Início (D305–D307), só para o Diretor ----------
   cobertura = saldo do Inter + a receber até o fim do mês − a pagar do mês. Negativa: quanto falta. Positiva: lucro do mês.
   O banco calcula (fn_cobertura_mes, a mesma lista do Fluxo de caixa); aqui só mostra. */
function blocoCobertura(c) {
  const saldo = Number(c.saldo), receber = Number(c.receber), pagar = Number(c.pagar), cob = Number(c.cobertura), p = c.partes || {}, sc = c.sem_custo || {};
  const falta = cob < 0, cor = !falta ? '--verde' : -cob <= pagar * 0.2 ? '--ambar' : '--vermelho';
  const total = Math.max(pagar, saldo + receber, 1), larg = v => Math.max(0, Math.min(100, v / total * 100)).toFixed(1) + '%';
  const pedaco = (v, classe, rot) => v > 0 ? `<span class="${classe}" style="width:${larg(v)}" title="${esc(rot)}: ${esc(brl(v))}"></span>` : '';
  const doInter = Math.max(0, Math.min(saldo, pagar)), deReceber = Math.max(0, Math.min(receber, pagar - doInter));
  const livre = Number(c.no_inter);
  const leg = (classe, rot, v) => !(v > 0) ? '' : `<span class="small"><i class="${classe}"></i>${rot} <b class="num">${brl(v)}</b></span>`;
  const linha = (rot, v, sinal) => `<tr><td>${rot}</td><td class="dir num" style="white-space:nowrap">${sinal} ${brl(v)}</td></tr>`;
  const parte = (rot, v) => Number(v) ? `<tr><td class="small muted" style="padding-left:24px">${rot}</td><td class="dir num small muted">${brl(v)}</td></tr>` : '';
  const avisos = [
    c.sem_saldo && 'O saldo do Inter ainda não foi lido: a conta começa em R$ 0,00.',
    Number(sc.qtd) && `${esc(sc.qtd)} ${Number(sc.qtd) === 1 ? 'material sem custo' : 'materiais sem custo'} (${brl(sc.venda)} de venda): o "a pagar" está menor que o real.`,
    c.fornecedor_previa && 'A dívida com os fornecedores é uma prévia, até lançar o saldo inicial de cada um.',
    Number(c.atrasado) && `${brl(c.atrasado)} de parcelas com data vencida fora da conta.`,
    Number(c.sem_data) && `${brl(c.sem_data)} de parcelas sem data fora da conta.`].filter(Boolean);
  return `<div class="cobertura">
    <div class="cobertura-topo"><span><span class="n num" style="color:var(${cor})">${brl(Math.abs(cob))}</span>
        <span class="small muted">${falta ? 'Falta para cobrir as contas do mês' : `Lucro do mês · já no Inter <b class="num">${brl(livre)}</b>`}</span></span>
      <span class="cobertura-inter"><span class="small muted">Saldo no Inter</span> <b class="num">${brl(saldo)}</b>
        <span class="small" style="display:block;color:var(${livre > 0 ? '--verde' : '--ambar'})">${saldo <= 0 ? 'sem saldo' : livre > 0 ? `${brl(saldo - livre)} comprometido` : 'todo comprometido com as contas do mês'}</span></span></div>
    <div class="cobertura-barra">${pedaco(doInter, 'cb-inter', 'Saldo comprometido')}${pedaco(deReceber, 'cb-receber', 'A receber comprometido')}${falta ? pedaco(-cob, 'cb-falta', 'Falta') : pedaco(cob, 'cb-lucro', 'Lucro do mês')}</div>
    <div class="cobertura-leg">${leg('cb-inter', 'Inter', doInter)}${leg('cb-receber', 'A receber', deReceber)}${falta ? leg('cb-falta', 'Falta', -cob) : leg('cb-lucro', 'Lucro', cob)}</div>
    ${blocoExp('cob-conta', `Ver a conta${avisos.length ? ` · ${avisos.length} ${avisos.length === 1 ? 'aviso' : 'avisos'}` : ''}`, `
      <table><tbody>
        ${linha(`Saldo no Inter${c.saldo_em ? ` <span class="small muted">(lido em ${esc(dataHora(c.saldo_em))})</span>` : ''}`, saldo, '')}
        ${linha('A receber até o fim do mês', receber, '+')}
        ${linha('A pagar no mês', pagar, '−')}
        ${parte('Contas a pagar (com as vencidas e as previstas)', p.contas)}
        ${parte('Pró-labore que falta', p.prolabore)}
        ${parte(`DAS projetado (${esc(String(c.das_pct).replace('.', ','))}% das vendas recebidas no mês anterior)`, p.das)}
        ${parte('Despesas futuras que restam (sobra do DAS)', p.reserva)}
        ${parte('Dívida com fornecedores', p.fornecedor)}
        ${parte('Custo dos itens que ainda não foram para produção', p.item_custo)}
        <tr><td><b>${falta ? 'Falta cobrir' : 'Lucro do mês'}</b></td><td class="dir num" style="color:var(${cor})"><b>${brl(Math.abs(cob))}</b></td></tr>
      </tbody></table>
      ${avisos.map(a => `<p class="small" style="margin:6px 0 0;color:var(--ambar)">${a}</p>`).join('')}
      <p class="small" style="margin:8px 0 0"><a href="#/resultado" onclick="abrirFluxoCaixa()">Ver a lista de contas</a></p>`, false, 'leve')}
  </div>`;
}

/* ---------- DESPESAS FUTURAS (D312, D329–D336): a sobra do DAS, para quem edita o financeiro ----------
   DAS real menor que o projetado: a diferença vira um saldo do mês para amortizar ou adiantar contas, controlado como o pró-labore.
   O pagamento é marcado na saída do extrato (Conciliação). O banco calcula tudo (fn_despesas_futuras). */
function blocoDespesasFuturas(p) {
  const total = Number(p.diferenca), usado = Number(p.usado), resta = Number(p.valor);
  return `<button type="button" class="prolabore" onclick="modalDespesasFuturas()" title="Ver os pagamentos do mês">
      <span class="prolabore-topo"><span>Despesas futuras: restam <b class="num">${brl(resta)}</b></span><span class="small muted">usado ${brl(usado)} de ${brl(total)} · ver pagamentos</span></span>
      <span class="prolabore-barra"><span style="width:${Math.min(100, Math.max(0, Math.round(usado / total * 100)))}%;background:var(--verde)"></span></span>
    </button>`;
}
async function modalDespesasFuturas() {
  let r; try { r = await api('despesas_futuras'); } catch { return; }
  const p = r.resumo, passou = Number(p.marcado) - Number(p.diferenca);
  const m = abrirModal({ titulo: `Despesas futuras · ${mesAnoPL(p.mes)}`, largo: true, corpo: `
    <div class="grade g3" style="margin-bottom:14px">
      <div class="cartao-num"><span class="n num">${brl(p.diferenca)}</span><span class="muted small">${p.real === null ? 'DAS ainda não lançado' : `Sobra do DAS · projetado ${brl(p.projetado)}, real ${brl(p.real)}`}</span></div>
      <div class="cartao-num"><span class="n num">${brl(p.usado)}</span><span class="muted small">Usado</span></div>
      <div class="cartao-num"><span class="n num">${brl(p.valor)}</span><span class="muted small">Saldo do mês</span></div>
    </div>
    ${passou > 0 && Number(p.diferenca) > 0 ? `<p class="small muted" style="margin:0 0 10px">Os pagamentos passam ${brl(passou)} da sobra. Essa parte conta como gasto normal.</p>` : ''}
    ${r.pagamentos.length ? `<div class="tabela-wrap"><table><thead><tr><th>Pago em</th><th>Quem</th><th>Marcado por</th><th class="dir">Valor</th><th></th></tr></thead><tbody>
      ${r.pagamentos.map(g => `<tr><td class="num">${data(g.data)}</td><td>${esc(g.quem || '—')}</td><td class="small muted">${esc(g.usuario)}</td><td class="dir num">${brl(g.valor)}</td>
        <td class="dir"><button type="button" class="btn link peq" data-df-tirar="${esc(g.movimento_id)}">Desmarcar</button></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="vazio">Nenhum pagamento marcado neste mês.</div>'}
    ${r.historico.length > 1 ? `<div class="lista-exp" style="margin-top:12px">${blocoExp('df-hist', `Mudanças no DAS · ${r.historico.length}`,
      r.historico.map(h => `<div class="small muted">${dataHora(h.em)} · ${h.real === null ? 'DAS cancelado' : `DAS de ${brl(h.real)}`} · projetado ${brl(h.projetado)}</div>`).join(''), false)}</div>` : ''}`,
    rodape: `<button class="btn" data-v>Fechar</button>${Number(p.valor) > 0 ? '<button class="btn prim" id="df-marcar">Marcar pagamento</button>' : ''}` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  const mb = $('#df-marcar', m.el);
  if (mb) mb.onclick = () => { m.fechar(); abrirExtrato({ operacao: 'D', de: hoje().slice(0, 8) + '01' }); toast('Clique na classificação da saída e em "Usar despesas futuras".'); };
  $$('[data-df-tirar]', m.el).forEach(b => b.onclick = async () => { if (await marcarDespesaFutura(b, b.dataset.dfTirar, false)) m.fechar(); });
}
// marca ou desmarca uma saída do extrato como paga com a sobra do DAS
async function marcarDespesaFutura(btn, id, usar) {
  let r; try { r = await ocupado(btn, () => api('despesas_futuras_marcar', { movimento_id: id, usar })); } catch { return false; }
  toast(`${usar ? 'Marcado' : 'Desmarcado'}. Restam ${brl(r.resumo.valor)} de despesas futuras.`); recarregar();
  return true;
}
// no extrato: selo da saída marcada; a dividida não tem edição na linha, então mostra o botão
function seloDespesaFutura(m) {
  if (m.sobra_das === 'usada') return `<div>${badge('Despesas futuras', 'b-cinza')}${m.sobra_das_mes ? ` <button type="button" class="btn link peq" onclick="marcarDespesaFutura(this, '${esc(m.id)}', false)">Desmarcar</button>` : ''}</div>`;
  return m.sobra_das === 'pode' && m.partes ? `<div>${botaoDespesaFutura(m)}</div>` : '';
}
const botaoDespesaFutura = m => m.sobra_das === 'pode' ? `<button type="button" class="btn link peq" onclick="marcarDespesaFutura(this, '${esc(m.id)}', true)">Usar despesas futuras</button>` : '';
