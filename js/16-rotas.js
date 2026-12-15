/* ---------- MONTAR ROTA (Módulo 5, Parte A2a; versão 2 no jeito da Lalamove, D263–D266) ----------
   Aba "Montar rota" da Expedição (Gabriel, Diretor e Fátima: perfis.monta_rota).
   O mapa do Google ocupa a tela, só com os pinos numerados (sem linha nem caminho pelas ruas, D265).
   À esquerda, o painel da rota: paradas 1, 2, 3 e "Adicionar destino" (pedido, balcão, fornecedor ou endereço).
   A janelinha de pedidos (Produção, Despachado, Expedição) flutua: arrasta-se pela barra e minimiza.
   "Ver rotas lado a lado" esconde o mapa e mostra as rotas em colunas.
   Tudo o que é regra fica no banco (fn_rota_cards, fn_rota_sync, fn_rota_json); aqui só mostra e coleta.
   A3a (D272, D279, D280): preço de Moto e Carro pela Lalamove 1,5 s depois da última mudança (o banco guarda 5 min
   e segura o limite por minuto); "Mais veículos" só ao clicar; no máximo 16 paradas; endereço fora do alcance apagado.
   A3b (D283–D290): "Chamar" (agora ou agendado, confirmando o preço), "Chamada por fora", rota chamada travada com
   situação, link de rastreio, "Atualizar situação" e "Cancelar"; saldo da carteira no painel. */
const RT = () => (S.cache.rt ||= { modo: 'mapa', rota: null, aba: 'expedicao', busca: '', jan: null });
let rtEl = null, rtDados = null, rtArrasto = null;

rota('rotas', async (_p, el) => {
  if (!pode('monta_rota')) throw new Error('Seu perfil não monta rotas.');
  rtEl = el;
  definirTopoEm(el, 'Expedição e entrega', `<button class="btn" onclick="rtTrocarModo()">${RT().modo === 'lado' ? 'Ver mapa' : 'Ver rotas lado a lado'}</button><button class="btn" onclick="recarregar()">Atualizar</button>`);
  rtDesenhar(await api('rotas_montar'));
});
function rtTrocarModo() { RT().modo = RT().modo === 'lado' ? 'mapa' : 'lado'; recarregar(); }

// toda ação devolve a tela inteira (api_rotas_montar); desenha sem buscar de novo
async function rtAcao(acao, dados, btn) {
  const r = await ocupado(btn, () => api(acao, dados));
  rtDesenhar(r);
  return r;
}

/* ---------- leitura dos dados ---------- */
// etapa do pedido para as abas da janelinha: a menos adiantada entre os itens que importam para a rota.
// Os rótulos vêm prontos do banco (fn_rota_item_local): "… em produção", "Despachado…", "<fornecedor> (buscar)", "Balcão".
const rtEtapa = c => c.lugares.some(l => /em produção$/.test(l.rotulo)) ? 'em_producao'
  : c.lugares.some(l => /^Despachado|\(buscar\)$/.test(l.rotulo)) ? 'despachado' : 'expedicao';
const RT_ABAS = [['em_producao', 'Produção'], ['despachado', 'Despachado'], ['expedicao', 'Expedição']];
const rtRotulo = l => String(l.rotulo).replace(/ \(buscar\)$/, ' · buscar');
const rtLugares = c => c.lugares.map(l => rtRotulo(l) + (c.lugares.length > 1 || l.n > 1 ? ` (${l.n})` : '')).join(' · ');
const rtCurto = t => String(t || '').split(' · ').slice(0, 2).join(' · ');
const rtPrimeiro = t => String(t || '').split(' · ')[0];
function rtLugarParada(p) {
  if (p.lugar === 'balcao') return 'Balcão GVH';
  if (p.lugar === 'fornecedor') return p.titulo.replace(/^(Buscar na|Levar para a) /, '');
  if (p.lugar === 'postagem') return 'Melhor Envio · ' + rtPrimeiro(p.endereco);
  return rtCurto(p.endereco) || 'sem endereço';
}
function rtFazerParada(p) {
  const nums = (p.pedidos || []).map(x => '#' + x.numero).join(', ');
  if (p.acao === 'retirar' && p.lugar === 'fornecedor') return `Buscar · ${(p.pedidos || []).length} entrega · ${(p.retiradas || []).length} retirada`;
  if (p.acao === 'retirar' && p.lugar === 'balcao') return 'Retirar · ' + (nums || 'nenhum pedido') + (p.observacao ? ' · ' + p.observacao : '');
  if (p.lugar === 'cliente' && p.pedido_id) return `#${p.pedidos?.[0]?.numero || ''} · ${p.pedidos?.[0]?.cliente || ''}`;
  if (p.lugar === 'postagem') return 'Postar · ' + nums;
  return (p.acao === 'retirar' ? 'Retirar' : 'Deixar') + (p.observacao ? ' · ' + p.observacao : '');
}
const rtTodas = r => [...(r?.rotas || []), ...(r?.chamadas || [])];
// pedido incompleto da parada de entrega (D295); o texto vem pronto do banco
const rtIncompleto = (ro, p) => p.acao === 'entregar' && p.pedido_id ? (ro.incompletos || []).find(x => x.pedido_id === p.pedido_id)?.texto || null : null;
const hora = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
function rtParada(id) {
  for (const ro of rtTodas(rtDados)) { const p = ro.paradas.find(x => x.id === id); if (p) return Object.assign({ _rota: ro }, p); }
  return null;
}

/* ---------- desenho ---------- */
function rtDesenhar(r) {
  const el = rtEl; if (!el) return;
  rtDados = r;
  const st = RT();
  if (!rtTodas(r).some(x => x.id === st.rota)) st.rota = r.rotas[0]?.id || r.chamadas?.[0]?.id || null;
  el.innerHTML = `${abasExpedicao('rotas')}
    <div class="rt2 rt2-${st.modo}" data-rt-area>
      ${st.modo === 'lado' ? rtHtmlColunas(r) : `<div class="rt-mapa-slot"></div><div class="rt-painel">${rtHtmlPainel(r)}</div>`}
      ${rtHtmlJanela(r)}
    </div>`;
  rtLigar(el, r);
  if (st.modo === 'mapa') { rtMapa($('.rt-mapa-slot', el), rtTodas(r).find(x => x.id === st.rota)); rtCotarDepois(st.rota); }
}

// janelinha de pedidos (D264)
function rtHtmlJanela(r) {
  const st = RT(), j = st.jan || {}, b = st.busca.trim().toLowerCase();
  const porAba = Object.fromEntries(RT_ABAS.map(([k]) => [k, r.cards.filter(c => rtEtapa(c) === k)]));
  if (!porAba[st.aba]) st.aba = 'expedicao';
  const lista = porAba[st.aba].filter(c => !b || String(c.numero).toLowerCase().includes(b) || String(c.cliente || '').toLowerCase().includes(b));
  const pos = j.x != null ? `left:${j.x}px;top:${j.y}px` : 'right:12px;top:12px';
  if (j.min) return `<div class="rt-jan min" data-rt-jan style="${pos}"><div class="rt-jan-barra" data-rt-jan-barra>
      <span>⠿ Pedidos (${r.cards.length})</span><button type="button" class="btn link peq" data-rt-jan-min title="Abrir">▢</button></div></div>`;
  return `<div class="rt-jan" data-rt-jan style="${pos}">
      <div class="rt-jan-barra" data-rt-jan-barra title="Arraste para mudar de lugar"><span>⠿ Pedidos</span>
        <button type="button" class="btn link peq" data-rt-jan-min title="Minimizar">–</button></div>
      <div class="rt-jan-abas chips">${RT_ABAS.map(([k, n]) => `<button type="button" class="chip ${st.aba === k ? 'ativo' : ''}" data-rt-aba-ped="${k}">${n} ${porAba[k].length}</button>`).join('')}</div>
      <input type="search" class="rt-busca" data-rt-busca placeholder="Nº ou cliente" value="${esc(st.busca)}" aria-label="Buscar pedido">
      <div class="rt-jan-lista" data-rt-solta="fora" title="Solte aqui uma entrega para tirar da rota">
        ${lista.length ? lista.map(rtHtmlLinha).join('') : `<div class="vazio small">${st.aba === 'em_producao' ? 'Nenhum pedido em produção chega ou entrega hoje.' : 'Nenhum pedido aqui.'}</div>`}
      </div>
      <div class="small muted rt-legenda"><span class="rt-cor atrasado"></span>atrasado <span class="rt-cor hoje"></span>hoje <span class="rt-cor depois"></span>depois</div>
    </div>`;
}
function rtHtmlLinha(c) {
  const dica = [c.cliente, rtLugares(c), c.melhor_envio ? 'Vai pelo Melhor Envio (aba Melhor Envio)' : c.endereco, c.fora_alcance ? 'Fora do alcance da Lalamove' : '',
    c.falta_pagamento ? (c.falta_valor ? 'Falta ' + brl(c.falta_valor) : 'Falta pagamento') : '', c.entrega ? 'Entrega ' + data(c.entrega) : ''].filter(Boolean).join('\n');
  return `<div class="rt-lin prazo-${esc(c.prazo)} ${c.rota_id ? 'na-rota' : ''} ${c.melhor_envio || c.fora_alcance ? 'em-uso' : ''}" draggable="${c.melhor_envio || c.rota_chamada ? 'false' : 'true'}" data-rt-card="${esc(c.id)}" title="${esc(dica)}">
      <div class="rt-lin-1"><b>#${esc(c.numero)}</b><span class="cortar">${esc(c.cliente || '')}</span>
        ${c.falta_pagamento ? '<span class="rt-ico" title="Falta pagamento">$</span>' : ''}${c.melhor_envio ? '<span class="rt-ico me" title="Melhor Envio">ME</span>' : ''}</div>
      <div class="rt-lin-2 cortar">${esc(rtLugares(c))}${c.rota_id ? ` · <b>${esc(c.rota_nome)}</b>${c.rota_chamada ? ' (chamada)' : ''}` : ''}</div>
      ${c.melhor_envio ? '<div class="rt-lin-2">Melhor Envio</div>' : ''}
      ${c.fora_alcance && !c.melhor_envio ? '<div class="rt-lin-2 rt-semponto">Fora do alcance da Lalamove</div>' : ''}
    </div>`;
}

// painel da rota (D263)
function rtHtmlPainel(r) {
  const st = RT(), ro = rtTodas(r).find(x => x.id === st.rota);
  return `<div class="chips rt-abas-rota">${r.rotas.map(x => `<button type="button" class="chip ${x.id === st.rota ? 'ativo' : ''}" data-rt-aba="${esc(x.id)}">${esc(x.nome)}</button>`).join('')}
      <button type="button" class="chip" data-rt-nova title="Nova rota">+</button>
      ${(r.chamadas || []).map(x => `<button type="button" class="chip rt-aba-chamada ${x.id === st.rota ? 'ativo' : ''}" data-rt-aba="${esc(x.id)}" title="${esc(x.chamada.status_txt)}"><span class="rt-bola sit-${esc(x.situacao)}"></span>${esc(x.nome)}</button>`).join('')}</div>
    ${ro ? (ro.situacao === 'rascunho' ? rtHtmlRota(ro) : rtHtmlChamada(ro)) : '<div class="vazio small">Crie uma rota no "+" e arraste os pedidos para ela.</div>'}
    ${rtHtmlSaldo(r.saldo)}`;
}
function rtHtmlSaldo(s) {
  if (!s || s.valor == null) return '<div class="small muted rt-saldo">Carteira da Lalamove: saldo ainda não avisado</div>';
  const baixo = +s.valor < +s.minimo;
  return `<div class="small rt-saldo ${baixo ? 'rt-semponto' : 'muted'}" title="Último saldo que a Lalamove avisou">Carteira da Lalamove: <b>${esc(brl(s.valor))}</b>${s.em ? ' · ' + esc(dataHora(s.em)) : ''}${baixo ? ' · recarregar no aplicativo' : ''}</div>`;
}
function rtHtmlParada(p, n, rotaId, fora, travada) {
  const semPonto = p.lat == null || fora;
  const tira = !travada && ((p.lugar === 'cliente' && p.pedido_id) || p.manual || p.acao === 'retirar');
  return `<div class="rt-par ${semPonto ? 'sem-ponto' : p.avisos.length ? 'com-aviso' : 'acao-' + esc(p.acao)}" draggable="${travada ? 'false' : 'true'}" data-rt-parada="${esc(p.id)}" data-rota="${esc(rotaId)}" title="${travada ? 'Clique para ver o detalhe' : 'Arraste para mudar a ordem; clique para ver o detalhe'}">
      <span class="rt-num">${n}</span>
      <div class="rt-par-txt"><div class="cortar">${esc(rtLugarParada(p))}</div>
        <div class="small muted cortar">${esc(rtFazerParada(p))}</div>
        ${fora ? '<div class="small rt-semponto">Fora do alcance da Lalamove</div>'
          : semPonto ? `<div class="small rt-semponto">Não aparece no mapa · <button type="button" class="btn link peq" data-rt-corrigir="${esc(p.id)}">corrigir</button></div>` : ''}
        ${!p.telefone && !semPonto && !travada ? '<div class="small rt-aviso cortar" title="O motoboy vai ligar para o balcão">Sem telefone · usando o do balcão</div>' : ''}
        ${p._inc ? `<div class="small rt-aviso cortar" title="${esc(p._inc)}">${esc(p._inc)}</div>` : ''}
        ${p._est ? `<div class="small ${p._est.estado === 'falhou' ? 'rt-semponto' : 'rt-feita'}">${p._est.estado === 'falhou' ? 'Não entregue' : p.acao === 'retirar' ? 'Retirado' : 'Concluída'}${p._est.em ? ' · ' + esc(hora(p._est.em)) : ''}</div>` : ''}
        ${p.avisos.length ? `<div class="small rt-aviso cortar" title="${esc(p.avisos.join('\n'))}">⚠ ${esc(p.avisos[0])}${p.avisos.length > 1 ? ` (+${p.avisos.length - 1})` : ''}</div>` : ''}</div>
      ${tira ? `<button type="button" class="rt-x" data-rt-x="${esc(p.id)}" aria-label="Tirar da rota" title="Tirar da rota">×</button>` : ''}
    </div>`;
}
function rtHtmlRota(ro, coluna) {
  const vis = ro.paradas.filter(p => !p.oculta), ocu = ro.paradas.filter(p => p.oculta);
  return `<div class="rt-rota-cab"><b class="cortar" data-rt-renomear="${esc(ro.id)}" title="Clique para trocar o nome">${esc(ro.nome)}</b>
      <span class="small muted">${ro.pedidos} ${ro.pedidos == 1 ? 'pedido' : 'pedidos'}</span>
      <button type="button" class="btn link peq" data-rt-apagar="${esc(ro.id)}">Apagar</button></div>
    ${ro.avisos.length ? `<div class="alerta small rt-avisos">${ro.avisos.map(a => `<div>${esc(a)}</div>`).join('')}</div>` : ''}
    <div class="rt-paradas" data-rt-solta="${esc(ro.id)}">
      ${vis.length ? vis.map((p, i) => rtHtmlParada({ ...p, _inc: rtIncompleto(ro, p) }, i + 1, ro.id, (ro.fora || []).includes(p.id))).join('') : '<div class="vazio small">Arraste os pedidos para cá ou use "Adicionar destino".</div>'}
    </div>
    ${vis.length >= rtLimite() ? `<div class="small muted rt-add">A Lalamove aceita até ${rtLimite()} paradas por rota: 1 saída e ${rtLimite() - 1} entregas.</div>` : `<div class="rt-add" data-rt-add="${esc(ro.id)}">
      <button type="button" class="btn link" data-rt-add-abrir>+ Adicionar destino</button>
      <div class="rt-add-caixa" hidden>
        <input type="search" data-rt-add-busca placeholder="Nº do pedido ou cliente" autocomplete="off">
        <div class="rt-add-res" data-rt-add-res></div>
        <div class="rt-add-atalhos small">
          <button type="button" class="btn link peq" data-rt-add-lugar="balcao">Balcão</button>
          <button type="button" class="btn link peq" data-rt-add-lugar="fornecedor">Fornecedor</button>
          <button type="button" class="btn link peq" data-rt-add-lugar="endereco">Endereço (Google)</button>
          <button type="button" class="btn link peq" data-rt-add-lugar="cliente">Endereço de cliente</button></div>
      </div>
    </div>`}
    ${ocu.length ? blocoExp('rt-ocu-' + ro.id, `Paradas tiradas (${ocu.length})`, ocu.map(p => `<div class="small rt-ocu">${esc(p.titulo)} <button type="button" class="btn link peq" data-rt-mostrar="${esc(p.id)}">Voltar para a rota</button></div>`).join(''), false, 'leve') : ''}
    ${coluna ? '' : `<div class="rt-precos" data-rt-precos="${esc(ro.id)}">${rtHtmlPrecos(ro)}</div>`}`;
}
function rtHtmlColunas(r) {
  return `<div class="rt-colunas">${r.rotas.map(ro => `<div class="rt-col painel">${rtHtmlRota(ro, true)}</div>`).join('')}
    <div class="rt-col rt-col-nova"><button type="button" class="btn" data-rt-nova>+ Nova rota</button></div></div>`;
}

/* ---------- preço pela Lalamove (A3a, D272) ---------- */
const rtLimite = () => rtDados?.limite_paradas || 16;
// veículos que a GVH usa, com o nome e as medidas que a Lalamove mostra no aplicativo (no Brasil a moto é LALAGO).
// Os outros da lista da Lalamove (aluguel por hora etc.) não aparecem em "Mais veículos".
const RT_VEIC = {
  LALAGO: ['Moto (Lala Go)', '0,3 × 0,4 × 0,3 m · até 20 kg · documentos e pacotes pequenos'],
  LALAPRO: ['Moto com baú (Lala Pro)', '0,4 × 0,4 × 0,3 m · até 20 kg · mais espaço que a Lala Go'],
  HATCHBACK: ['Carro hatch', '1 × 0,7 × 0,6 m · até 200 kg · pacotes médios'],
  CAR: ['Carro', '1,2 × 0,8 × 0,6 m · até 300 kg · mais espaço que o hatch'],
  UV_FIORINO: ['Utilitário e pick-up', '1,8 × 1,3 × 1,1 m · até 500 kg'],
  VAN: ['Van', '2,7 × 1,8 × 1,6 m · até 1.000 kg'],
  TRUCK330: ['Carreto', '3 × 1,8 × 2 m · até 1.500 kg · materiais grandes e pesados'] };
function rtNomeVeic(k, lista) {
  return RT_VEIC[k]?.[0] || (lista || []).find(v => v.key === k)?.descricao || String(k || '').toLowerCase().replace(/_/g, ' ');
}
const rtBotoesChamar = (ok) => `<div class="rt-chamar">${ok ? '<button type="button" class="btn prim" data-rt-chamar>Chamar</button>' : ''}
    <button type="button" class="btn link peq" data-rt-fora title="Chamada pelo aplicativo da Lalamove, Uber, 99 ou outro">Chamada por fora</button></div>`;
function rtHtmlPrecos(ro) {
  const L = ro.lalamove || {};
  if (L.motivo) return `<div class="small muted">Preço da Lalamove: ${esc(L.motivo)}</div>${ro.paradas.filter(p => !p.oculta).length >= 2 ? rtBotoesChamar(false) : ''}`;
  const itens = L.itens || [];
  const val = i => i.situacao === 'ok' ? `<b>${esc(brl(i.preco))}</b>${i.distancia_m ? ` <span class="muted">· ${esc((i.distancia_m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }))} km</span>` : ''}`
    : i.situacao === 'erro' ? `<span class="rt-semponto">${esc(i.erro || 'sem preço')}</span>` : '<span class="muted">cotando…</span>';
  const usados = new Set(itens.map(i => i.veiculo));
  const mais = Object.keys(RT_VEIC).filter(k => !usados.has(k) && (L.veiculos || []).some(v => v.key === k));
  return `<div class="small muted">Preço na Lalamove (vale 5 minutos)</div>
    ${itens.map(i => `<div class="rt-preco" title="${esc(RT_VEIC[i.veiculo]?.[1] || '')}"><span>${esc(rtNomeVeic(i.veiculo, L.veiculos))}</span><span>${val(i)}</span></div>`).join('')}
    ${mais.length ? `<details class="rt-mais"><summary class="small">Mais veículos</summary>
      ${mais.map(k => `<button type="button" class="btn link peq" data-rt-veic="${esc(k)}" title="${esc(RT_VEIC[k][1])}">${esc(RT_VEIC[k][0])}</button>`).join(' ')}</details>` : ''}
    ${rtBotoesChamar(itens.some(i => i.situacao === 'ok'))}`;
}
// cota 1,5 s depois da última mudança; o banco devolve o preço guardado se a rota não mudou
let rtCotaTimer = null, rtCotaVez = 0;
function rtCotarDepois(rotaId, veiculos, espera = 1500, tentativa = 0) {
  clearTimeout(rtCotaTimer);
  const ro = rtDados?.rotas.find(x => x.id === rotaId); if (!ro) return;
  const L = ro.lalamove || {};
  const falta = (L.itens || []).some(i => ['sem', 'vencida', 'pedida'].includes(i.situacao));
  if (L.motivo || (!veiculos && !falta)) return;
  const vez = ++rtCotaVez;
  rtCotaTimer = setTimeout(async () => {
    let r = null;
    try { r = await api('lalamove_cotar', veiculos ? { rota_id: rotaId, veiculos } : { rota_id: rotaId }, true, true); } catch { r = null; }
    if (vez !== rtCotaVez || !rtDados) return;   // a rota mudou enquanto cotava: vale a cotação nova
    const atual = rtDados.rotas.find(x => x.id === rotaId); if (!atual || !r?.precos) return;
    atual.lalamove = r.precos;
    const box = rtEl && $(`[data-rt-precos="${rotaId}"]`, rtEl);
    if (box) { box.innerHTML = rtHtmlPrecos(atual); rtLigarPrecos(box, rotaId); }
    const ainda = (r.precos.itens || []).some(i => ['sem', 'pedida'].includes(i.situacao)) || r.em_instantes;
    if (ainda && tentativa < 5) rtCotarDepois(rotaId, null, 4000, tentativa + 1);
  }, espera);
}
function rtLigarPrecos(box, rotaId) {
  box.querySelectorAll('[data-rt-chamar]').forEach(b => b.onclick = () => rtModalChamar(rotaId));
  box.querySelectorAll('[data-rt-fora]').forEach(b => b.onclick = () => rtModalFora(rotaId));
  box.querySelectorAll('[data-rt-veic]').forEach(b => b.onclick = () => {
    const ro = rtDados.rotas.find(x => x.id === rotaId);
    ro.lalamove.itens = [...(ro.lalamove.itens || []), { veiculo: b.dataset.rtVeic, situacao: 'pedida' }];
    box.innerHTML = rtHtmlPrecos(ro); rtLigarPrecos(box, rotaId);
    rtCotarDepois(rotaId, [b.dataset.rtVeic], 0);
  });
}

/* ---------- eventos ---------- */
function rtLigar(el, r) {
  const st = RT();
  const redesenha = () => rtDesenhar(rtDados);
  $$('[data-rt-aba-ped]', el).forEach(b => b.onclick = () => { st.aba = b.dataset.rtAbaPed; redesenha(); });
  const bu = $('[data-rt-busca]', el);
  if (bu) { let t; bu.oninput = () => { clearTimeout(t); t = setTimeout(() => { st.busca = bu.value; const p = bu.selectionStart; redesenha(); const n = $('[data-rt-busca]', rtEl); if (n) { n.focus(); n.setSelectionRange(p, p); } }, 250); }; }
  $$('[data-rt-jan-min]', el).forEach(b => b.onclick = () => { st.jan = { ...(st.jan || {}), min: !(st.jan || {}).min }; redesenha(); });
  rtLigarJanela(el);
  $$('[data-rt-aba]', el).forEach(b => b.onclick = () => { st.rota = b.dataset.rtAba; redesenha(); });
  $$('[data-rt-nova]', el).forEach(b => b.onclick = async () => { const x = await rtAcao('rota_salvar', {}, b); st.rota = x.rota_id; rtDesenhar(x); });
  $$('[data-rt-apagar]', el).forEach(b => b.onclick = async () => {
    const ro = r.rotas.find(x => x.id === b.dataset.rtApagar);
    if (await confirmar(`Apagar a ${ro.nome}? Os pedidos voltam para a lista.`, 'Apagar', true)) rtAcao('rota_salvar', { id: ro.id, apagar: true }, b);
  });
  $$('[data-rt-renomear]', el).forEach(b => b.onclick = () => rtRenomear(r.rotas.find(x => x.id === b.dataset.rtRenomear)));
  $$('[data-rt-card]', el).forEach(d => d.onclick = () => rtModalPedido(r.cards.find(c => c.id === d.dataset.rtCard)));
  $$('[data-rt-mostrar]', el).forEach(b => b.onclick = () => rtAcao('rota_parada', { id: b.dataset.rtMostrar, mostrar: true }, b));
  $$('[data-rt-x]', el).forEach(b => b.onclick = e => { e.stopPropagation(); rtTirar(b.dataset.rtX, b); });
  $$('[data-rt-corrigir]', el).forEach(b => b.onclick = e => { e.stopPropagation(); rtCorrigir(rtParada(b.dataset.rtCorrigir)); });
  $$('[data-rt-parada]', el).forEach(d => d.onclick = e => { if (!e.target.closest('a,button')) rtModalParada(d.dataset.rtParada); });
  $$('[data-rt-add]', el).forEach(box => rtLigarAdicionar(box, r));
  $$('[data-rt-precos]', el).forEach(box => rtLigarPrecos(box, box.dataset.rtPrecos));
  $$('[data-rt-consultar]', el).forEach(b => b.onclick = () => rtConsultar(b.dataset.rtConsultar, b));
  $$('[data-rt-cancelar]', el).forEach(b => b.onclick = () => rtCancelar(b.dataset.rtCancelar, b));
  $$('[data-rt-desfazer]', el).forEach(b => b.onclick = async () => {
    if (await confirmar('Desfazer a chamada por fora? A rota volta a ser rascunho.', 'Desfazer')) rtAcao('rota_chamada_fora', { rota_id: b.dataset.rtDesfazer, desfazer: true }, b);
  });
  $$('[data-rt-copiar]', el).forEach(b => b.onclick = () => rtCopiarRota(b.dataset.rtCopiar));
  $$('[data-rt-fora-st]', el).forEach(b => b.onclick = async () => {
    const ent = b.dataset.rtForaSt === 'entregue';
    if (await confirmar(ent ? 'Marcar a rota toda como entregue? Os itens da rota vão para "Entregue".' : 'A rota saiu? Os itens da rota vão para "Em transporte".', ent ? 'Entregue' : 'Saiu para entrega'))
      rtAcao('rota_fora_status', { rota_id: b.dataset.rota, para: b.dataset.rtForaSt }, b);
  });
  $$('[data-rt-link]', el).forEach(b => b.onclick = async () => { if (await copiarTexto(b.dataset.rtLink)) toast('Link de rastreio copiado.'); });
  rtLigarArrastar(el);
}

// tirar pela ×: entrega tira o pedido; parada à mão sai; retirada automática fica em "Paradas tiradas"
function rtTirar(id, btn) {
  const p = rtParada(id); if (!p) return;
  if (p.lugar === 'cliente' && p.pedido_id) return rtAcao('rota_pedido', { pedido_id: p.pedido_id, rota_id: null }, btn);
  return rtAcao('rota_parada', { id, tirar: true }, btn);
}

// "Adicionar destino": pedido (número ou cliente) entra com entrega e retirada; atalhos para as paradas à mão
function rtLigarAdicionar(box, r) {
  const rotaId = box.dataset.rtAdd, caixa = box.querySelector('.rt-add-caixa'), inp = box.querySelector('[data-rt-add-busca]'), res = box.querySelector('[data-rt-add-res]');
  box.querySelector('[data-rt-add-abrir]').onclick = () => { caixa.hidden = !caixa.hidden; if (!caixa.hidden) inp.focus(); };
  inp.oninput = () => {
    const q = inp.value.trim().toLowerCase();
    if (!q) { res.innerHTML = ''; return; }
    const achados = r.cards.filter(c => c.rota_id !== rotaId && !c.melhor_envio && !c.rota_chamada && (String(c.numero).toLowerCase().startsWith(q) || String(c.cliente || '').toLowerCase().includes(q))).slice(0, 8);
    res.innerHTML = achados.length ? achados.map(c => `<button type="button" class="rt-add-item" data-rt-add-ped="${esc(c.id)}"><b>#${esc(c.numero)}</b> <span class="cortar">${esc(c.cliente || '')}</span>
        <span class="small muted cortar">${esc(rtLugares(c))}${c.rota_id ? ' · está na ' + esc(c.rota_nome) : ''}</span></button>`).join('')
      : '<div class="small muted">Nenhum pedido pronto ou para hoje com esse número ou cliente.</div>';
    res.querySelectorAll('[data-rt-add-ped]').forEach(b => b.onclick = () => rtAcao('rota_pedido', { pedido_id: b.dataset.rtAddPed, rota_id: rotaId }, b));
  };
  box.querySelectorAll('[data-rt-add-lugar]').forEach(b => b.onclick = () => rtModalNovaParada(rotaId, b.dataset.rtAddLugar));
}

// janelinha: arrastar pela barra; a posição fica guardada enquanto a aba estiver aberta
function rtLigarJanela(el) {
  const jan = $('[data-rt-jan]', el), barra = $('[data-rt-jan-barra]', el), area = $('[data-rt-area]', el);
  if (!jan || !barra || !area) return;
  barra.onpointerdown = e => {
    if (e.target.closest('button')) return;
    const a = area.getBoundingClientRect(), j = jan.getBoundingClientRect(), dx = e.clientX - j.left, dy = e.clientY - j.top;
    barra.setPointerCapture(e.pointerId);
    const mover = ev => {
      const x = Math.max(0, Math.min(a.width - j.width, ev.clientX - a.left - dx)), y = Math.max(0, Math.min(a.height - 40, ev.clientY - a.top - dy));
      jan.style.left = x + 'px'; jan.style.top = y + 'px'; jan.style.right = 'auto';
      RT().jan = { ...(RT().jan || {}), x: Math.round(x), y: Math.round(y) };
    };
    barra.onpointermove = mover;
    barra.onpointerup = () => { barra.onpointermove = null; barra.onpointerup = null; };
  };
}

// arrastar: pedido → rota; parada → outra posição; entrega → outra rota; entrega → janelinha (tira da rota)
function rtLigarArrastar(el) {
  $$('[data-rt-card]', el).forEach(c => c.ondragstart = e => {
    rtArrasto = { t: 'card', id: c.dataset.rtCard, el: c }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.rtCard);
  });
  $$('[data-rt-parada]', el).forEach(c => c.ondragstart = e => {
    rtArrasto = { t: 'parada', id: c.dataset.rtParada, rota: c.dataset.rota, el: c }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.rtParada);
  });
  const limpar = () => $$('.rt-antes,.rt-fim,.rt-solta-sobre', el).forEach(x => x.classList.remove('rt-antes', 'rt-fim', 'rt-solta-sobre'));
  $$('[data-rt-solta]', el).forEach(z => {
    z.ondragover = e => {
      if (!rtArrasto) return; e.preventDefault(); limpar();
      if (z.dataset.rtSolta === 'fora') { if (rtArrasto.t === 'parada') z.classList.add('rt-solta-sobre'); return; }
      const { antes } = rtPosicao(z, e.clientY, rtArrasto.el);
      if (antes) antes.classList.add('rt-antes'); else z.classList.add('rt-fim');
    };
    z.ondragleave = e => { if (!z.contains(e.relatedTarget)) limpar(); };
    z.ondrop = async e => {
      e.preventDefault(); limpar();
      const a = rtArrasto; rtArrasto = null; if (!a) return;
      const alvo = z.dataset.rtSolta, { pos } = rtPosicao(z, e.clientY, a.el);
      if (alvo === 'fora') {
        if (a.t === 'card') return;
        const p = rtParada(a.id);
        if (p && p.lugar === 'cliente' && p.pedido_id) return rtAcao('rota_pedido', { pedido_id: p.pedido_id, rota_id: null });
        return toast('Para tirar esta parada, use o × dela.', true);
      }
      if (a.t === 'card') {
        const ro = rtDados.rotas.find(x => x.id === alvo);
        if (ro && ro.paradas.filter(x => !x.oculta).length >= rtLimite()) return toast(`A Lalamove aceita até ${rtLimite()} paradas por rota: 1 saída e ${rtLimite() - 1} entregas.`, true);
        return rtAcao('rota_pedido', { pedido_id: a.id, rota_id: alvo, posicao: pos });
      }
      if (a.rota === alvo) return rtAcao('rota_parada', { id: a.id, posicao: pos });
      const p = rtParada(a.id);
      if (p && p.lugar === 'cliente' && p.pedido_id) return rtAcao('rota_pedido', { pedido_id: p.pedido_id, rota_id: alvo, posicao: pos });
      toast('Só a entrega de um pedido muda de rota. A retirada vai junto com o pedido.', true);
    };
  });
  $$('[draggable]', el).forEach(c => c.ondragend = () => { rtArrasto = null; limpar(); });
}
// posição (1, 2, …) onde a coisa arrastada entra, sem contar ela mesma
function rtPosicao(zona, y, arrastado) {
  const filhos = [...zona.querySelectorAll('[data-rt-parada]')].filter(x => x !== arrastado);
  const i = filhos.findIndex(x => { const b = x.getBoundingClientRect(); return y < b.top + b.height / 2; });
  return { pos: i < 0 ? filhos.length + 1 : i + 1, antes: i < 0 ? null : filhos[i] };
}

/* ---------- janelas ---------- */
function rtRenomear(ro) {
  const m = abrirModal({ titulo: 'Nome da rota', corpo: `<label class="campo">Nome<input type="text" data-n maxlength="40" value="${esc(ro.nome)}"></label>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async ev => { await rtAcao('rota_salvar', { id: ro.id, nome: m.el.querySelector('[data-n]').value }, ev.currentTarget); m.fechar(); };
}

// pedido da janelinha: detalhes e ações (pôr na rota aberta, tirar, Melhor Envio)
function rtModalPedido(c) {
  if (!c) return;
  const st = RT(), aberta = rtDados.rotas.find(x => x.id === st.rota);   // só rota em rascunho recebe pedido
  const m = abrirModal({ titulo: `Pedido #${c.numero} · ${c.cliente || ''}`, corpo: `
      <div class="small"><span class="muted">Onde está:</span> ${esc(rtLugares(c))}${c.outros ? ` · +${c.outros} em outras etapas` : ''}</div>
      ${c.melhor_envio ? '<div class="small"><span class="mk mk-dig">Vai pelo Melhor Envio</span> <span class="muted">etiqueta e envio na aba Melhor Envio</span></div>'
        : `<div class="small"><span class="muted">Entrega em:</span> ${esc(c.endereco || 'sem endereço')}${c.endereco && !c.tem_ponto ? ' <span class="mk mk-verm">sem ponto no mapa</span>' : ''}</div>`}
      <div class="small"><span class="muted">Data de entrega:</span> ${c.entrega ? esc(data(c.entrega)) : '—'}</div>
      ${c.falta_pagamento ? `<div class="small"><span class="mk mk-verm">${c.falta_valor ? 'Falta ' + esc(brl(c.falta_valor)) : 'Falta pagamento'}</span> <span class="muted">só aviso: quem cobra é a Fátima, depois da entrega</span></div>` : ''}
      ${c.rota_id ? `<div class="small">Está na <b>${esc(c.rota_nome)}</b>${c.rota_chamada ? ', já chamada. Para mudar, cancele a rota.' : '.'}</div>` : ''}
      <div class="small"><a href="#/pedido/${esc(c.id)}">Abrir o pedido</a></div>`,
    rodape: `<button class="btn" data-me>${c.melhor_envio ? 'Não enviar pelo Melhor Envio' : 'Enviar pelo Melhor Envio'}</button>
      ${c.rota_id && !c.rota_chamada ? '<button class="btn perigo" data-tira>Tirar da rota</button>' : ''}
      ${aberta && c.rota_id !== aberta.id && !c.melhor_envio && !c.rota_chamada ? `<button class="btn prim" data-poe>Pôr na ${esc(aberta.nome)}</button>` : ''}` });
  const q = s => m.el.querySelector(s);
  q('[data-me]').onclick = e => rtAcao('pedido_melhor_envio', { pedido_id: c.id, marcar: !c.melhor_envio }, e.currentTarget).then(() => {
    m.fechar(); if (!c.melhor_envio) toast(`Pedido #${c.numero} foi para a aba Melhor Envio.`); });
  if (q('[data-tira]')) q('[data-tira]').onclick = e => rtAcao('rota_pedido', { pedido_id: c.id, rota_id: null }, e.currentTarget).then(() => m.fechar());
  if (q('[data-poe]')) q('[data-poe]').onclick = e => rtAcao('rota_pedido', { pedido_id: c.id, rota_id: aberta.id }, e.currentTarget).then(() => m.fechar());
}

// detalhe da parada: texto do motoboy, quem recebe, observação, subir/descer, tirar
function rtModalParada(id) {
  const p = rtParada(id); if (!p) return;
  const ro = p._rota, vis = ro.paradas.filter(x => !x.oculta), k = vis.findIndex(x => x.id === id), travada = ro.situacao !== 'rascunho';
  const peds = [...(p.pedidos || []), ...(p.retiradas || []).map(x => ({ ...x, retirada: true }))];
  const m = abrirModal({ titulo: `${k >= 0 ? (k + 1) + ' · ' : ''}${p.titulo}`, largo: true, corpo: `
      <div class="grade g2">
        <div><div class="small muted">Endereço</div>${esc(p.endereco || 'sem endereço')}${p.lat == null ? ' <span class="mk mk-verm">não aparece no mapa</span>' : ''}</div>
        <div><div class="small muted">Quem recebe / contato</div>${esc(p.quem || '—')}${p.telefone ? ' · ' + esc(fmtTel(p.telefone)) : ''}</div>
      </div>
      ${peds.length ? `<div><div class="small muted">Pedidos</div>${peds.map(x => `<div class="small"><a href="#/pedido/${esc(x.id)}">#${esc(x.numero)}</a>${x.retirada ? ' <span class="mk mk-cinza">retirada: vai para o balcão</span>' : ''} ${esc(x.itens || '')}</div>`).join('')}</div>` : ''}
      ${p.avisos.length ? `<div class="alerta small">${p.avisos.map(a => `<div>${esc(a)}</div>`).join('')}</div>` : ''}
      <div><div class="small muted">Texto para o motoboy</div><pre class="rt-texto">${esc(p.texto || '—')}</pre></div>
      ${travada ? (p.observacao ? `<div><div class="small muted">Observação</div>${esc(p.observacao)}</div>` : '') : `<label class="campo">Observação (o que fazer nesta parada)<textarea data-obs rows="2" maxlength="300">${esc(p.observacao || '')}</textarea></label>`}`,
    rodape: travada ? '' : `${p.oculta ? '' : `<button class="btn" data-sobe ${k <= 0 ? 'disabled' : ''}>↑ Subir</button><button class="btn" data-desce ${k < 0 || k >= vis.length - 1 ? 'disabled' : ''}>↓ Descer</button>`}
      ${p.lat == null ? '<button class="btn" data-cor>Corrigir o endereço</button>' : ''}
      <button class="btn prim" data-s>Salvar observação</button>` });
  const q = s => m.el.querySelector(s);
  const ir = (dados, bt) => rtAcao('rota_parada', dados, bt).then(() => m.fechar());
  if (q('[data-sobe]')) q('[data-sobe]').onclick = e => ir({ id, posicao: k }, e.currentTarget);
  if (q('[data-desce]')) q('[data-desce]').onclick = e => ir({ id, posicao: k + 2 }, e.currentTarget);
  if (q('[data-cor]')) q('[data-cor]').onclick = () => { m.fechar(); rtCorrigir(p); };
  if (q('[data-s]')) q('[data-s]').onclick = e => ir({ id, observacao: q('[data-obs]').value }, e.currentTarget);
}

// "corrigir" (D266): abre a busca do Google do lugar certo; quem não pode editar recebe onde pedir
async function rtCorrigir(p) {
  if (!p) return;
  if (p.lugar === 'balcao') {
    if (!pode('gerencia_cadastros')) return toast('Peça a quem cuida dos cadastros: Cadastros → Fornecedores → Balcão → Editar.', true);
    return modalBalcao();
  }
  if (p.lugar === 'fornecedor') {
    if (!pode('gerencia_cadastros')) return toast('Peça a quem cuida dos cadastros: Cadastros → Fornecedores → abrir o fornecedor.', true);
    return modalFornecedor(p.fornecedor_id, () => recarregar());
  }
  if (p.lugar === 'cliente' && p.pedido_id) {
    if (!pode('cadastra_clientes')) return toast('Peça ao vendedor para corrigir o endereço no cadastro do cliente.', true);
    const ped = (await api('obter_pedido', { id: p.pedido_id })).pedido;
    return modalCliente(ped.cliente_id, () => recarregar());
  }
  toast('Tire esta parada e adicione de novo com o endereço escolhido na busca do Google.', true);
}

// parada à mão: retirar ou deixar no balcão, num fornecedor, num cliente ou em outro endereço, com observação
function rtModalNovaParada(rotaId, lugarIni = 'balcao') {
  const forn = rtDados.fornecedores || [];
  const m = abrirModal({ titulo: 'Adicionar destino', largo: true, corpo: `
      <div class="chips">
        <label class="check"><input type="radio" name="rt-acao" value="retirar" checked> Retirar / buscar</label>
        <label class="check"><input type="radio" name="rt-acao" value="entregar"> Deixar / entregar</label></div>
      <label class="campo">Onde<select data-lugar>
        <option value="balcao">Balcão da GVH</option><option value="fornecedor">Fornecedor</option>
        <option value="cliente">Endereço de um cliente</option><option value="endereco">Outro endereço (busca do Google)</option></select></label>
      <label class="campo" data-l="fornecedor" hidden>Fornecedor<select data-forn><option value="">Escolha…</option>
        ${forn.map(f => `<option value="${esc(f.id)}">${esc(f.nome)}${f.tem_ponto ? '' : ' (sem endereço no mapa)'}</option>`).join('')}</select></label>
      <div data-l="cliente" hidden><label class="campo" style="position:relative">Cliente<input type="text" data-cli placeholder="Digite o nome ou o documento" autocomplete="off"></label>
        <div data-cli-ends class="small"></div></div>
      <div data-l="endereco" hidden data-end></div>
      <label class="campo">Observação (o que fazer)<textarea data-obs rows="2" maxlength="300" placeholder="Ex.: o fornecedor mandou para este endereço; pegar 2 caixas"></textarea></label>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Pôr na rota</button>` });
  const q = s => m.el.querySelector(s);
  let ed = null, endCli = null;
  const mostrar = () => { const l = q('[data-lugar]').value; m.el.querySelectorAll('[data-l]').forEach(x => x.hidden = x.dataset.l !== l);
    if (l === 'endereco' && !ed) ed = editorEnderecos(q('[data-end]'), [], true, { unico: true, titulo: '' }); };
  q('[data-lugar]').value = lugarIni; q('[data-lugar]').onchange = mostrar; mostrar();
  ligarBuscaCliente(q('[data-cli]'), async c => {
    q('[data-cli]').value = c.nome_fantasia || c.nome; endCli = null;
    const box = q('[data-cli-ends]'); box.textContent = 'Carregando endereços…';
    const l = ((await api('obter_cliente', { id: c.id }, true).catch(() => ({}))).cliente?.enderecos || []).filter(e => e.ativo !== false);
    box.innerHTML = l.length ? l.map(e => `<label class="check quebra"><input type="radio" name="rt-ce" value="${esc(e.id)}"> <b>${esc(e.nome || '')}</b> ${esc(enderecoCliente(e))}</label>`).join('')
      : 'Este cliente não tem endereço cadastrado. Use "Outro endereço".';
    box.querySelectorAll('input').forEach(i => i.onchange = () => { endCli = i.value; });
  });
  q('[data-v]').onclick = m.fechar;
  q('[data-s]').onclick = async e => {
    const lugar = q('[data-lugar]').value;
    const d = { rota_id: rotaId, acao: m.el.querySelector('[name="rt-acao"]:checked').value, lugar, observacao: q('[data-obs]').value };
    if (lugar === 'fornecedor') d.fornecedor_id = q('[data-forn]').value;
    if (lugar === 'cliente') d.cliente_endereco_id = endCli;
    if (lugar === 'endereco') { const [x] = ed ? await ed.coletar() : []; if (!x) return toast('Informe o endereço.', true); d.endereco = x; }
    await rtAcao('rota_parada', d, e.currentTarget); m.fechar();
  };
}

/* ---------- rota chamada (A3b, D283–D290) ---------- */
const RT_MEIO = { aplicativo: 'Aplicativo da Lalamove', uber: 'Uber', '99': '99', outro: 'Outro' };
const rtSelo = ro => {
  const c = ro.chamada || {}, s = String(c.lalamove_status || '').toUpperCase();
  const cor = ro.situacao === 'concluida' ? 'mk-verde' : ro.situacao === 'por_fora' ? 'mk-cinza' : ro.situacao === 'chamando' || s === 'ASSIGNING_DRIVER' ? 'mk-amb' : 'mk-dig';
  return `<span class="mk ${cor}">${esc(c.status_txt || '')}</span>`;
};
function rtHtmlChamada(ro) {
  const c = ro.chamada || {}, vis = ro.paradas.filter(p => !p.oculta), fora = ro.situacao === 'por_fora';
  return `<div class="rt-rota-cab"><b class="cortar">${esc(ro.nome)}</b> ${rtSelo(ro)}</div>
    <div class="rt-chamada small">
      <div>${fora ? esc(RT_MEIO[c.por_fora_meio] || 'Por fora') + (c.veiculo ? ' · ' + esc(c.veiculo) : '') : esc(c.veiculo_nome || '')}${c.preco != null ? ' · <b>' + esc(brl(c.preco)) + '</b>' : ''}</div>
      <div class="muted">${c.agendada_para ? 'Agendada para ' + esc(dataHora(c.agendada_para)) + ' · ' : ''}Chamada ${c.chamada_em ? esc(dataHora(c.chamada_em)) : ''}${c.chamada_por ? ' por ' + esc(c.chamada_por) : ''}${c.ambiente === 'sandbox' ? ' · <span class="mk mk-amb">teste (sandbox)</span>' : ''}</div>
      ${c.link ? `<div><a href="${esc(c.link)}" target="_blank" rel="noopener">Acompanhar na Lalamove</a> <button type="button" class="btn link peq" data-rt-link="${esc(c.link)}">copiar link</button></div>` : ''}
      ${fora ? '<div class="muted">Sem acompanhamento automático.</div>' : c.conferida_em ? `<div class="muted">Situação conferida ${esc(dataHora(c.conferida_em))}</div>` : ''}
    </div>
    <div class="rt-paradas">${vis.map((p, i) => rtHtmlParada({ ...p, _est: (c.paradas || []).find(x => x.parada_id === p.id && x.estado) }, i + 1, ro.id, false, true)).join('')}</div>
    <div class="rt-chamar">
      ${ro.situacao === 'chamada' ? `<button type="button" class="btn" data-rt-consultar="${esc(ro.id)}">Atualizar situação</button>
        <button type="button" class="btn perigo" data-rt-cancelar="${esc(ro.id)}">Cancelar</button>` : ''}
      ${fora && !c.saiu ? `<button type="button" class="btn prim" data-rt-fora-st="em_transporte" data-rota="${esc(ro.id)}">Saiu para entrega</button>` : ''}
      ${fora ? `<button type="button" class="btn ${c.saiu ? 'prim' : ''}" data-rt-fora-st="entregue" data-rota="${esc(ro.id)}">Entregue</button>` : ''}
      ${fora && !c.saiu ? `<button type="button" class="btn" data-rt-desfazer="${esc(ro.id)}">Desfazer</button>` : ''}
      <button type="button" class="btn link peq" data-rt-copiar="${esc(ro.id)}">Copiar a rota em texto</button></div>
`;
}
async function rtConsultar(rotaId, btn) {
  const r = await ocupado(btn, () => api('lalamove_consultar', { rota_id: rotaId }));
  if (r.aviso) toast(r.aviso, true);
  rtDesenhar(await api('rotas_montar'));
}
async function rtCancelar(rotaId, btn) {
  const ro = rtTodas(rtDados).find(x => x.id === rotaId);
  if (!await confirmar(`Cancelar a ${ro?.nome || 'rota'} na Lalamove? A Lalamove só deixa cancelar antes de o motorista pegar a entrega. A rota volta a ser rascunho.`, 'Cancelar a rota', true)) return;
  const r = await ocupado(btn, () => api('lalamove_cancelar', { rota_id: rotaId }));
  if (r.aviso) toast(r.aviso, true); else if (r.rota_situacao === 'rascunho') toast('Rota cancelada na Lalamove.');
  rtDesenhar(await api('rotas_montar'));
}
// plano B (D278, D287): a rota em texto para chamar no aplicativo ou mandar ao motorista
function rtTextoRota(ro) {
  return ro.paradas.filter(p => !p.oculta).map((p, i) => [`${i + 1}. ${p.titulo}`, p.endereco, [p.quem, p.telefone && fmtTel(p.telefone)].filter(Boolean).join(' · '), p.texto]
    .filter(Boolean).join('\n')).join('\n\n');
}
async function rtCopiarRota(rotaId) {
  const ro = rtTodas(rtDados).find(x => x.id === rotaId); if (!ro) return;
  if (await copiarTexto(rtTextoRota(ro))) toast('Rota copiada.');
}

// pedidos incompletos com a caixinha "Entregar mesmo assim" (D295): sem marcar, não chama
function rtHtmlIncompletos(ro) {
  const l = ro.incompletos || [];
  if (!l.length) return '';
  return `<div class="alerta small"><div><b>Pedido incompleto</b>: o que ainda está em produção não vai nesta rota.</div>
    ${l.map(x => `<label class="check"><input type="checkbox" data-inc-ok> ${esc(x.texto)} · entregar mesmo assim</label>`).join('')}</div>`;
}
const rtIncOk = el => [...el.querySelectorAll('[data-inc-ok]')].every(i => i.checked);

// janela do "Chamar" (D283): veículo, agora ou agendado, paradas e "Chamar por R$ X"
function rtModalChamar(rotaId) {
  const ro = rtDados.rotas.find(x => x.id === rotaId); if (!ro) return;
  const L = ro.lalamove || {}, vis = ro.paradas.filter(p => !p.oculta);
  const okIt = (L.itens || []).filter(i => i.situacao === 'ok');
  const local = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 16); };
  const agora = new Date(), min = local(new Date(agora.getTime() + 6 * 60000)), max = local(new Date(agora.getTime() + 7 * 864e5));
  const m = abrirModal({ titulo: `Chamar a ${ro.nome} na Lalamove`, largo: true, corpo: `
      <div><div class="small muted">Veículo</div>
        ${okIt.map((i, k) => `<label class="check"><input type="radio" name="rt-veic" value="${esc(i.veiculo)}" ${k === 0 ? 'checked' : ''}> ${esc(rtNomeVeic(i.veiculo, L.veiculos))} <span class="muted">· ${esc(brl(i.preco))}</span></label>`).join('')}</div>
      <div><div class="small muted">Quando</div>
        <label class="check"><input type="radio" name="rt-quando" value="agora" checked> Agora</label>
        <label class="check"><input type="radio" name="rt-quando" value="agendar"> Agendar</label>
        <input type="datetime-local" data-ag min="${min}" max="${max}" hidden></div>
      <div><div class="small muted">Paradas</div>${vis.map((p, i) => `<div class="small">${i + 1}. ${esc(rtLugarParada(p))} · ${p.telefone ? esc(fmtTel(p.telefone)) : '<span class="rt-semponto">sem telefone · usando o do balcão</span>'}</div>`).join('')}</div>
      ${rtHtmlIncompletos(ro)}
      <div class="rt-preco-chamar" data-preco></div>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s disabled>Chamar</button>` });
  const q = s => m.el.querySelector(s);
  let preco = null, ag = null, vez = 0;
  const veic = () => m.el.querySelector('[name="rt-veic"]:checked')?.value;
  const mostrar = (txt, valor) => {
    preco = valor; q('[data-preco]').innerHTML = txt;
    q('[data-s]').disabled = valor == null || !rtIncOk(m.el); q('[data-s]').textContent = valor == null ? 'Chamar' : 'Chamar por ' + brl(valor);
  };
  // preço do veículo escolhido; agendado tem preço próprio (cota de novo para a hora escolhida)
  const atualizar = async (tent = 0) => {
    const v = veic(), minha = ++vez;
    if (!v) return mostrar('<span class="rt-semponto">Nenhum veículo com preço agora.</span>', null);
    if (!ag) { const i = okIt.find(x => x.veiculo === v); return mostrar(`Preço: <b>${esc(brl(i.preco))}</b>`, i.preco); }
    mostrar('<span class="muted">Vendo o preço para o horário agendado…</span>', null);
    let r = null;
    try { r = await api('lalamove_cotar', { rota_id: rotaId, veiculos: [v], agendar_para: ag }, true, true); }
    catch (e) { if (minha === vez) mostrar(`<span class="rt-semponto">${esc(e.message)}</span>`, null); return; }
    if (minha !== vez) return;
    const it = (r.precos?.itens || []).find(x => x.veiculo === v);
    if (it?.situacao === 'ok') return mostrar(`Preço para ${esc(dataHora(r.agendar_para || ag))}: <b>${esc(brl(it.preco))}</b>`, it.preco);
    if (it?.situacao === 'erro') return mostrar(`<span class="rt-semponto">${esc(it.erro || 'sem preço')}</span>`, null);
    if (tent < 6) setTimeout(() => { if (minha === vez) atualizar(tent + 1); }, 2500);
  };
  m.el.querySelectorAll('[name="rt-veic"]').forEach(i => i.onchange = () => atualizar());
  m.el.querySelectorAll('[data-inc-ok]').forEach(i => i.onchange = () => { q('[data-s]').disabled = preco == null || !rtIncOk(m.el); });
  m.el.querySelectorAll('[name="rt-quando"]').forEach(i => i.onchange = () => {
    const sim = m.el.querySelector('[name="rt-quando"]:checked').value === 'agendar';
    q('[data-ag]').hidden = !sim; ag = sim ? (q('[data-ag]').value || null) : null;
    if (sim && !ag) return mostrar('<span class="muted">Escolha a data e a hora.</span>', null);
    atualizar();
  });
  q('[data-ag]').onchange = () => { ag = q('[data-ag]').value || null; if (ag) atualizar(); };
  q('[data-v]').onclick = m.fechar;
  q('[data-s]').onclick = async e => {
    const btn = e.currentTarget, v = veic();
    let r;
    try {
      r = await ocupado(btn, async () => {
        if ((ro.incompletos || []).length) await api('rota_incompleto_ok', { rota_id: rotaId });
        return api('lalamove_chamar', { rota_id: rotaId, veiculo: v, agendar_para: ag, preco });
      });
    } catch { return; }
    if (r.confirmar) {   // o preço venceu ou mudou: quem chama confirma o valor novo (D272)
      toast('O preço mudou ou venceu. Confira o valor novo e chame de novo.', true);
      const it = (r.precos?.itens || []).find(x => x.veiculo === v);
      if (it?.situacao === 'ok') return mostrar(`Preço novo: <b>${esc(brl(it.preco))}</b>`, it.preco);
      mostrar('<span class="muted">Vendo o preço de novo…</span>', null);
      if (!ag) setTimeout(async () => {
        const x = await api('lalamove_cotar', { rota_id: rotaId, veiculos: [v] }, true, true).catch(() => null);
        const i2 = (x?.precos?.itens || []).find(y => y.veiculo === v);
        if (i2?.situacao === 'ok') { const o = okIt.find(y => y.veiculo === v); if (o) o.preco = i2.preco; mostrar(`Preço novo: <b>${esc(brl(i2.preco))}</b>`, i2.preco); }
        else mostrar('<span class="rt-semponto">Sem preço agora. Feche e tente de novo em instantes.</span>', null);
      }, 3000);
      else atualizar();
      return;
    }
    m.fechar();
    if (r.aviso) toast(r.aviso, true);
    else toast(r.rota_situacao === 'chamada' ? 'Rota chamada na Lalamove.' : 'Chamado enviado. A situação aparece em instantes.');
    RT().rota = rotaId;
    rtDesenhar(await api('rotas_montar'));
  };
  atualizar();
}

// "Chamada por fora" (D287): meio, valor e veículo; a rota fica travada, sem acompanhamento
function rtModalFora(rotaId) {
  const ro = rtDados.rotas.find(x => x.id === rotaId); if (!ro) return;
  const m = abrirModal({ titulo: `Chamada por fora · ${ro.nome}`, corpo: `
      <div class="small muted">Use quando a rota foi chamada no aplicativo da Lalamove, no Uber, no 99 ou por outro meio. O sistema não acompanha essa corrida.</div>
      <label class="campo">Por onde<select data-meio>${Object.entries(RT_MEIO).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label>
      <label class="campo">Valor da corrida (R$)<input type="text" inputmode="decimal" data-valor placeholder="0,00"></label>
      <label class="campo">Veículo (opcional)<input type="text" data-veic maxlength="40" placeholder="Ex.: moto, carro"></label>
      <div><button type="button" class="btn link peq" data-copiar>Copiar a rota em texto</button> <span class="small muted">para colar no aplicativo ou mandar ao motorista</span></div>
      ${rtHtmlIncompletos(ro)}`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Marcar como chamada</button>` });
  const q = s => m.el.querySelector(s);
  q('[data-copiar]').onclick = async () => { if (await copiarTexto(rtTextoRota(ro))) toast('Rota copiada.'); };
  q('[data-v]').onclick = m.fechar;
  q('[data-s]').onclick = async e => {
    const valor = parseFloat(String(q('[data-valor]').value).replace(/\./g, '').replace(',', '.'));
    if (!(valor > 0)) return toast('Informe o valor da corrida.', true);
    if (!rtIncOk(m.el)) return toast('Marque "Entregar mesmo assim" no pedido incompleto.', true);
    await rtAcao('rota_chamada_fora', { rota_id: rotaId, meio: q('[data-meio]').value, valor, veiculo: q('[data-veic]').value, incompleto_ok: true }, e.currentTarget);
    m.fechar(); toast('Rota marcada como chamada por fora.');
  };
}

/* ---------- aba "Melhor Envio" (D268, D269) ----------
   Pedidos de entrega que saem pelo Melhor Envio ("Enviar pelo Melhor Envio" na janelinha da rota, ou o número aqui).
   Cotação, etiqueta e onde postar são da Parte B; lá se decide como a postagem entra na rota. */
rota('melhor-envio', async (_p, el) => {
  if (!pode('monta_rota')) throw new Error('Seu perfil não monta rotas.');
  definirTopoEm(el, 'Expedição e entrega', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  const r = await api('melhor_envio_lista');
  const linha = c => `<tr>
      <td><a href="#/pedido/${esc(c.id)}"><b>#${esc(c.numero)}</b></a><div class="small muted">${esc(c.cliente || '')}</div></td>
      <td class="small">${esc(c.etapas || '')}<div class="muted">${c.entrega ? 'Entrega ' + esc(data(c.entrega)) : ''}</div></td>
      <td class="small muted">Parte B</td>
      <td class="dir"><button type="button" class="btn link peq" data-me-tirar="${esc(c.id)}">Não enviar pelo Melhor Envio</button></td>
    </tr>`;
  el.innerHTML = `${abasExpedicao('melhor-envio')}
    <div class="painel" style="margin-bottom:12px"><div style="display:flex;align-items:end;gap:8px;flex-wrap:wrap">
      <label class="campo" style="max-width:220px;margin:0">Marcar pedido para o Melhor Envio<input type="text" data-me-num placeholder="Nº do pedido"></label>
      <button type="button" class="btn prim" data-me-marcar>Marcar</button>
      <span class="small muted">Só pedido de entrega. Cotação e etiqueta chegam na Parte B.</span></div></div>
    <div class="painel">${r.melhor_envio.length ? `<div class="tabela-wrap"><table><thead><tr><th>Pedido</th><th>Onde está</th><th>Etiqueta</th><th></th></tr></thead>
      <tbody>${r.melhor_envio.map(linha).join('')}</tbody></table></div>` : '<div class="vazio">Nenhum pedido marcado para o Melhor Envio.</div>'}</div>`;
  $$('[data-me-tirar]', el).forEach(b => b.onclick = async () => { await ocupado(b, () => api('pedido_melhor_envio', { pedido_id: b.dataset.meTirar, marcar: false })); recarregar(); });
  const marcar = async btn => {
    const num = $('[data-me-num]', el).value.trim().replace(/^#/, ''); if (!num) return toast('Informe o número do pedido.', true);
    await ocupado(btn, () => api('pedido_melhor_envio', { numero: num, marcar: true }));
    toast(`Pedido #${num} marcado para o Melhor Envio.`); recarregar();
  };
  $('[data-me-marcar]', el).onclick = e => marcar(e.currentTarget);
  $('[data-me-num]', el).onkeydown = e => { if (e.key === 'Enter') marcar($('[data-me-marcar]', el)); };
});

/* ---------- mapa (D265) ----------
   Um mapa só por aba aberta (cada mapa novo conta na cota do Google): o mesmo é reaproveitado a cada desenho.
   Só os pinos numerados da rota aberta, sem linha. */
async function rtMapa(slot, ro) {
  if (!slot) return;
  const gm = await googleMaps().catch(() => null);
  if (!slot.isConnected) return;
  if (!gm) { slot.innerHTML = '<div class="vazio small">O mapa do Google não abriu. A rota funciona do mesmo jeito.</div>'; return; }
  try {
    const [{ Map }, { Marker }, { LatLngBounds, SymbolPath }] = await Promise.all([gm.importLibrary('maps'), gm.importLibrary('marker'), gm.importLibrary('core')]);
    let M = S.cache.rtMapa;
    if (!M) {
      const div = document.createElement('div'); div.className = 'rt-mapa';
      const b = rtDados?.balcao?.endereco || {};
      const centro = b.lat != null ? { lat: +b.lat, lng: +b.lng } : { lat: -23.55, lng: -46.63 };
      M = S.cache.rtMapa = { div, marc: [],
        map: new Map(div, { center: centro, zoom: 11, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false }) };
    }
    slot.replaceChildren(M.div);
    M.marc.forEach(x => x.setMap(null)); M.marc = [];
    const vis = (ro?.paradas || []).filter(p => !p.oculta);
    const pts = vis.map((p, i) => ({ p, n: i + 1 })).filter(x => x.p.lat != null);
    if (!pts.length) return;
    const bounds = new LatLngBounds();
    pts.forEach(({ p, n }) => {
      const pos = { lat: +p.lat, lng: +p.lng }; bounds.extend(pos);
      const mk = new Marker({ position: pos, map: M.map, title: `${n} · ${p.titulo}`,
        label: { text: String(n), color: '#fff', fontSize: '12px', fontWeight: '600' },
        icon: { path: SymbolPath.CIRCLE, scale: 13, fillColor: p.avisos.length ? '#c9861a' : p.acao === 'retirar' ? '#1d262d' : '#00a986', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
      mk.addListener('click', () => rtModalParada(p.id));
      M.marc.push(mk);
    });
    if (pts.length === 1) { M.map.setCenter(bounds.getCenter()); M.map.setZoom(14); }
    else M.map.fitBounds(bounds, { top: 60, bottom: 60, left: 400, right: 300 });
  } catch (e) { slot.innerHTML = `<div class="vazio small">O mapa do Google não abriu (${esc(e.message || 'erro')}). A rota funciona do mesmo jeito.</div>`; }
}
