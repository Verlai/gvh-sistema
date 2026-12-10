/* ---------- VENDAS POR MÊS (Ajustes das telas Parte 3): só o Diretor ---------- */
// O banco calcula tudo (api_vendas_mensal, regra da D213) e só responde ao Diretor; aqui só mostra.
const MESES_VENDAS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMesVendas = d => { const [a, m] = String(d || '').slice(0, 7).split('-'); return `${MESES_VENDAS[Number(m) - 1] || '?'} de ${a}`; };
const varVendas = v => v === null || v === undefined ? '<span class="muted">—</span>'
  : `<span class="${Number(v) < 0 ? 'lucro-menos' : 'lucro-mais'}">${Number(v) > 0 ? '+' : ''}${String(v).replace('.', ',')}%</span>`;

rota('vendas', async (_p, el) => {
  definirTopoEm(el, 'Vendas por mês', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  if (!ehDiretor()) { el.innerHTML = '<div class="vazio painel">Só o Diretor vê esta tela.</div>'; return; }
  const r = await api('vendas_mensal');
  const linhas = r.meses.map(m => {
    const a = m.atual, b = m.anterior, y = m.ano_passado;
    const ate = m.parcial ? ` <span class="small muted">(até ${esc(data(m.ate).slice(0, 5))})</span>` : '';
    return `<tr>
      <td><b>${esc(nomeMesVendas(m.mes))}</b>${ate}</td>
      <td class="dir num">${brl(a.vendido)}</td>
      <td class="dir num">${esc(a.pedidos)}</td>
      <td class="dir num">${brl(a.ticket)}<div class="small">${varVendas(m.var_ticket_pct)}</div></td>
      <td class="dir">${varVendas(m.var_anterior_pct)}<div class="small muted num">${brl(b.vendido)}</div></td>
      <td class="dir">${varVendas(m.var_ano_pct)}<div class="small muted num">${brl(y.vendido)}</div></td>
    </tr>`;
  }).join('');
  el.innerHTML = `
    <div class="painel">
      <p class="small muted" style="margin:0 0 12px">Pedidos criados em cada mês, pelo valor total; cancelados e excluídos ficam de fora. No mês atual, as comparações vão até o mesmo dia.</p>
      <div class="tabela-wrap"><table>
        <thead><tr><th>Mês</th><th class="dir">Vendido</th><th class="dir">Pedidos</th><th class="dir">Ticket médio<div class="small muted">vs. mês anterior</div></th>
          <th class="dir">vs. mês anterior</th><th class="dir">vs. mesmo mês do ano passado</th></tr></thead>
        <tbody>${linhas}</tbody></table></div>
    </div>`;
});
