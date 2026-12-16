/* ---------- VENDAS POR MÊS (D237, D322): gráfico de colunas; só o Diretor ---------- */
// O banco calcula tudo (api_vendas_mensal, regra da D213) e só responde ao Diretor; aqui só mostra.
const MESES_VENDAS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMesVendas = d => { const [a, m] = String(d || '').slice(0, 7).split('-'); return `${MESES_VENDAS[Number(m) - 1] || '?'} de ${a}`; };
const mesCurtoVendas = d => MESES_VENDAS[Number(String(d).slice(5, 7)) - 1].slice(0, 3);
// "8% a mais que em novembro"; sem base de comparação, nada
const compararVendas = (pct, com) => pct === null || pct === undefined ? '' : Number(pct) === 0 ? `Igual a ${com}`
  : `<b class="${Number(pct) < 0 ? 'lucro-menos' : 'lucro-mais'}">${String(Math.abs(Number(pct))).replace('.', ',')}% a ${Number(pct) < 0 ? 'menos' : 'mais'}</b> que ${com}`;

// os três números do topo: clicar troca o gráfico
const pctVendas = (a, b) => Number(b) > 0 && a !== null && a !== undefined ? Math.round((Number(a) / Number(b) - 1) * 1000) / 10 : null;
const MEDIDAS_VENDAS = { vendido: ['Vendido', v => brl(v)], pedidos: ['Pedidos', v => String(v)], ticket: ['Ticket médio', v => v === null || v === undefined ? '—' : brl(v)] };

rota('vendas', async (_p, el) => {
  definirTopoEm(el, 'Vendas por mês', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  if (!ehDiretor()) { el.innerHTML = '<div class="vazio painel">Só o Diretor vê esta tela.</div>'; return; }
  const r = await api('vendas_mensal');
  // do mais antigo para o atual; os meses vazios do começo saem, mas ficam pelo menos 6 no gráfico
  const todos = [...r.meses].reverse(), prim = todos.findIndex(m => Number(m.atual.pedidos) > 0);
  const meses = todos.slice(Math.min(prim < 0 ? todos.length : prim, Math.max(0, todos.length - 6)));
  const desenhar = () => {
    const sel = meses.find(m => m.mes === S.cache.mesVendas) || meses[meses.length - 1], a = sel.atual;
    const nomeAnt = nomeMesVendas(sel.mes_anterior || new Date(Number(sel.mes.slice(0, 4)), Number(sel.mes.slice(5, 7)) - 2, 15).toISOString().slice(0, 10)).split(' de ')[0];
    const med = MEDIDAS_VENDAS[S.cache.medidaVendas] ? S.cache.medidaVendas : 'vendido', [nomeMed, fmt] = MEDIDAS_VENDAS[med];
    const max = Math.max(...meses.map(m => Number(m.atual[med]) || 0), 1);
    const frases = [compararVendas(pctVendas(a[med], (sel.anterior || {})[med]), `${sel.parcial ? 'no mesmo período de' : 'em'} ${nomeAnt}`),
      compararVendas(pctVendas(a[med], (sel.ano_passado || {})[med]), sel.parcial ? 'no mesmo período do ano passado' : 'no mesmo mês do ano passado')].filter(Boolean);
    el.innerHTML = `
      <div class="painel">
        <div class="painel-cab"><h2>${esc(nomeMesVendas(sel.mes).replace(/^./, c => c.toUpperCase()))}${sel.parcial ? ` <span class="small muted">até ${esc(data(sel.ate).slice(0, 5))}</span>` : ''}</h2></div>
        <div class="grade g3">
          ${Object.entries(MEDIDAS_VENDAS).map(([k, [nome, f]]) => `<button type="button" class="cartao-num cartao-filtro ${k === med ? 'ativo' : ''}" data-med="${k}" aria-pressed="${k === med}">
            <span class="n num">${esc(f(a[k]))}</span><span class="muted small">${nome}</span></button>`).join('')}
        </div>
        ${frases.length ? `<p class="small" style="margin:12px 0 0">${nomeMed}: ${frases.join(' · ')}</p>` : ''}
        <div class="gv" role="group" aria-label="${nomeMed} por mês">${meses.map(m => { const v = Number(m.atual[med]) || 0, on = m === sel;
          return `<button type="button" class="gv-col ${on ? 'ativo' : ''}" data-mes="${esc(m.mes)}" aria-pressed="${on}" aria-label="${esc(nomeMesVendas(m.mes))}: ${esc(fmt(m.atual[med]))}">
            <span class="gv-dica">${esc(med === 'pedidos' ? pedQtd(v) : fmt(m.atual[med]))}</span>
            <span class="gv-area"><span class="gv-barra" style="height:${v > 0 ? Math.max(2, v / max * 100).toFixed(1) : 0}%"></span></span>
            <span class="gv-mes">${esc(mesCurtoVendas(m.mes))}${m.mes.slice(5, 7) === '01' || m === meses[0] ? `<br>${esc(m.mes.slice(0, 4))}` : ''}</span></button>`; }).join('')}</div>
        ${blocoExp('vendas-tabela', 'Ver em tabela', `<div class="tabela-wrap"><table><thead><tr><th>Mês</th><th class="dir">Vendido</th><th class="dir">Pedidos</th><th class="dir">Ticket médio</th></tr></thead>
          <tbody>${[...meses].reverse().map(m => `<tr><td>${esc(nomeMesVendas(m.mes))}</td><td class="dir num">${brl(m.atual.vendido)}</td><td class="dir num">${esc(m.atual.pedidos)}</td><td class="dir num">${m.atual.ticket === null || m.atual.ticket === undefined ? '—' : brl(m.atual.ticket)}</td></tr>`).join('')}</tbody></table></div>`, false, 'leve')}
      </div>`;
    $$('[data-med]', el).forEach(b => b.onclick = () => { S.cache.medidaVendas = b.dataset.med; desenhar(); const n = $(`[data-med="${b.dataset.med}"]`, el); if (n) n.focus(); });
    $$('[data-mes]', el).forEach(b => b.onclick = () => { S.cache.mesVendas = b.dataset.mes; desenhar(); const n = $(`[data-mes="${b.dataset.mes}"]`, el); if (n) n.focus(); });
  };
  desenhar();
});
