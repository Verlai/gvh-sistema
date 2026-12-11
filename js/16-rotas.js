/* ---------- MONTAR ROTA (Módulo 5, Parte A2a, D255–D259, D262) ----------
   Aba "Montar rota" da Expedição (Gabriel, Diretor e Fátima: perfis.monta_rota).
   À esquerda, um card por pedido de entrega; à direita, o mapa com a coluna da rota por cima.
   "Ver rotas lado a lado" esconde o mapa e mostra as rotas como colunas, para passar pedidos de uma para outra.
   Tudo o que é regra fica no banco: quais pedidos viram card, de onde pegar, as paradas automáticas,
   os avisos e o texto do motoboy (fn_rota_cards, fn_rota_sync, fn_rota_json). Aqui só mostra e coleta.
   O mapa liga as paradas em linha reta (o caminho de GPS é a Parte A2b; preço e "Chamar" são da A3). */
const RT = () => (S.cache.rt ||= { modo: 'mapa', rota: null, prod: true, busca: '' });
let rtEl = null, rtDados = null, rtArrasto = null;

rota('rotas', async (_p, el) => {
  if (!pode('monta_rota')) throw new Error('Seu perfil não monta rotas.');
  rtEl = el;
  definirTopoEm(el, 'Expedição e entrega', `<button class="btn" onclick="rtTrocarModo()">${RT().modo === 'lado' ? 'Ver mapa' : 'Ver rotas lado a lado'}</button><button class="btn" onclick="recarregar()">Atualizar</button>`);
  rtDesenhar(await api('rotas_montar'));
});

function rtTrocarModo() { RT().modo = RT().modo === 'lado' ? 'mapa' : 'lado'; recarregar(); }

// toda ação devolve a tela inteira de novo (api_rotas_montar); desenha sem buscar outra vez
async function rtAcao(acao, dados, btn) {
  const r = await ocupado(btn, () => api(acao, dados));
  rtDesenhar(r);
  return r;
}

function rtDesenhar(r) {
  const el = rtEl; if (!el || !el.isConnected && !VISTAS.get('rotas')) return;
  rtDados = r;
  const st = RT();
  if (!r.rotas.some(x => x.id === st.rota)) st.rota = r.rotas[0]?.id || null;
  el.innerHTML = `${abasExpedicao('rotas')}
    <div class="rt rt-${st.modo}">
      <aside class="rt-esq painel">${rtHtmlCards(r)}</aside>
      <section class="rt-dir">${st.modo === 'lado' ? rtHtmlColunas(r) : rtHtmlMapa(r)}</section>
    </div>`;
  rtLigar(el, r);
  if (st.modo === 'mapa') rtMapa($('.rt-mapa-slot', el), r.rotas.find(x => x.id === st.rota));
}

/* ---------- cards ---------- */
function rtHtmlCards(r) {
  const st = RT(), b = st.busca.trim().toLowerCase();
  const todos = r.cards;
  const lista = todos.filter(c => (st.prod || !c.so_producao || c.rota_id)
    && (!b || String(c.numero).toLowerCase().includes(b) || String(c.cliente || '').toLowerCase().includes(b)));
  const ocultos = todos.filter(c => c.so_producao && !c.rota_id).length;
  return `<div class="rt-cab"><b>Pedidos</b> <span class="small muted">${lista.length}</span>
      <button type="button" class="btn link peq" data-rt-olho title="${st.prod ? 'Esconder' : 'Mostrar'} os pedidos que ainda estão todos em produção">${st.prod ? '👁 Produção' : '🚫 Produção'}${!st.prod && ocultos ? ` (${ocultos})` : ''}</button></div>
    <input type="search" class="rt-busca" data-rt-busca placeholder="Buscar nº ou cliente" value="${esc(st.busca)}" aria-label="Buscar pedido">
    <div class="rt-cards" data-rt-solta="fora" title="Solte aqui para tirar da rota">
      ${lista.length ? lista.map(rtHtmlCard).join('') : '<div class="vazio small">Nenhum pedido de entrega pronto ou para hoje.</div>'}
    </div>
    <div class="small muted rt-legenda"><span class="rt-cor atrasado"></span> atrasado <span class="rt-cor hoje"></span> entrega hoje <span class="rt-cor depois"></span> para depois</div>`;
}
function rtHtmlCard(c) {
  const varios = c.lugares.length > 1;
  const lug = c.lugares.map(l => `<span class="mk ${l.aviso ? 'mk-amb' : 'mk-cinza'}">${esc(String(l.rotulo).replace(/ \(buscar\)$/, ' · buscar'))}${varios || l.n > 1 ? ` (${l.n})` : ''}${l.previsao ? ` · prev. ${esc(ddmm(l.previsao))}` : ''}</span>`).join('');
  const falta = c.falta_pagamento ? `<span class="mk mk-verm" title="Só aviso: quem cobra é a Fátima, depois da entrega">${c.falta_valor ? 'Falta ' + esc(brl(c.falta_valor)) : 'Falta pagamento'}</span>` : '';
  const me = c.melhor_envio ? `<div class="small"><span class="mk mk-dig">Melhor Envio</span> ${c.postar_em ? 'Postar em: ' + esc(c.endereco || '') : '<b style="color:var(--vermelho)">Informe onde postar</b>'}</div>` : '';
  return `<div class="rt-card prazo-${esc(c.prazo)} ${c.rota_id ? 'na-rota' : ''}" draggable="true" data-rt-card="${esc(c.id)}">
      <div class="rt-card-l1"><a href="#/pedido/${esc(c.id)}"><b>#${esc(c.numero)}</b></a> <span class="cortar">${esc(c.cliente || '')}</span></div>
      <div>${lug}${c.outros ? `<span class="mk mk-cinza" title="Itens ainda na arte ou na pré-impressão">+${c.outros} em outras etapas</span>` : ''}${falta}</div>
      ${me || `<div class="small muted cortar">${esc(c.endereco || 'sem endereço de entrega')}${c.endereco && !c.tem_ponto ? ' · sem ponto no mapa' : ''}</div>`}
      <div class="rt-card-acoes">
        <span class="small muted">${c.entrega ? 'Entrega ' + esc(data(c.entrega)) : ''}</span>
        ${c.rota_id ? `<span class="mk mk-verde">na ${esc(c.rota_nome)}</span><button type="button" class="btn link peq" data-rt-tirar="${esc(c.id)}">Tirar</button>`
          : `<button type="button" class="btn peq" data-rt-incluir="${esc(c.id)}" title="Põe na rota aberta">+ Rota</button>`}
        <button type="button" class="btn link peq" data-rt-me="${esc(c.id)}">${c.melhor_envio ? 'Melhor Envio…' : 'Melhor Envio'}</button>
      </div>
    </div>`;
}

/* ---------- rota (paradas) ---------- */
function rtSub(p) {
  const nums = (p.pedidos || []).map(x => '#' + x.numero).join(', ');
  if (p.acao === 'retirar' && p.lugar === 'fornecedor')
    return `${(p.pedidos || []).length} entrega · ${(p.retiradas || []).length} retirada${nums ? ' · ' + nums : ''}`;
  if (p.acao === 'retirar' && p.lugar === 'balcao') return nums || 'nenhum pedido desta rota sai do balcão';
  if (p.lugar === 'cliente' || p.lugar === 'postagem') return [nums, p.endereco].filter(Boolean).join(' · ');
  return p.endereco || '';
}
function rtHtmlParada(p, rotaId) {
  return `<div class="rt-parada acao-${esc(p.acao)} ${p.avisos.length ? 'com-aviso' : ''}" draggable="true" data-rt-parada="${esc(p.id)}" data-rota="${esc(rotaId)}" title="Arraste para mudar a ordem; clique para ver o detalhe">
      <span class="rt-letra">${esc(p.letra || '')}</span>
      <div class="rt-parada-txt"><b>${esc(p.titulo)}</b>
        <div class="small muted cortar">${esc(rtSub(p))}</div>
        ${p.avisos.map(a => `<span class="mk mk-amb">${esc(a)}</span>`).join('')}
        ${p.lat == null ? '<span class="mk mk-cinza">sem ponto no mapa</span>' : ''}
        ${p.observacao ? `<div class="small rt-obs">${esc(p.observacao)}</div>` : ''}</div>
      <span class="seta">›</span>
    </div>`;
}
function rtHtmlRota(ro, compacta) {
  const vis = ro.paradas.filter(p => !p.oculta), ocu = ro.paradas.filter(p => p.oculta);
  return `<div class="rt-rota-cab"><b class="clicavel" data-rt-renomear="${esc(ro.id)}" title="Clique para trocar o nome">${esc(ro.nome)}</b>
      <span class="small muted">${ro.pedidos} ${ro.pedidos == 1 ? 'pedido' : 'pedidos'}</span>
      <button type="button" class="btn link peq" data-rt-apagar="${esc(ro.id)}">Apagar</button></div>
    ${ro.avisos.length ? `<div class="alerta small rt-avisos">${ro.avisos.map(a => `<div>${esc(a)}</div>`).join('')}</div>` : ''}
    <div class="rt-paradas" data-rt-solta="${esc(ro.id)}">
      ${vis.length ? vis.map(p => rtHtmlParada(p, ro.id)).join('') : '<div class="vazio small">Arraste os cards para cá.</div>'}
    </div>
    ${ocu.length ? blocoExp('rt-ocu-' + ro.id, `Paradas tiradas (${ocu.length})`, ocu.map(p => `<div class="small rt-ocu">${esc(p.titulo)} <button type="button" class="btn link peq" data-rt-mostrar="${esc(p.id)}">Voltar para a rota</button></div>`).join(''), false, 'leve') : ''}
    <div class="rt-rota-pe"><button type="button" class="btn peq" data-rt-nova-parada="${esc(ro.id)}">+ Parada</button>
      ${compacta ? '' : '<span class="small muted">Veículo, preço e chamar: Parte A3.</span>'}</div>
    ${ro.notas.length ? blocoExp('rt-notas-' + ro.id, 'O que mudou', ro.notas.map(n => `<div class="small">${esc(dataHora(n.em))} · ${esc(n.texto)}</div>`).join(''), false, 'leve') : ''}`;
}
function rtHtmlMapa(r) {
  const st = RT(), ro = r.rotas.find(x => x.id === st.rota);
  return `<div class="rt-mapa-slot"></div>
    <div class="rt-painel">
      <div class="chips rt-abas-rota">${r.rotas.map(x => `<button type="button" class="chip ${x.id === st.rota ? 'ativo' : ''}" data-rt-aba="${esc(x.id)}">${esc(x.nome)}</button>`).join('')}
        <button type="button" class="chip" data-rt-nova title="Nova rota">+ Nova rota</button></div>
      ${ro ? rtHtmlRota(ro) : '<div class="vazio small">Crie uma rota e arraste os cards para ela.</div>'}
    </div>`;
}
function rtHtmlColunas(r) {
  return `<div class="rt-colunas">${r.rotas.map(ro => `<div class="rt-col painel">${rtHtmlRota(ro, true)}</div>`).join('')}
    <div class="rt-col rt-col-nova"><button type="button" class="btn" data-rt-nova>+ Nova rota</button></div></div>`;
}

/* ---------- eventos ---------- */
function rtLigar(el, r) {
  const st = RT();
  const ol = $('[data-rt-olho]', el); if (ol) ol.onclick = () => { st.prod = !st.prod; rtDesenhar(rtDados); };
  const bu = $('[data-rt-busca]', el);
  if (bu) { let t; bu.oninput = () => { clearTimeout(t); t = setTimeout(() => { st.busca = bu.value; const p = bu.selectionStart; rtDesenhar(rtDados); const n = $('[data-rt-busca]', rtEl); if (n) { n.focus(); n.setSelectionRange(p, p); } }, 250); }; }
  $$('[data-rt-aba]', el).forEach(b => b.onclick = () => { st.rota = b.dataset.rtAba; rtDesenhar(rtDados); });
  $$('[data-rt-nova]', el).forEach(b => b.onclick = async () => { const x = await rtAcao('rota_salvar', {}, b); st.rota = x.rota_id; rtDesenhar(x); });
  $$('[data-rt-apagar]', el).forEach(b => b.onclick = async () => {
    const ro = r.rotas.find(x => x.id === b.dataset.rtApagar);
    if (await confirmar(`Apagar a ${ro.nome}? Os pedidos voltam para a lista.`, 'Apagar', true)) rtAcao('rota_salvar', { id: ro.id, apagar: true }, b);
  });
  $$('[data-rt-renomear]', el).forEach(b => b.onclick = () => rtRenomear(r.rotas.find(x => x.id === b.dataset.rtRenomear)));
  $$('[data-rt-incluir]', el).forEach(b => b.onclick = async () => {
    let rid = st.rota;
    if (!rid) { const x = await rtAcao('rota_salvar', {}, b); rid = st.rota = x.rota_id; }
    rtAcao('rota_pedido', { pedido_id: b.dataset.rtIncluir, rota_id: rid }, b);
  });
  $$('[data-rt-tirar]', el).forEach(b => b.onclick = () => rtAcao('rota_pedido', { pedido_id: b.dataset.rtTirar, rota_id: null }, b));
  $$('[data-rt-me]', el).forEach(b => b.onclick = () => rtModalMelhorEnvio(r.cards.find(c => c.id === b.dataset.rtMe)));
  $$('[data-rt-mostrar]', el).forEach(b => b.onclick = () => rtAcao('rota_parada', { id: b.dataset.rtMostrar, mostrar: true }, b));
  $$('[data-rt-nova-parada]', el).forEach(b => b.onclick = () => rtModalNovaParada(b.dataset.rtNovaParada));
  $$('[data-rt-parada]', el).forEach(d => d.onclick = e => { if (!e.target.closest('a,button')) rtModalParada(d.dataset.rtParada); });

  // arrastar: card → rota (põe o pedido), parada → outra posição, entrega → outra rota, entrega → lista (tira da rota)
  $$('[data-rt-card]', el).forEach(c => c.ondragstart = e => {
    rtArrasto = { t: 'card', id: c.dataset.rtCard, el: c }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.rtCard);
  });
  $$('[data-rt-parada]', el).forEach(c => c.ondragstart = e => {
    rtArrasto = { t: 'parada', id: c.dataset.rtParada, rota: c.dataset.rota, el: c }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.rtParada);
  });
  const limparMarca = () => $$('.rt-antes,.rt-fim,.rt-solta-sobre', el).forEach(x => x.classList.remove('rt-antes', 'rt-fim', 'rt-solta-sobre'));
  $$('[data-rt-solta]', el).forEach(z => {
    z.ondragover = e => {
      if (!rtArrasto) return; e.preventDefault(); limparMarca();
      if (z.dataset.rtSolta === 'fora') { z.classList.add('rt-solta-sobre'); return; }
      const { antes } = rtPosicao(z, e.clientY);
      if (antes) antes.classList.add('rt-antes'); else z.classList.add('rt-fim');
    };
    z.ondragleave = e => { if (!z.contains(e.relatedTarget)) limparMarca(); };
    z.ondrop = async e => {
      e.preventDefault(); limparMarca();
      const a = rtArrasto; rtArrasto = null; if (!a) return;
      const alvo = z.dataset.rtSolta, { pos } = rtPosicao(z, e.clientY, a.el);
      if (alvo === 'fora') {
        if (a.t === 'card') return;
        const p = rtParada(a.id);
        if (p && p.acao === 'entregar' && p.lugar === 'cliente') return rtAcao('rota_pedido', { pedido_id: p.pedido_id, rota_id: null });
        return toast('Para tirar esta parada, clique nela e use "Tirar".', true);
      }
      if (a.t === 'card') return rtAcao('rota_pedido', { pedido_id: a.id, rota_id: alvo, posicao: pos });
      if (a.rota === alvo) return rtAcao('rota_parada', { id: a.id, posicao: pos });
      const p = rtParada(a.id);
      if (p && p.acao === 'entregar' && p.lugar === 'cliente') return rtAcao('rota_pedido', { pedido_id: p.pedido_id, rota_id: alvo, posicao: pos });
      toast('Só a entrega de um pedido muda de rota. A retirada vai junto com o pedido.', true);
    };
  });
  $$('[draggable]', el).forEach(c => c.ondragend = () => { rtArrasto = null; limparMarca(); });
}
// posição (1, 2, …) onde a coisa arrastada vai entrar, sem contar ela mesma
function rtPosicao(zona, y, arrastado) {
  const filhos = [...zona.querySelectorAll('[data-rt-parada]')].filter(x => x !== arrastado);
  const i = filhos.findIndex(x => { const b = x.getBoundingClientRect(); return y < b.top + b.height / 2; });
  return { pos: i < 0 ? filhos.length + 1 : i + 1, antes: i < 0 ? null : filhos[i] };
}
function rtParada(id) {
  for (const ro of (rtDados?.rotas || [])) { const p = ro.paradas.find(x => x.id === id); if (p) return Object.assign({ _rota: ro }, p); }
  return null;
}

/* ---------- janelas ---------- */
function rtRenomear(ro) {
  const m = abrirModal({ titulo: 'Nome da rota', corpo: `<label class="campo">Nome<input type="text" data-n maxlength="40" value="${esc(ro.nome)}"></label>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async ev => { await rtAcao('rota_salvar', { id: ro.id, nome: m.el.querySelector('[data-n]').value }, ev.currentTarget); m.fechar(); };
}

// detalhe da parada: texto do motoboy, quem recebe, observação, subir/descer, tirar
function rtModalParada(id) {
  const p = rtParada(id); if (!p) return;
  const ro = p._rota, vis = ro.paradas.filter(x => !x.oculta), k = vis.findIndex(x => x.id === id);
  const entregaPed = p.acao === 'entregar' && p.lugar === 'cliente' && p.pedido_id;
  const peds = [...(p.pedidos || []), ...(p.retiradas || []).map(x => ({ ...x, retirada: true }))];
  const m = abrirModal({ titulo: `${p.letra ? p.letra + ' · ' : ''}${p.titulo}`, largo: true, corpo: `
      <div class="grade g2">
        <div><div class="small muted">Endereço</div>${esc(p.endereco || 'sem endereço')}${p.lat == null ? ' <span class="mk mk-cinza">sem ponto no mapa</span>' : ''}</div>
        <div><div class="small muted">Quem recebe / contato</div>${esc(p.quem || '—')}${p.telefone ? ' · ' + esc(fmtTel(p.telefone)) : ''}</div>
      </div>
      ${peds.length ? `<div><div class="small muted">Pedidos</div>${peds.map(x => `<div class="small"><a href="#/pedido/${esc(x.id)}">#${esc(x.numero)}</a>${x.retirada ? ' <span class="mk mk-cinza">retirada: vai para o balcão</span>' : ''} ${esc(x.itens || '')}</div>`).join('')}</div>` : ''}
      ${p.avisos.length ? `<div class="alerta small">${p.avisos.map(a => `<div>${esc(a)}</div>`).join('')}</div>` : ''}
      <div><div class="small muted">Texto para o motoboy</div><pre class="rt-texto">${esc(p.texto || '—')}</pre></div>
      <label class="campo">Observação (o que fazer nesta parada)<textarea data-obs rows="2" maxlength="300">${esc(p.observacao || '')}</textarea></label>`,
    rodape: `${p.oculta ? '' : `<button class="btn" data-sobe ${k <= 0 ? 'disabled' : ''}>↑ Subir</button><button class="btn" data-desce ${k < 0 || k >= vis.length - 1 ? 'disabled' : ''}>↓ Descer</button>`}
      ${entregaPed ? '<button class="btn perigo" data-tira-ped>Tirar o pedido da rota</button>' : (p.manual || p.acao === 'retirar') ? '<button class="btn perigo" data-tira>Tirar parada</button>' : ''}
      <button class="btn prim" data-s>Salvar observação</button>` });
  const q = s => m.el.querySelector(s);
  const ir = (dados, bt) => rtAcao('rota_parada', dados, bt).then(() => m.fechar());
  if (q('[data-sobe]')) q('[data-sobe]').onclick = e => ir({ id, posicao: k }, e.currentTarget);
  if (q('[data-desce]')) q('[data-desce]').onclick = e => ir({ id, posicao: k + 2 }, e.currentTarget);
  if (q('[data-tira]')) q('[data-tira]').onclick = e => ir({ id, tirar: true }, e.currentTarget);
  if (q('[data-tira-ped]')) q('[data-tira-ped]').onclick = e => rtAcao('rota_pedido', { pedido_id: p.pedido_id, rota_id: null }, e.currentTarget).then(() => m.fechar());
  q('[data-s]').onclick = e => ir({ id, observacao: q('[data-obs]').value }, e.currentTarget);
}

// parada à mão: retirar ou deixar no balcão, num fornecedor, num cliente ou em outro endereço, com observação
function rtModalNovaParada(rotaId) {
  const forn = rtDados.fornecedores || [];
  const m = abrirModal({ titulo: 'Nova parada', largo: true, corpo: `
      <div class="chips" data-acao>
        <label class="check"><input type="radio" name="rt-acao" value="retirar" checked> Retirar / buscar</label>
        <label class="check"><input type="radio" name="rt-acao" value="entregar"> Deixar / entregar</label></div>
      <label class="campo">Onde<select data-lugar>
        <option value="balcao">Balcão da GVH</option><option value="fornecedor">Fornecedor</option>
        <option value="cliente">Endereço de um cliente</option><option value="endereco">Outro endereço</option></select></label>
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
  q('[data-lugar]').onchange = mostrar;
  ligarBuscaCliente(q('[data-cli]'), async c => {
    q('[data-cli]').value = c.nome_fantasia || c.nome; endCli = null;
    const box = q('[data-cli-ends]'); box.textContent = 'Carregando endereços…';
    const l = ((await api('obter_cliente', { id: c.id }, true).catch(() => ({}))).cliente?.enderecos || []).filter(e => e.ativo !== false);
    box.innerHTML = l.length ? l.map(e => `<label class="check"><input type="radio" name="rt-ce" value="${esc(e.id)}"> <b>${esc(e.nome || '')}</b> ${esc(enderecoCliente(e))}</label>`).join('')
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

// Melhor Envio: marca o pedido e grava onde postar (D258). Com o endereço, o pedido pode ir para a rota.
function rtModalMelhorEnvio(c) {
  const m = abrirModal({ titulo: `Melhor Envio · pedido #${c.numero}`, largo: true, corpo: `
      <p class="small muted" style="margin:0">O pedido sai pelo Melhor Envio. Informe a agência ou o ponto onde postar: com o endereço, ele pode entrar na rota como "Postar no Melhor Envio".</p>
      <div data-end></div>`,
    rodape: `${c.melhor_envio ? '<button class="btn perigo" data-n>Não sai pelo Melhor Envio</button>' : ''}<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  const ed = editorEnderecos(m.el.querySelector('[data-end]'), c.postar_em ? [{ ...c.postar_em }] : [], true, { unico: true, titulo: 'Postar em' });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  const n = m.el.querySelector('[data-n]');
  if (n) n.onclick = e => rtAcao('pedido_melhor_envio', { pedido_id: c.id, marcar: false }, e.currentTarget).then(() => m.fechar());
  m.el.querySelector('[data-s]').onclick = async e => {
    const [x] = await ed.coletar();
    await rtAcao('pedido_melhor_envio', { pedido_id: c.id, marcar: true, postar_em: x || null }, e.currentTarget); m.fechar();
    if (!x) toast('Marcado para o Melhor Envio. Falta informar onde postar para pôr na rota.');
  };
}

/* ---------- mapa ----------
   Um mapa só por aba aberta (cada mapa novo conta na cota do Google): o mesmo é reaproveitado a cada desenho.
   Pinos das paradas da rota aberta, ligados em linha reta na ordem (A2a). */
async function rtMapa(slot, ro) {
  if (!slot) return;
  const gm = await googleMaps().catch(() => null);
  if (!slot.isConnected) return;
  if (!gm) { slot.innerHTML = '<div class="vazio small">O mapa do Google não abriu. A rota funciona do mesmo jeito.</div>'; return; }
  try {
    const [{ Map, Polyline }, { Marker }, { LatLngBounds, SymbolPath }] = await Promise.all([gm.importLibrary('maps'), gm.importLibrary('marker'), gm.importLibrary('core')]);
    let M = S.cache.rtMapa;
    if (!M) {
      const div = document.createElement('div'); div.className = 'rt-mapa';
      const b = rtDados?.balcao?.endereco || {};
      const centro = b.lat != null ? { lat: +b.lat, lng: +b.lng } : { lat: -23.55, lng: -46.63 };
      M = S.cache.rtMapa = { div, marc: [], linha: null,
        map: new Map(div, { center: centro, zoom: 12, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false }) };
    }
    slot.replaceChildren(M.div);
    M.marc.forEach(x => x.setMap(null)); M.marc = [];
    if (M.linha) { M.linha.setMap(null); M.linha = null; }
    const pts = (ro?.paradas || []).filter(p => !p.oculta && p.lat != null);
    if (!pts.length) return;
    const bounds = new LatLngBounds();
    pts.forEach(p => {
      const pos = { lat: +p.lat, lng: +p.lng }; bounds.extend(pos);
      const mk = new Marker({ position: pos, map: M.map, title: `${p.letra} · ${p.titulo}`,
        label: { text: String(p.letra || ''), color: '#fff', fontSize: '12px', fontWeight: '600' },
        icon: { path: SymbolPath.CIRCLE, scale: 13, fillColor: p.avisos.length ? '#c9861a' : p.acao === 'retirar' ? '#1d262d' : '#00a986', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
      mk.addListener('click', () => rtModalParada(p.id));
      M.marc.push(mk);
    });
    if (pts.length > 1) M.linha = new Polyline({ map: M.map, path: pts.map(p => ({ lat: +p.lat, lng: +p.lng })), strokeColor: '#2f6f9f', strokeOpacity: .8, strokeWeight: 4 });
    if (pts.length === 1) { M.map.setCenter(bounds.getCenter()); M.map.setZoom(14); }
    else M.map.fitBounds(bounds, { top: 40, bottom: 40, left: 380, right: 40 });
  } catch (e) { slot.innerHTML = `<div class="vazio small">O mapa do Google não abriu (${esc(e.message || 'erro')}). A rota funciona do mesmo jeito.</div>`; }
}
