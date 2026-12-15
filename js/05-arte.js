/* ---------- ARTE ---------- */
rota('arte', async (_p, el) => {
  S.cache.voltarArte = 'arte';
  const designers = S.base?.designers || [];
  definirTopoEm(el, 'Arte', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  if (S.cache.abaArte === 'designers' && !ehDiretor()) S.cache.abaArte = 'em_andamento';
  const f = S.cache.abaArte || (S.cache.abaArte = 'em_andamento');
  const fl = S.cache.filtroArteFila || (S.cache.filtroArteFila = 'todos');
  const des = S.cache.desArte || '';
  const abas = [['em_andamento', 'Em andamento'], ['concluidas', 'Concluídas'], ['todas', 'Todas']];
  if (ehDiretor()) abas.push(['designers', 'Pagamento dos designers']);   // só o Diretor (D239); o banco confere de novo
  const chips = `<div class="chips" style="margin-bottom:14px">${abas.map(([k, n]) => `<button class="chip ${f === k ? 'ativo' : ''}" onclick="S.cache.abaArte='${k}';recarregar()">${n}</button>`).join('')}</div>`;
  if (f === 'designers') return abaDesignersArte(el, chips);
  const b = S.cache.buscaArte || '';
  const vd = S.cache.vendArte || '';
  const r = await api('listar_artes', { situacao: f, designer_id: des || null, vendedor_id: vd || null, busca: b || null, limite: 100 });
  vistaDoEl(el).artes = r.artes;
  await carregarGabaritos().catch(() => {});
  el.innerHTML = `
    ${chips}
    ${barraFiltroArte({ artes: r.artes, filtro: fl, busca: b, aoFiltrar: 'filtrarFilaArte', idBusca: 'b-arte',
      vendedores: S.base?.vendedores || [], vendSel: vd, idVend: 'f-vend-arte', designers, desSel: des, idDes: 'f-des-arte' })}
    <p class="small muted">${r.total} arte(s)${b || vd || des ? ' no filtro' : ''}.</p>
    ${listaArtesResumo(r.artes.filter(filtroArteFn(fl)), 'interno')}`;
  ligarBuscaArte(el, '#b-arte', 'buscaArte');
  ligarFiltroArte(el, '#f-vend-arte', 'vendArte');
  ligarFiltroArte(el, '#f-des-arte', 'desArte');
  preencherArquivosArte(el);
});
function filtrarFilaArte(k) { S.cache.filtroArteFila = k; recarregar(); }

/* ---------- ARTES (AR2) ---------- */
// Cada pessoa tem uma cor no cadastro (Cadastros › Usuários). Sem cor, cai numa cor
// derivada do nome, para nunca ficar sem identificação visual.
const COR_PESSOA_PADRAO = '#5D6B73';
function corDaPessoa(nome, cor) {
  if (cor && /^#[0-9A-Fa-f]{6}$/.test(cor)) return cor;
  if (!nome) return COR_PESSOA_PADRAO;
  const p = ['#00838F', '#AD1457', '#5D4037', '#455A64', '#9E9D24', '#4527A0', '#C62828'];
  let h = 0; for (const c of String(nome)) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return p[h % p.length];
}
// texto branco ou escuro conforme o que der mais contraste com a cor de fundo,
// medido pela regra de contraste da WCAG — serve para qualquer cor que o diretor escolher
function luminancia(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrasteEntre = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const LUM_ESCURO = luminancia('#132A32');
function textoSobre(hex) {
  const L = luminancia(hex);
  return contrasteEntre(L, 1) >= contrasteEntre(L, LUM_ESCURO) ? '#fff' : '#132A32';
}
function tagPessoa(nome, cor, papel) {
  if (!nome) return '';
  const c = corDaPessoa(nome, cor);
  return `<span class="tag-pessoa" style="background:${c};color:${textoSobre(c)}" title="${esc(papel ? papel + ': ' + nome : nome)}">${esc(nome)}${papel ? `<span class="papel">${esc(papel)}</span>` : ''}</span>`;
}
const soPainelArte = () => !!S.perm.so_painel_arte;
const gerenciaArtes = () => !!S.perm.gerencia_artes;
const arteTipos = () => (S.base?.arte_tipos || []).filter(t => t.ativo);
const nomeTipoArte = c => (S.base?.arte_tipos || []).find(t => t.codigo === c)?.nome || c;

function tempoCurto(seg) {
  const s = Math.max(0, Math.round(Number(seg) || 0));
  if (s < 60) return s + ' s';
  const m = Math.round(s / 60); if (m < 60) return m + ' min';
  const h = Math.floor(m / 60), mm = m % 60;
  if (h < 24) return h + 'h' + (mm ? ' ' + mm + 'min' : '');
  const d = Math.floor(h / 24); return d + (d === 1 ? ' dia' : ' dias') + (h % 24 ? ' ' + (h % 24) + 'h' : '');
}
/* ---------- AR3c: montador de provas (arquivo montador.js, carregado só no clique) ---------- */
const podeMontarProva = a => ['a_fazer', 'em_criacao', 'em_alteracao', 'aguardando_cliente'].includes(a.situacao) && !!a.item_id;
let carregandoMontador = null;
async function copiarLinkProva(chave) {
  const link = location.origin + location.pathname + '#/prova/' + chave;
  try { await navigator.clipboard.writeText(link); toast('Link de aprovação copiado.'); } catch (e) { prompt('Copie o link:', link); }
}
async function carregarMontador() {
  if (!window.abrirMontador) {
    carregandoMontador = carregandoMontador || new Promise((ok, falha) => {
      const sc = document.createElement('script'); sc.src = 'montador.js?v=20261210a';
      sc.onload = ok; sc.onerror = () => { carregandoMontador = null; falha(new Error('Não foi possível abrir o montador de provas. Atualize a página (Ctrl+F5).')); };
      document.head.appendChild(sc);
    });
    try { await carregandoMontador; } catch (e) { toast(e.message, true); return false; }
  }
  return true;
}
async function montarProva(arteId) { if (await carregarMontador()) window.abrirMontador(arteId); }
// Vendedor (ou quem for) testa o arquivo do cliente contra o gabarito do item: só na tela, nada é salvo nem enviado
// (10/12) arteId: o botão de cada modelo testa aquele modelo, então item com vários modelos também pode "Usar arte do cliente"
async function testarArquivo(itemId, arteId) {
  const v = S.vistaAtual || {};
  const i = ((v.dados && v.dados.itens) || []).find(x => x.id === itemId);
  const a = (v.artes || []).find(x => x.item_id === itemId);
  const escolhida = arteId ? (v.artes || []).find(x => x.id === arteId) : null;
  const item = i ? { item_descricao: i.descricao, urgencia: i.urgencia } : a ? { item_descricao: a.item_descricao, urgencia: a.urgencia } : null;
  if (!item) return toast('Item não encontrado. Atualize a tela.', true);
  // AR4 caminho direto: arquivo do cliente dentro do gabarito vai como arquivo para impressão
  const pend = (v.artes || []).filter(x => x.item_id === itemId && ['a_fazer', 'em_criacao', 'aguardando_cliente', 'em_alteracao', 'pausada', 'aprovada'].includes(x.situacao));
  const statusItem = i ? i.status : a && a.item_status;
  const podeVend = !pode('so_painel_arte') && (pode('cria_pedidos') || gerenciaArtes());
  let direto = null;
  if (podeVend && ITEM_NA_ARTE.includes(statusItem)) {
    if (escolhida && pend.includes(escolhida)) direto = { arte: escolhida, motivo: null };
    else if (pend.length === 1) direto = { arte: pend[0], motivo: null };
    else direto = { arte: null, motivo: pend.length > 1 ? 'Este item tem mais de um modelo: use o botão "Testar arquivo do cliente" de cada modelo, no bloco Artes.'
                                                     : 'Este item não tem arte em andamento: use "Criar arte" no bloco Artes para poder usar o arquivo do cliente.' };
    if (direto.arte && item.urgencia && item.urgencia.digital && item.urgencia.digital.digital)
      direto = { arte: null, motivo: 'Item na impressão digital: a folha montada (A4/SRA3) é feita pelo designer. Use o caminho normal.' };
  }
  if (await carregarMontador()) window.abrirMontador(null, { teste: true, item, direto, aoUsar: usarArquivoCliente });
}
// Envia os arquivos do cliente como arquivo para impressão e encerra a arte (resolvida pelo vendedor)
async function usarArquivoCliente(arte, files, conf, aoProgresso) {
  let confirmarDesigner = false;
  if (arte.situacao !== 'a_fazer') {
    if (!(await confirmar(`${arte.designer_nome || 'O designer'} já começou esta arte. Usar o arquivo do cliente encerra a arte sem pagamento ao designer. Continuar?`, 'Usar o arquivo do cliente'))) return null;
    confirmarDesigner = true;
  }
  const ids = [];
  for (const [k, f] of files.entries()) {
    ids.push(await enviarArquivoDrive(arte.pedido_id, f, 'producao', arte.item_id, files.length > 1 ? `Cliente ${k + 1}` : 'Arquivo do cliente',
      fr => aoProgresso && aoProgresso(`Enviando ${f.name}… ${Math.round(fr * 100)}%`), null, { arte_id: arte.id }));
  }
  const r = await api('arte_usar_arquivo_cliente', { arte_id: arte.id, arquivo_ids: ids, confirmar: confirmarDesigner, conferencia: conf });
  toast(r.pre_impressao ? 'Arquivo do cliente enviado: o item foi para a pré-impressão.'
      : r.falta_pagamento ? 'Arquivo do cliente enviado. O item vai para a pré-impressão sozinho quando o pagamento entrar (ou o pedido for autorizado).'
      : r.item_status === 'arte_aprovada' ? 'Arquivo do cliente enviado: o item está pronto para a pré-impressão.'
      : 'Arquivo do cliente enviado e arte resolvida pelo vendedor.');
  recarregar();
  return r;
}
// Linha "Prova v2 · com o cliente desde…" no quadro da arte
function linhaProva(a) {
  const pv = a.prova; if (!pv) return '';
  const sit = { enviada: 'com o cliente', aprovada: 'aprovada', alteracao: 'cliente pediu alteração', substituida: 'substituída' }[pv.situacao] || pv.situacao;
  return `<div class="small muted" style="margin-top:6px">Prova v${pv.versao}${pv.modo === '3d' ? ' (3D)' : ''}${pv.final ? ' · <b>arte pronta para impressão</b>' : ''} · ${sit}${pv.decidido_nome ? ' por ' + esc(pv.decidido_nome) : ''} · ${dataHora(pv.decidido_em || pv.em)}</div>`;
}

// Filtros rápidos da fila. Cada um é uma pergunta que a equipe faz de verdade no dia a dia.
const FILTROS_ARTE = [
  ['todos', 'Todos', () => true],
  ['urgentes', 'Urgentes', a => a.urgente || urgenteProducao(a.urgencia)],
  ['a_fazer', 'Artes pendentes', a => a.situacao === 'a_fazer'],
  ['em_criacao', 'Em andamento', a => a.situacao === 'em_criacao' || a.situacao === 'em_alteracao'],
  ['em_alteracao', 'Alteração pedida', a => a.situacao === 'em_alteracao'],
  ['aguardando_cliente', 'Em aprovação', a => a.situacao === 'aguardando_cliente'],
  ['aprovada', 'Fechar arquivo', a => a.situacao === 'aprovada'],
  ['pausada', 'Pausadas', a => a.situacao === 'pausada'],
  ['atrasados', 'Atrasados', a => a.entrega_atrasada || a.tempo_estourado],
  ['sem_designer', 'Sem designer', a => !a.designer_id]
];
// Barra de filtros das telas de arte: busca por pedido, cliente, material, vendedor ou designer,
// no mesmo padrão da tela de Pedidos, mais os chips de situação.
function barraFiltroArte({ artes, filtro, busca, aoFiltrar, idBusca, designers, desSel, idDes, vendedores, vendSel, idVend }) {
  return `<div class="painel filtros">
    <div class="linha-form">
      <label class="campo" style="flex:2">Buscar<input type="search" id="${idBusca}" value="${esc(busca || '')}"
        placeholder="Número do pedido ou nome do cliente"></label>
      ${vendedores && vendedores.length ? `<label class="campo">Vendedor<select id="${idVend}"><option value="">Todos</option>
        ${vendedores.map(v => `<option value="${v.id}" ${vendSel === v.id ? 'selected' : ''}>${esc(v.nome)}</option>`).join('')}</select></label>` : ''}
      ${designers && designers.length ? `<label class="campo">Designer<select id="${idDes}"><option value="">Todos</option>
        ${designers.map(d => `<option value="${d.id}" ${desSel === d.id ? 'selected' : ''}>${esc(d.nome)}</option>`).join('')}</select></label>` : ''}
    </div>
    ${chipsFiltroArte(artes, filtro, aoFiltrar, true)}
  </div>`;
}
// liga um dropdown de filtro das telas de arte
function ligarFiltroArte(el, sel, chave) {
  const c = el.querySelector(sel); if (!c) return;
  c.onchange = () => { S.cache[chave] = c.value; recarregar(); };
}
function chipsFiltroArte(artes, atual, aoClicar, dentroDoPainel) {
  return `<div class="chips" style="margin-${dentroDoPainel ? 'top' : 'bottom'}:14px">${FILTROS_ARTE.map(([k, n, teste]) => {
    const q = artes.filter(teste).length;
    if (!q && k !== 'todos' && k !== atual) return '';
    return `<button class="chip ${atual === k ? 'ativo' : ''}" onclick="${aoClicar}('${k}')">${n} (${q})</button>`;
  }).join('')}</div>`;
}
const filtroArteFn = k => (FILTROS_ARTE.find(f => f[0] === k) || FILTROS_ARTE[0])[2];

/* ---------- telas de arte simples (14/10, teste do dono): lista curta e, no pedido, o passo a passo de cada material ---------- */
const ITEM_NA_ARTE = ['arte_a_fazer', 'arte_em_alteracao', 'arte_em_aprovacao', 'arte_pausada', 'arte_fechando', 'arte_aprovada'];
const ORDEM_PRINCIPAL = {
  designer: ['em_alteracao', 'aprovada', 'a_fazer', 'em_criacao', 'aguardando_cliente', 'pausada', 'pronta', 'resolvida_vendedor', 'cancelada'],
  interno: ['pausada', 'aguardando_cliente', 'pronta', 'em_alteracao', 'aprovada', 'a_fazer', 'em_criacao', 'resolvida_vendedor', 'cancelada'] };
function chipArte(a, modo) {
  const d = modo === 'designer', paraEnviar = !d && a.situacao === 'pronta' && a.item_status === 'arte_aprovada';
  const m = { a_fazer: [d ? 'Começar' : 'Arte pendente', 'prox-fazer'], em_criacao: ['Em andamento', 'prox-fazer'],
    em_alteracao: ['Alteração pedida', 'prox-alerta'], aguardando_cliente: [d ? 'Esperando o cliente' : 'Com o cliente', 'prox-espera'],
    pausada: d ? ['Pausada (com o vendedor)', 'prox-espera'] : ['Ajustar o material', 'prox-alerta'],
    aprovada: d ? ['Fechar arquivo', 'prox-acao'] : ['Aprovado pelo cliente', 'prox-espera'],
    pronta: paraEnviar ? ['Enviar para pré-impressão', 'prox-acao'] : ['Arquivo pronto', 'prox-ok'],
    resolvida_vendedor: ['Resolvida pelo vendedor', 'prox-ok'], cancelada: ['Cancelada', 'prox-espera'] }[a.situacao] || [a.situacao, 'prox-espera'];
  return `<span class="proximo ${m[1]}">${esc(m[0])}</span>`;
}
const artePrincipal = (lista, modo) => { const o = ORDEM_PRINCIPAL[modo === 'designer' ? 'designer' : 'interno']; return [...lista].sort((x, y) => o.indexOf(x.situacao) - o.indexOf(y.situacao))[0]; };
function entregaCurta(lista) {
  const p = lista[0], u = lista.map(a => a.urgencia).find(x => x && x.dias_para_entrega != null) || {}, d = u.dias_para_entrega;
  const txt = d == null ? (p.data_prevista_entrega ? 'Entrega ' + data(p.data_prevista_entrega) : 'Sem previsão')
    : d < 0 ? 'Entrega atrasada' : d === 0 ? 'Entrega hoje' : d === 1 ? 'Entrega amanhã' : 'Em dia · ' + data(p.data_prevista_entrega);
  const forte = d != null && d <= 1, cor = d != null && d <= 0 ? 'var(--vermelho)' : d === 1 ? '#9a6410' : 'var(--texto-2)';
  const urg = lista.some(a => a.urgente || urgenteProducao(a.urgencia));
  return `<span class="small" style="color:${cor};font-weight:${forte ? 600 : 400};white-space:nowrap">${txt}</span>${urg ? ' ' + badge('URGENTE', 'b-vermelho') : ''}`;
}
// Lista: uma linha por pedido — cliente, materiais, o próximo passo e a entrega
function listaArtesResumo(artes, modo) {
  if (!artes.length) return '<div class="painel"><div class="vazio">Nenhuma arte por aqui.</div></div>';
  const porPedido = new Map();
  artes.forEach(a => { if (!porPedido.has(a.pedido_id)) porPedido.set(a.pedido_id, []); porPedido.get(a.pedido_id).push(a); });
  // (09/12) colunas: pedido · cliente (materiais um embaixo do outro) / situação da arte / vendedor / designer / prazo
  const d = modo === 'designer', cls = d ? 'linha-arte sem-des' : 'linha-arte';
  return `<div class="painel lista-artes" style="padding:0">
    <div class="${cls} cab-lista" aria-hidden="true"><div>Pedido · cliente</div><div>Arte</div><div>Vendedor</div>${d ? '' : '<div>Designer</div>'}<div class="dir">Prazo</div></div>
    ${[...porPedido.values()].map(lista => {
    const p = lista[0], prin = artePrincipal(lista, modo), mats = [...new Set(lista.map(a => a.item_descricao))];
    const iguais = lista.filter(a => a !== prin && a.situacao === prin.situacao).length;
    const des = [...new Set(lista.map(a => a.designer_nome).filter(Boolean))];
    return `<a class="${cls}" href="#/arte-pedido/${p.pedido_id}">
      <div style="min-width:0"><b>${esc(p.pedido_numero)}</b> · ${esc(p.cliente_nome || 'Sem cliente')}
        ${mats.map(m => `<div class="small muted cortar">${esc(m)}</div>`).join('')}</div>
      <div>${chipArte(prin, modo)}${iguais ? ` <span class="small muted">+${iguais}</span>` : ''}</div>
      <div class="small">${esc(p.vendedor_nome || '—')}</div>
      ${d ? '' : `<div class="small">${des.length ? `<b>${esc(des.join(', '))}</b>` : '<span class="muted">Sem designer</span>'}</div>`}
      <div class="dir">${entregaCurta(lista)}</div></a>`;
  }).join('')}</div>`;
}
const PASSOS_ARTE = [['Pendente', ['a_fazer']], ['Em andamento', ['em_criacao', 'em_alteracao', 'pausada']], ['Em aprovação', ['aguardando_cliente']],
                     ['Aprovado pelo cliente', ['aprovada']], ['Arquivo pronto', ['pronta', 'resolvida_vendedor']]];
function passosArte(a) {
  const at = PASSOS_ARTE.findIndex(x => x[1].includes(a.situacao)), alerta = a.situacao === 'em_alteracao' || a.situacao === 'pausada';
  return `<div class="passos">${PASSOS_ARTE.map((x, i) => {
    const cls = i < at || (i === at && at === PASSOS_ARTE.length - 1) ? 'feito' : i === at ? 'atual' + (alerta ? ' alerta' : '') : '';
    const nome = i === at && a.situacao === 'pausada' ? 'Pausada (vendedor)' : i === at && a.situacao === 'em_alteracao' ? 'Alteração pedida' : x[0];
    return `<div class="${cls}">${nome}</div>`; }).join('')}</div>`;
}
// O pedido de alteração em destaque (do cliente, ou a devolução do vendedor)
function caixaAlteracao(a) {
  const alt = a.alteracao || {}, bruto = String(alt.texto || '');
  const daPre = /^Arte devolvida: pela pré-impressão/.test(bruto) && a.situacao === 'aprovada' && (!a.aprovada_em || !alt.em || new Date(alt.em) >= new Date(a.aprovada_em) - 5000);
  if (a.situacao !== 'em_alteracao' && a.situacao !== 'pausada' && !daPre) return '';
  const titulo = daPre ? 'URGENTE · A pré-impressão devolveu a arte: feche o arquivo para impressão de novo'
    : a.situacao === 'pausada' ? 'O cliente pediu mudança no material'
    : /^Arte devolvida:/.test(bruto) ? 'O vendedor devolveu a arte'
    : /^Material ajustado pelo vendedor:/.test(bruto) ? 'O vendedor ajustou o material'
    : /^Alteração no material:/.test(bruto) ? 'Voltou do vendedor (o cliente tinha pedido mudança no material)'
    : 'O cliente pediu alteração na arte';
  const txt = bruto.replace(/^(Alteração no material|Material ajustado pelo vendedor|Arte devolvida): (pela pré-impressão( \(URGENTE\))? — )?/, '');
  return `<div class="caixa-alteracao"><div class="tit">${titulo}</div>${txt ? `<div class="txt">${esc(txt)}</div>` : ''}${alt.em ? `<div class="small muted" style="margin-top:4px">${dataHora(alt.em)}</div>` : ''}</div>`;
}
// Item na digital: o designer monta a cartela na folha (SRA3 ou A4)
function linhaGabaritoDigital(u) {
  const l = u && u.digital && u.digital.digital && u.gabarito_digital; if (!l || !l.length) return '';
  return `<div class="small" style="margin-top:4px">${badge('Digital', 'b-digital')} <span class="muted">o designer monta a cartela na folha:</span> ${l.map(g => `<b>${esc(g.nome)}</b>${g.url ? ` · <a href="${esc(g.url)}" target="_blank" rel="noopener">abrir</a>` : ''}`).join(' · ')}</div>`;
}
function linhaGabaritoCurta(u) {
  if (!u) return '';
  if (u.digital && u.digital.digital && u.gabarito_digital) return (u.gabarito_nome ? `<div class="small" style="margin-top:4px"><span class="muted">Peça:</span> ${esc(u.grupo_nome || '')}${u.grupo_nome ? ' — ' : ''}${esc(u.gabarito_nome)}${u.gabarito_url ? ` · <a href="${esc(u.gabarito_url)}" target="_blank" rel="noopener">Abrir gabarito</a>` : ''}</div>` : '') + linhaGabaritoDigital(u);
  if (u.gabarito_nome) return `<div class="small" style="margin-top:4px"><span class="muted">Gabarito:</span> ${esc(u.grupo_nome || '')}${u.grupo_nome ? ' — ' : ''}${esc(u.gabarito_nome)}${u.gabarito_url ? ` · <a href="${esc(u.gabarito_url)}" target="_blank" rel="noopener">Abrir gabarito</a>` : ''}</div>`;
  return u.sem_gabarito ? '<div class="small muted" style="margin-top:4px">Sem gabarito neste material.</div>' : '';
}
// O que fazer agora em cada arte: um texto, o botão principal e o resto em "Mais opções"
function passoArteAcoes(a, modo, podeMexer) {
  const d = modo === 'designer', id = a.id, s = a.situacao, naArte = ITEM_NA_ARTE.includes(a.item_status);
  const B = (txt, fn, prim) => `<button class="btn ${prim ? 'prim' : ''} peq" onclick="${fn}">${txt}</button>`;
  let texto = '', bot = [], mais = [];
  const pausar = B('Pausar (alteração no material)', `modalAlteracaoCliente('${id}', true)`);
  if (d) {
    if (s === 'a_fazer') { texto = 'Comece quando for trabalhar nesta arte.'; bot.push(B('Começar a arte', `arteSituacao('${id}','em_criacao')`, 1)); }
    else if (s === 'em_criacao') { texto = 'Faça a arte e envie a prova para o cliente aprovar.'; bot.push(B('Montar prova', `montarProva('${id}')`, 1));
      mais.push(B('Enviei a prova por fora', `arteSituacao('${id}','aguardando_cliente')`), pausar); }
    else if (s === 'em_alteracao') { texto = 'Faça a alteração e envie a nova prova.'; bot.push(B('Montar nova prova', `montarProva('${id}')`, 1));
      mais.push(B('Enviei a prova por fora', `arteSituacao('${id}','aguardando_cliente')`), pausar); }
    else if (s === 'aguardando_cliente') { texto = 'A prova está com o cliente. Quando ele responder pelo link, a arte muda sozinha.';
      bot.push(B('Cliente aprovou', `arteSituacao('${id}','aprovada')`), B('Cliente pediu alteração', `modalAlteracaoCliente('${id}')`));
      mais.push(B('Nova versão da prova', `montarProva('${id}')`)); }
    else if (s === 'pausada') texto = 'A arte está com o vendedor. Quando ele ajustar o material, ela volta para você.';
    else if (s === 'aprovada') { texto = 'O cliente aprovou. Agora feche o arquivo para impressão.'; bot.push(B('Enviar arquivo para impressão', `modalFecharArte('${id}')`, 1)); mais.push(pausar); }
    else if (s === 'pronta') texto = a.item_status === 'arte_aprovada' ? 'Arquivo pronto. O vendedor vai enviar para a pré-impressão.' : 'Arquivo pronto. O material já seguiu para a pré-impressão.';
    else if (s === 'resolvida_vendedor') texto = 'Resolvida pelo vendedor.';
    if (a.item_id && naArte && s !== 'cancelada') mais.push(B('Enviar arquivo', `modalEnviarArteDesigner('${id}')`));
  } else {
    const comDesigner = a.designer_nome ? ` (${esc(a.designer_nome)})` : '';
    // (09/12) "Com o designer…" saiu: a situação já aparece nos passos e o designer no topo do bloco
    if (!a.designer_id && ['a_fazer', 'em_criacao', 'em_alteracao'].includes(s)) texto = 'Sem designer.';
    else if (s === 'aguardando_cliente') { texto = 'A prova está com o cliente.';
      if (podeMexer) bot.push(B('Cliente aprovou', `arteSituacao('${id}','aprovada')`), B('Cliente pediu alteração', `modalAlteracaoCliente('${id}')`)); }
    else if (s === 'pausada') { texto = 'O cliente pediu mudança no material. Ajuste o item no pedido e devolva para o designer.';
      if (podeMexer) bot.push(B('Material ajustado · devolver para o designer', `arteSituacao('${id}','em_alteracao',2)`, 1)); }
    else if (s === 'aprovada') texto = `Aprovado pelo cliente. O designer${comDesigner} vai fechar o arquivo para impressão.`;
    else if (s === 'pronta') {
      if (a.item_status === 'arte_aprovada' && podeStatus('pre_impressao')) { texto = 'Arquivo pronto para impressão. Confira e envie.'; bot.push(B('Enviar para pré-impressão', `enviarPreImpressao('${a.item_id}')`, 1)); }
      else texto = naArte ? 'Arquivo pronto para impressão.' : 'Arquivo pronto. O item já está na pré-impressão ou adiante.'; }
    else if (s === 'resolvida_vendedor') texto = 'Resolvida pelo vendedor.';
    if (podeMexer) {
      if (podeMontarProva(a) && a.designer_id) mais.push(B(s === 'aguardando_cliente' ? 'Nova versão da prova' : 'Montar prova', `montarProva('${id}')`));
      if ((s === 'aprovada' || s === 'pronta') && naArte) mais.push(B('Devolver para o designer', `arteSituacao('${id}','em_alteracao',1)`));
      if (['a_fazer', 'em_criacao', 'em_alteracao', 'aguardando_cliente', 'pausada', 'aprovada'].includes(s)) {
        mais.push(B('Editar', `modalArteEditar('${id}')`), B('Resolvida pelo vendedor', `arteResolverVendedor('${id}')`)); }
    } else bot = [];
  }
  if (a.item_id) mais.push(B('Conversa' + (a.ultima_mensagem_em ? ' •' : ''), `modalConversaArte('${id}')`));
  // testar o arquivo do cliente (abre o montador; dá para usar o arquivo como arte): à vista enquanto a arte está em andamento
  if (!d && a.item_id) (naArte && !['pronta', 'resolvida_vendedor', 'cancelada'].includes(s) ? bot : mais).push(B('Testar arquivo do cliente', `testarArquivo('${a.item_id}','${id}')`));
  return { texto, bot, mais };
}
// Nome do modelo: o designer no modelo dele; vendedor/Diretor quando podem mexer na arte (o banco confere de novo)
function podeNomearModelo(a, modo, podeMexer) {
  if (a.situacao === 'cancelada' || !ITEM_NA_ARTE.includes(a.item_status)) return false;
  return modo === 'designer' ? a.designer_id === S.usuario.id : podeMexer && (pode('cria_pedidos') || gerenciaArtes());
}
// "dar nome / trocar nome" ao lado do título do modelo: abre o campo ali mesmo
document.addEventListener('click', e => {
  const l = e.target.closest && e.target.closest('[data-nomear]'); if (!l) return;
  e.preventDefault();
  const box = l.parentElement.querySelector(`[data-nomear-box="${l.dataset.nomear}"]`); if (!box) return;
  box.classList.toggle('hidden'); if (!box.classList.contains('hidden')) box.querySelector('input').focus();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-modelo-nome]')) { e.preventDefault(); e.target.blur(); }
});
// Quantidade e nome dos modelos: um ouvinte só, para a tela do pedido e o painel do designer
document.addEventListener('change', async e => {
  const q = e.target.closest && e.target.closest('[data-qtd-artes]');
  if (q) {
    try { await api('item_qtd_artes', { item_id: q.dataset.qtdArtes, qtd: Number(q.value) }); toast('Quantidade de modelos atualizada.'); }
    catch (er) { toast(er.message, true); }
    return recarregar();
  }
  const n = e.target.closest && e.target.closest('[data-modelo-nome]');
  if (n) {
    try { await api('arte_modelo_nome', { arte_id: n.dataset.modeloNome, nome: n.value.trim() }); toast('Nome do modelo salvo.'); }
    catch (er) { toast(er.message, true); }
    recarregar();
  }
});
// Um material (item) com as artes dele: passo a passo, alteração em destaque e o próximo passo
function blocoMaterialArte(as, modo, o = {}) {
  const it = as[0], u = it.urgencia, podeMexer = o.podeMexer !== false;
  const urg = as.some(a => a.urgente) || urgenteProducao(u);
  const ativa = as.some(a => ['a_fazer', 'em_criacao', 'aguardando_cliente', 'em_alteracao', 'pausada', 'aprovada'].includes(a.situacao));
  return `<div class="material-arte${o.compacto ? ' compacto' : ''}">
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline">
      <h3 class="tit-material">${esc(it.item_descricao)} <span class="small muted" style="font-weight:400">${it.quantidade ? num(it.quantidade) + ' un' : ''}</span></h3>
      <div>${urg ? badge('URGENTE', 'b-vermelho') : ''}${modo !== 'designer' && as.some(a => a.falta_pagamento) ? ' ' + badge('Falta pagamento', 'b-ambar') : ''}${seloConferencia(u && u.conferencia)}</div></div>
    ${linhaGabaritoCurta(u)}
    ${as.length > 1 && as.some(a => a.valor != null) ? `<div class="small muted" style="margin-top:4px">${as.length} modelos · ${brl(as.reduce((s, a) => s + Number(a.valor || 0), 0))} para o designer</div>` : ''}
    ${it.item_observacao ? `<div class="small" style="margin-top:6px"><span class="muted">Observação do item${as.length > 1 ? ' (vale para todos os modelos)' : ''}:</span> ${esc(it.item_observacao)}</div>` : ''}
    ${[...as].sort((x, y) => (x.modelo_num || 99) - (y.modelo_num || 99)).map((a, k) => { const ac = passoArteAcoes(a, modo, podeMexer);
      const nomeia = as.length > 1 && podeNomearModelo(a, modo, podeMexer);
      return `<div>${as.length > 1 ? `<div class="small" style="margin-top:12px;font-weight:600">Modelo ${a.modelo_num || k + 1} de ${as.length}${a.modelo_nome ? ' · ' + esc(a.modelo_nome) : ''}${a.incluida_pela_designer && modo !== 'designer' ? ' ' + badge('incluído pelo designer', 'b-ambar') : ''}
          ${nomeia ? `<a href="#" class="small" style="font-weight:400;margin-left:6px" data-nomear="${a.id}">${a.modelo_nome ? 'trocar nome' : 'dar nome'}</a>
            <span class="hidden" data-nomear-box="${a.id}" style="font-weight:400;margin-left:6px"><input type="text" maxlength="60" value="${esc(a.modelo_nome || '')}" placeholder="Ex.: Dra. Ana · aparece para o cliente" style="max-width:240px;font-size:12px;padding:3px 6px" data-modelo-nome="${a.id}"></span>` : ''}</div>` : ''}
        ${passosArte(a)}
        ${caixaAlteracao(a)}
        ${a.instrucoes ? `<div class="small" style="margin-top:6px"><b>Instruções do vendedor:</b> ${esc(a.instrucoes)}</div>` : ''}
        ${ac.texto || ac.bot.length ? `<div class="proximo-passo">${ac.texto ? `<div class="o-que">${ac.texto}</div>` : ''}${ac.bot.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${ac.bot.join('')}</div>` : ''}</div>` : ''}
        ${blocoExp('mais-arte-' + a.id, 'Mais opções e detalhes', `
          ${ac.mais.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${ac.mais.join('')}</div>` : ''}
          ${linhaProva(a)}
          <div class="small muted" style="margin-top:6px">${esc(nomeTipoArte(a.tipo))} · designer ${tempoCurto(a.seg_designer)} · cliente ${tempoCurto(a.seg_cliente)}${a.seg_vendedor ? ' · vendedor ' + tempoCurto(a.seg_vendedor) : ''}${a.tempo_estourado ? ' · <b>passou do tempo previsto</b>' : ''}${a.valor != null ? ' · ' + brl(a.valor) : ''}</div>
          ${modo !== 'designer' && a.designer_nome ? `<div class="small muted">Designer: ${esc(a.designer_nome)}</div>` : ''}
          <div data-arte-arq="${a.id}" data-arte-item="${a.item_id || ''}" class="small" style="margin-top:6px"></div>
          ${k === 0 && it.item_id ? htmlGabaritoItem(it.item_id, it.gabarito_grupo_id, u, ativa && (modo === 'designer' || pode('cria_pedidos') || gerenciaArtes() || pode('gerencia_cadastros'))) : ''}
          ${k === 0 && modo === 'designer' && it.item_id && ITEM_NA_ARTE.includes(it.item_status) && as.some(x => x.designer_id === S.usuario.id)
            ? `<label class="small muted" style="display:flex;gap:6px;align-items:center;margin-top:8px">Modelos deste material <input type="number" min="1" max="20" value="${as.length}" style="width:64px" data-qtd-artes="${it.item_id}">
                <span class="muted">(o vendedor é avisado do modelo que você incluir)</span></label>` : ''}
          ${k === 0 && o.extraItem ? o.extraItem : ''}`, false, 'leve')}</div>`; }).join('')}
  </div>`;
}
// Tela do pedido na arte: cabeçalho curto e um bloco por material
function detalheArtesPedido(artes, modo) {
  const p = artes[0];
  const porItem = new Map();
  artes.forEach(a => { const k = a.item_id || a.id; if (!porItem.has(k)) porItem.set(k, []); porItem.get(k).push(a); });
  const zap = p.cliente_whatsapp ? `<a class="btn peq" href="https://wa.me/${esc(p.cliente_whatsapp)}" target="_blank" rel="noopener">WhatsApp do cliente</a>` : '';
  return `<div class="painel" style="padding:14px 18px;margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <div><b style="font-size:17px">${esc(p.cliente_nome || 'Sem cliente')}</b>
        <div class="small muted">Vendedor: ${esc(p.vendedor_nome || '—')} · ${entregaCurta(artes)}</div></div>${zap}</div></div>
    ${[...porItem.values()].map(as => blocoMaterialArte(as, modo)).join('')}`;
}

async function arteSituacao(id, situacao, pedeObs) {
  let obs = null;
  if (pedeObs === 2) {
    obs = prompt('O que foi ajustado no material? (opcional — aparece na conversa da arte)');
    if (obs == null) return;
  } else if (pedeObs) {
    obs = prompt(situacao === 'em_alteracao' ? 'O que precisa mudar? (motivo da devolução)' : 'Observação:');
    if (obs == null || !obs.trim()) return;
  }
  try { await api('arte_situacao', { id, situacao, obs: obs ? obs.trim() : null }); toast('Arte atualizada.'); recarregar(); }
  catch (e) { toast(e.message, true); }
}
// O cliente só escreve; quem decide se é alteração na arte ou no material é o designer (ou o vendedor).
function modalAlteracaoCliente(id, soMaterial) {
  const a = (S.vistaAtual?.artes || []).find(x => x.id === id) || {};
  const m = abrirModal({ titulo: soMaterial ? 'Pausar: alteração no material' : 'Cliente pediu alteração', corpo: `
    ${soMaterial ? '' : `<div class="campo">Que tipo de alteração?
      <label class="caixa-linha" style="margin-top:6px"><input type="radio" name="tipo-alt" value="em_alteracao" checked>
        <span><b>Na arte</b><br><span class="small muted">Texto, cor, layout, foto… A arte volta para <b>Em andamento</b> com o designer.</span></span></label>
      <label class="caixa-linha" style="margin-top:6px"><input type="radio" name="tipo-alt" value="pausada">
        <span><b>No material</b><br><span class="small muted">Quantidade, tamanho, papel, acabamento… A arte fica <b>Pausada</b> e vai para o vendedor ajustar o pedido.</span></span></label></div>`}
    ${soMaterial ? '<p class="small muted" style="margin:0">A arte fica <b>Pausada · com o vendedor</b>. Quando ele ajustar o pedido, devolve para você.</p>' : ''}
    <label class="campo">O que o cliente pediu *<textarea id="alt-txt" rows="3" placeholder="Ex.: trocar o telefone / quer 500 unidades em vez de 250"></textarea></label>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  const bs = m.el.querySelector('[data-s]');
  bs.onclick = async () => {
    const txt = m.el.querySelector('#alt-txt').value.trim();
    if (!txt) return toast('Escreva o que o cliente pediu.', true);
    const para = soMaterial ? 'pausada' : m.el.querySelector('[name=tipo-alt]:checked').value;
    try { await ocupado(bs, () => api('arte_situacao', { id, situacao: para, obs: txt })); m.fechar();
      toast(para === 'pausada' ? 'Arte pausada. O vendedor foi avisado.' : 'Arte de volta para Em andamento.'); recarregar(); } catch (e) {}
  };
}
// Fechar a arte = enviar o arquivo para impressão. É aqui que o designer passa a receber pela arte.
function modalFecharArte(id) {
  const a = (S.vistaAtual?.artes || []).find(x => x.id === id); if (!a) return;
  // item na digital: o arquivo para impressão é a folha montada (A4 22×32 ou SRA3 32×45); gabarito "cabe na área" (apostila) não precisa
  const gr = a.urgencia && a.urgencia.gabarito_medidas && a.urgencia.gabarito_medidas.regras;
  const dig = !!(a.urgencia && a.urgencia.digital && a.urgencia.digital.digital) && !(gr && gr.modo === 'area');
  let folhaOk = null;
  const m = abrirModal({ titulo: `Arquivo para impressão · ${a.item_descricao}`, corpo: `
    <p class="small muted" style="margin:0">O cliente aprovou a prova. Envie o arquivo final de produção (sem linhas de gabarito). Ao enviar, a arte fica <b>Arquivo pronto para impressão</b> e o vendedor pode mandar o item para a pré-impressão.</p>
    ${a.urgencia && (a.urgencia.gabarito_nome || a.urgencia.grupo_nome) ? `<p class="small" style="margin:8px 0 0"><span class="muted">Gabarito:</span> ${esc(a.urgencia.grupo_nome || '')}${a.urgencia.gabarito_nome ? ' — ' + esc(a.urgencia.gabarito_nome) : ''}</p>` : ''}
    ${dig ? `<div class="alerta" style="margin-top:8px"><b>Item na impressão digital</b>${a.urgencia.digital.motivo ? ` (${esc(a.urgencia.digital.motivo)})` : ''}: envie a <b>folha montada</b> em PDF (A4 22 × 32 cm ou SRA3 32 × 45 cm). O sistema confere o tamanho.</div>` : ''}
    <label class="campo">${dig ? 'Folha montada' : 'Arquivo(s)'} *<input type="file" id="fa-arq" multiple accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.ai,.eps,.psd,.cdr,.svg,.zip"></label>
    <div id="fa-folha" class="small"></div>
    <label class="campo">Identificação <span class="muted">(opcional — ex.: Frente, Verso, Faca)</span><input type="text" id="fa-rot" maxlength="40" value="${dig ? 'Folha montada' : ''}"></label>
    <div id="fa-status" class="small"></div>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Enviar e fechar a arte</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  if (dig) m.el.querySelector('#fa-arq').onchange = async () => {
    const box = m.el.querySelector('#fa-folha'), arqs = [...m.el.querySelector('#fa-arq').files]; folhaOk = null; box.innerHTML = '';
    if (!arqs.length || !(await carregarMontador())) return;
    const linhas = [];
    folhaOk = true;
    for (const f of arqs) {
      let md = null; try { md = await window.medirArquivoMm(f); } catch (e) {}
      const nome = md && window.folhaDigitalMm(md.w, md.h);
      if (!nome) folhaOk = false;
      linhas.push(!md ? `<span style="color:var(--vermelho)">${esc(f.name)}: não é PDF, o tamanho não foi conferido.</span>`
        : nome ? `<span style="color:#007a61">✓ ${esc(f.name)}: folha ${nome} (${fmtMm(Math.round(md.w))} × ${fmtMm(Math.round(md.h))} mm).</span>`
        : `<span style="color:var(--vermelho)">${esc(f.name)}: ${fmtMm(Math.round(md.w))} × ${fmtMm(Math.round(md.h))} mm, não é A4 (220 × 320) nem SRA3 (320 × 450).</span>`);
    }
    box.innerHTML = linhas.join('<br>');
  };
  const bs = m.el.querySelector('[data-s]');
  bs.onclick = async () => {
    const arqs = [...m.el.querySelector('#fa-arq').files];
    if (!arqs.length) return toast(dig ? 'Escolha a folha montada.' : 'Escolha o arquivo para impressão.', true);
    // AR3b: conferência do arquivo para impressão (só avisa; vermelho pede "enviar mesmo assim" com motivo)
    if (!(await carregarMontador())) return;
    const conf = await window.conferirArquivosParaImpressao({ files: arqs, urgencia: a.urgencia, descricao: a.item_descricao, prova: a.prova, folha: dig,
      limiteMb: (S.cache.gabaritos && S.cache.gabaritos.dados && S.cache.gabaritos.dados.limite_mb) || 100 });
    if (!conf) return;
    const st = m.el.querySelector('#fa-status'), rot = m.el.querySelector('#fa-rot').value.trim();
    bs.disabled = true; bs.classList.add('ocupado'); const ids = [];
    for (const arq of arqs) {
      try { ids.push(await enviarArquivoDrive(a.pedido_id, arq, 'producao', a.item_id, rot, f => { st.textContent = `Enviando ${arq.name}… ${Math.round(f * 100)}%`; }, null, { arte_id: a.id })); }
      catch (e) { toast(`${arq.name}: ${e.message}`, true); }
    }
    if (!ids.length) { bs.disabled = false; bs.classList.remove('ocupado'); st.textContent = ''; return; }
    try { await api('conferencia_registrar', { arte_id: a.id, arquivo_ids: ids, origem: 'fechar_arte', ...conf }, true); }
    catch (e) { toast('O arquivo foi enviado, mas a conferência não ficou registrada: ' + e.message, true); }
    try { const r = await api('arte_situacao', { id, situacao: 'pronta' }); m.fechar();
      toast(r.arte && r.arte.item_status === 'pre_impressao' ? 'Arte fechada. O pedido tem pagamento: o item já foi para a pré-impressão.'
          : r.arte && r.arte.item_status === 'arte_aprovada' ? 'Arte fechada: arquivo pronto. Como o pedido ainda não tem pagamento, o vendedor envia para a pré-impressão.'
          : 'Arte fechada: arquivo pronto para impressão.'); recarregar(); }
    catch (e) { bs.disabled = false; bs.classList.remove('ocupado'); st.textContent = 'O arquivo foi enviado, mas a arte não fechou. Tente de novo.'; }
  };
}
// Item com arquivo pronto: o vendedor confere e envia para a pré-impressão (a trava de pagamento continua valendo)
async function enviarPreImpressao(ids) {
  const lista = String(ids).split(',').filter(Boolean); if (!lista.length) return;
  try { await api('mudar_status_itens', { itens: lista, status: 'pre_impressao' }); toast(lista.length > 1 ? `${lista.length} itens enviados para a pré-impressão.` : 'Item enviado para a pré-impressão.'); recarregar(); }
  catch (e) {}
}
async function arteResolverVendedor(id) {
  const ok = confirm('Marcar esta arte como resolvida pelo vendedor? Ela sai da fila do designer e não gera pagamento para ele.');
  if (!ok) return;
  const fazer = async (confirmar) => {
    const r = await api('arte_resolver_vendedor', confirmar ? { id, confirmar: true } : { id });
    toast('Arte resolvida pelo vendedor.');
    await oferecerPreImpressao(r.arte);
    recarregar();
  };
  try { await fazer(false); }
  catch (e) {
    if (e.codigo === 'CONFIRMAR') {
      if (!confirm(e.message + '\n\nConfirmar e encerrar a arte?')) return;
      try { await fazer(true); } catch (e2) { toast(e2.message, true); }
    } else toast(e.message, true);
  }
}
// Com a arte resolvida, o item pode já seguir. Perguntamos em vez de mover sozinho:
// o pagamento e a autorização continuam valendo, e a trava do banco responde se não puder.
async function oferecerPreImpressao(arte) {
  if (!arte || !arte.item_id) return;
  if (![ 'arte_a_fazer', 'arte_em_alteracao', 'arte_em_aprovacao', 'arte_pausada', 'arte_fechando', 'arte_aprovada'].includes(arte.item_status)) return;
  if (!podeStatus('pre_impressao')) return;
  let r; try { r = await api('listar_artes', { situacao: 'em_andamento', pedido_id: arte.pedido_id, limite: 100 }, true); } catch { return; }
  const pendentes = (r.artes || []).filter(a => a.item_id === arte.item_id);
  if (pendentes.length) {
    toast(`O material "${arte.item_descricao}" ainda tem ${pendentes.length} arte(s) em andamento.`);
    return;
  }
  if (!confirm(`O material "${arte.item_descricao}" está em ${nomeStatusItem(arte.item_status)} e já não tem arte pendente.\n\nEnviar para a pré-impressão agora?`)) return;
  try { await api('mudar_status_itens', { itens: [arte.item_id], status: 'pre_impressao' }); toast('Item enviado para a pré-impressão.'); }
  catch (e) {
    toast(e.message, true);
  }
}
function modalArteEditar(id) {
  const a = (S.vistaAtual?.artes || []).find(x => x.id === id); if (!a) return;
  const m = abrirModal({
    titulo: `Arte · ${a.item_descricao}`, corpo: `
    <form id="f-arte-ed" class="grade">
      <label class="campo">Tipo de arte<select name="tipo">${arteTipos().map(t => `<option value="${esc(t.codigo)}" ${a.tipo === t.codigo ? 'selected' : ''}>${esc(t.nome)}${t.valor != null ? ' — ' + brl(t.valor) : ''}</option>`).join('')}</select></label>
      <label class="campo">Instruções para o designer<textarea name="instrucoes" rows="3">${esc(a.instrucoes || '')}</textarea></label>
      <label class="caixa-linha"><input type="checkbox" name="urgente" ${a.urgente ? 'checked' : ''}>
        <span><b>Arte urgente</b><br><span class="small muted">Vai para o topo da fila do designer.</span></span></label>
    </form>`, rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async () => {
    const f = $('#f-arte-ed', m.el);
    try {
      await api('salvar_arte', { id, tipo: f.elements.tipo.value, instrucoes: f.elements.instrucoes.value.trim(), urgente: f.elements.urgente.checked });
      m.fechar(); toast('Arte salva.'); recarregar();
    } catch (e) { toast(e.message, true); }
  };
}
async function modalConversaArte(id) {
  let r; try { r = await api('obter_arte', { id }); } catch (e) { return toast(e.message, true); }
  const msgs = r.mensagens || [];
  const linha = x => `<div style="padding:8px 10px;border-radius:8px;margin-bottom:6px;background:${x.canal === 'cliente' ? 'var(--ambar-bg)' : 'var(--linha-2)'}">
      <div class="small muted">${x.canal === 'cliente' ? 'Pedido do cliente' : esc(x.autor_nome || '')} · ${dataHora(x.created_at)}</div>
      <div>${esc(x.texto)}</div></div>`;
  const m = abrirModal({
    titulo: `Conversa · ${r.arte.item_descricao}`, corpo: `
    <div style="max-height:46vh;overflow:auto;margin-bottom:12px">${msgs.length ? msgs.map(linha).join('') : '<p class="small muted">Nenhuma mensagem ainda.</p>'}</div>
    <label class="campo">Nova mensagem<textarea id="msg-arte" rows="3" placeholder="Para o vendedor ou para o designer"></textarea></label>`,
    rodape: `<button class="btn" data-v>Fechar</button><button class="btn prim" data-s>Enviar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async () => {
    const t = $('#msg-arte', m.el).value.trim(); if (!t) return;
    try { await api('arte_mensagem', { id, canal: 'equipe', texto: t }); m.fechar(); toast('Mensagem enviada.'); recarregar(); }
    catch (e) { toast(e.message, true); }
  };
}

// O designer envia o arquivo direto do card: material do cliente, prova ou arte final.
function modalEnviarArteDesigner(arteId) {
  const a = (S.vistaAtual?.artes || []).find(x => x.id === arteId); if (!a) return;
  const m = abrirModal({ titulo: `Enviar arquivo · ${a.item_descricao}`, corpo: `
    <form id="f-env-arte" class="grade">
      <label class="campo">O que é este arquivo
        <select name="tipo">
          <option value="producao">Arte final (vai para a produção)</option>
          <option value="prova">Prova (o que foi mostrado ao cliente)</option>
          <option value="arte">Material que o cliente mandou</option>
        </select></label>
      <label class="campo">Arquivo<input type="file" id="env-arq" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.ai,.eps,.psd,.cdr,.svg,.zip"></label>
      <label class="campo">Identificação <span class="muted">(opcional — ex.: Frente, Verso, Faca)</span>
        <input type="text" id="env-rot" maxlength="40"></label>
      <div class="small muted">O arquivo vai para a pasta deste pedido no Drive.</div>
      <div id="env-status" class="small"></div>
    </form>`, rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Enviar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async (ev) => {
    const arqs = [...$('#env-arq', m.el).files];
    if (!arqs.length) return toast('Escolha o arquivo.', true);
    const btn = ev.currentTarget; btn.disabled = true;
    const st = $('#env-status', m.el);
    const tipo = $('#f-env-arte', m.el).elements.tipo.value, rot = $('#env-rot', m.el).value.trim();
    let falhou = 0;
    for (const arq of arqs) {
      st.textContent = `Enviando ${arq.name}…`;
      try { await enviarArquivoDrive(a.pedido_id, arq, tipo, a.item_id, rot, f => { st.textContent = `Enviando ${arq.name}… ${Math.round(f * 100)}%`; }); }
      catch (e) { falhou++; toast(`${arq.name}: ${e.message}`, true); }
    }
    btn.disabled = false;
    if (falhou < arqs.length) { m.fechar(); toast('Arquivo enviado.'); recarregar(); }
    else st.textContent = '';
  };
}

/* ---------- painel do designer ---------- */
rota('minhas-artes', async (_p, el) => {
  S.cache.voltarArte = 'minhas-artes';
  definirTopoEm(el, 'Minhas artes', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  const f = S.cache.filtroMinhasArtes || (S.cache.filtroMinhasArtes = 'todos');
  const b = S.cache.buscaMinhasArtes || '';
  const vd = S.cache.vendMinhasArtes || '';
  const r = await api('listar_artes', { situacao: 'em_andamento', busca: b || null, vendedor_id: vd || null, limite: 100 });
  vistaDoEl(el).artes = r.artes;
  await carregarGabaritos().catch(() => {});
  const lista = r.artes.filter(filtroArteFn(f));
  el.innerHTML = `${barraFiltroArte({ artes: r.artes, filtro: f, busca: b, aoFiltrar: 'filtrarMinhasArtes', idBusca: 'b-minhas',
      vendedores: S.base?.vendedores || [], vendSel: vd, idVend: 'f-vend-minhas' })}
    ${r.total > r.artes.length ? `<p class="small muted">Mostrando ${r.artes.length} de ${r.total}.</p>` : ''}
    ${listaArtesResumo(lista, 'designer')}`;
  ligarBuscaArte(el, '#b-minhas', 'buscaMinhasArtes');
  ligarFiltroArte(el, '#f-vend-minhas', 'vendMinhasArtes');
  preencherArquivosArte(el);
});
// Tela "Artes do pedido": tudo do pedido aberto (itens, gabarito, artes, provas, arquivos e ações)
rota('arte-pedido', async (id, el) => {
  const voltar = S.cache.voltarArte || (soPainelArte() ? 'minhas-artes' : 'arte');
  const r = await api('listar_artes', { situacao: 'todas', pedido_id: id, limite: 200 });
  const artes = (r.artes || []).filter(a => a.situacao !== 'cancelada');
  vistaDoEl(el).artes = artes;
  await carregarGabaritos().catch(() => {});
  const p = artes[0];
  definirTopoEm(el, p ? `Artes · Pedido ${p.pedido_numero}` : 'Artes do pedido', `<a class="btn" href="#/${voltar}">Voltar</a>
    ${p && !soPainelArte() ? `<a class="btn" href="#/pedido/${id}">Abrir pedido</a>` : ''}
    ${p && p.prova_chave ? `<button class="btn" onclick="copiarLinkProva('${p.prova_chave}')">Copiar link de aprovação</button>` : ''}
    <button class="btn" onclick="recarregar()">Atualizar</button>`);
  const prontos = soPainelArte() || !podeStatus('pre_impressao') ? [] : [...new Set(artes.filter(a => a.item_status === 'arte_aprovada').map(a => a.item_id))];
  el.innerHTML = (prontos.length ? `<div class="alerta" style="background:var(--verde-bg);color:var(--grafite);margin-bottom:12px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <span><b>Arquivo pronto para impressão</b> em ${prontos.length} ${prontos.length === 1 ? 'item' : 'itens'}.</span>
      <button class="btn prim peq" onclick="enviarPreImpressao('${prontos.join(',')}')">Enviar para pré-impressão</button></div>` : '')
    + (artes.length ? detalheArtesPedido(artes, soPainelArte() ? 'designer' : 'interno')
    : '<div class="painel"><div class="vazio">Nenhuma arte deste pedido para você.</div></div>');
  preencherArquivosArte(el);
});
function filtrarMinhasArtes(k) { S.cache.filtroMinhasArtes = k; recarregar(); }
// Busca das telas de arte: procura ao sair do campo ou com Enter, como na tela de Pedidos.
function ligarBuscaArte(el, sel, chave) {
  const i = el.querySelector(sel); if (!i) return;
  const buscar = () => { const v = i.value.trim(); if (v === (S.cache[chave] || '')) return; S.cache[chave] = v; recarregar(); };
  i.onchange = buscar;
  i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } };
}
rota('artes-feitas', async (_p, el) => {
  S.cache.voltarArte = 'artes-feitas';
  definirTopoEm(el, 'Artes concluídas', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  const busca = S.cache.buscaArtesFeitas || '';
  const f = S.cache.filtroArtesFeitas || (S.cache.filtroArtesFeitas = 'todos');
  const vdf = S.cache.vendArtesFeitas || '';
  const r = await api('listar_artes', { situacao: 'concluidas', busca: busca || null, vendedor_id: vdf || null, limite: 50 });
  vistaDoEl(el).artes = r.artes;
  await carregarGabaritos().catch(() => {});
  el.innerHTML = `${barraFiltroArte({ artes: r.artes, filtro: f, busca, aoFiltrar: 'filtrarArtesFeitas', idBusca: 'b-artes',
      vendedores: S.base?.vendedores || [], vendSel: vdf, idVend: 'f-vend-feitas' })}
    <p class="small muted">${r.total} arte(s) concluída(s).</p>
    ${listaArtesResumo(r.artes.filter(filtroArteFn(f)), 'designer')}`;
  ligarBuscaArte(el, '#b-artes', 'buscaArtesFeitas');
  ligarFiltroArte(el, '#f-vend-feitas', 'vendArtesFeitas');
  preencherArquivosArte(el);
});
function filtrarArtesFeitas(k) { S.cache.filtroArtesFeitas = k; recarregar(); }
rota('meus-pagamentos', async (_p, el) => {
  definirTopoEm(el, soPainelArte() ? 'Meus pagamentos' : 'Pagamentos das artes', `<button class="btn" onclick="recarregar()">Atualizar</button>`);
  const r = await api('artes_pagamentos', {});
  const sem = (r.semanas || []);
  el.innerHTML = `
    <div class="grade g2">
      <div class="cartao-num"><span class="n num">${brl(r.total)}</span><span class="muted small">Total no período</span></div>
      <div class="cartao-num"><span class="n num">${r.quantidade}</span><span class="muted small">Artes aprovadas</span></div>
    </div>
    <p class="small muted">Período de ${data(r.de)} a ${data(r.ate)}. Conta a arte feita pelo designer quando ele entrega o arquivo pronto para impressão.</p>
    ${htmlSemanasPag(r, !soPainelArte()) || '<div class="vazio">Nenhuma arte aprovada no período.</div>'}`;
  ligarPagArte(el, sem);
});
// semanas de pagamento (uma caixa por semana e designer), usadas no "Meus pagamentos" e no detalhe da aba do Diretor
function htmlSemanasPag(r, comNome) {
  return (r.semanas || []).map(s => `
      <div class="painel">
        <div class="painel-cab"><h2 style="margin:0">Semana de ${data(s.semana)} ${comNome ? tagPessoa(s.designer_nome, (S.base?.designers || []).find(d => d.id === s.designer_id)?.cor) : ''}</h2>
          <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${situacaoPagArte(s)}<b class="num">${brl(s.total)}</b></span></div>
        ${s.conta && Number(s.conta.auto_ajuste) ? `<p class="small muted" style="margin:0 0 8px">A pagar nesta semana: <b class="num">${brl(s.conta.valor)}</b> (${Number(s.conta.auto_ajuste) < 0 ? 'desconto' : 'acréscimo'} de ${brl(Math.abs(s.conta.auto_ajuste))} de uma semana já paga).</p>` : ''}
        <div class="tabela-wrap"><table><thead><tr><th>Pedido</th><th>Item</th><th>Tipo</th><th class="dir">Valor</th><th>Arquivo pronto em</th></tr></thead>
          <tbody>${(r.artes || []).filter(a => (!s.designer_id || a.designer_id === s.designer_id) && String(a.aprovada_em).slice(0, 10) >= String(s.semana) && String(a.aprovada_em).slice(0, 10) <= addDiasISO(s.semana, 6))
            .map(a => `<tr><td><b>${esc(a.pedido_numero)}</b></td><td>${esc(a.item_descricao)}${a.modelos_total > 1 ? `<div class="small muted">Modelo ${esc(a.modelo_num)} de ${esc(a.modelos_total)}${a.modelo_nome ? ' · ' + esc(a.modelo_nome) : ''}</div>` : ''}</td><td>${esc(a.tipo_nome)}</td>
              <td class="dir num">${brl(a.valor)}</td><td class="small">${dataHora(a.aprovada_em)}</td></tr>`).join('')}</tbody></table></div>
      </div>`).join('');
}
function ligarPagArte(box, sem) {
  S.pagArte = Object.assign(S.pagArte || {}, Object.fromEntries((sem || []).filter(s => s.conta).map(s => [s.conta.id, s])));
  box.querySelectorAll('[data-pag-arte]').forEach(b => b.onclick = () => marcarPagArte(S.pagArte[b.dataset.pagArte], false));
  box.querySelectorAll('[data-desf-arte]').forEach(b => b.onclick = () => marcarPagArte(S.pagArte[b.dataset.desfArte], true));
}

/* ---------- Pagamento dos designers: visão do Diretor por designer (Ajustes das telas Parte 4, D239, D240) ---------- */
const nomeMesArte = iso => { const [a, m] = String(iso).slice(0, 7).split('-').map(Number); return ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][m - 1] + ' de ' + a; };
// comparação com o mês passado inteiro (D236): "+3" / "−R$ 12,00", ou nada quando igual
function difMesArte(atual, ant, dinheiro) {
  const d = Number(atual || 0) - Number(ant || 0);
  if (!d) return '<span class="small muted">igual ao mês passado</span>';
  const t = (d > 0 ? '+' : '−') + (dinheiro ? brl(Math.abs(d)) : Math.abs(d));
  return `<span class="small muted">${esc(t)} vs. mês passado</span>`;
}
async function abaDesignersArte(el, chips) {
  const mes = S.cache.mesDesigners || (S.cache.mesDesigners = hoje().slice(0, 7));
  const r = await api('artes_designers', { mes: mes + '-01' });
  const abertos = S.cache.desAberto || (S.cache.desAberto = {});
  const linha = (x) => {
    const ab = !!abertos[x.id], atr = Number(x.atrasadas) > 0;
    return `<tbody class="pre-grupo">
      <tr class="pre-linha ${ab ? 'aberta' : ''}" data-abrir="${esc(x.id)}" style="--prio:${atr ? 'var(--vermelho)' : 'var(--linha)'}" title="Clique para ver os detalhes">
        <td>${tagPessoa(x.nome, x.cor)}</td>
        <td class="dir"><b class="num">${esc(x.prontas)}</b><div>${difMesArte(x.prontas, x.prontas_ant)}</div></td>
        <td class="dir"><b class="num">${brl(x.valor)}</b><div>${difMesArte(x.valor, x.valor_ant, true)}</div></td>
        <td class="dir num">${esc(x.em_andamento)}</td>
        <td class="dir num" style="${atr ? 'color:var(--vermelho);font-weight:600' : ''}">${esc(x.atrasadas)}</td>
        <td class="dir"><span class="seta">›</span></td>
      </tr>
      <tr class="pre-det" ${ab ? '' : 'hidden'}><td colspan="6"><div data-det-des="${esc(x.id)}"><div class="small muted">Carregando…</div></div></td></tr>
    </tbody>`;
  };
  const sd = r.sem_designer || {}, abSd = !!abertos.sem;
  const linhaSem = Number(sd.em_andamento) ? `<tbody class="pre-grupo">
      <tr class="pre-linha ${abSd ? 'aberta' : ''}" data-abrir="sem" style="--prio:${Number(sd.atrasadas) ? 'var(--vermelho)' : 'var(--linha)'}" title="Clique para ver as artes">
        <td><b>Sem designer</b><div class="small muted">esperando a escolha do designer</div></td>
        <td class="dir muted">—</td><td class="dir muted">—</td>
        <td class="dir num">${esc(sd.em_andamento)}</td>
        <td class="dir num" style="${Number(sd.atrasadas) ? 'color:var(--vermelho);font-weight:600' : ''}">${esc(sd.atrasadas)}</td>
        <td class="dir"><span class="seta">›</span></td>
      </tr>
      <tr class="pre-det" ${abSd ? '' : 'hidden'}><td colspan="6"><div data-det-des="sem"><div class="small muted">Carregando…</div></div></td></tr>
    </tbody>` : '';
  const ds = r.designers || [];
  el.innerHTML = `${chips}
    <div class="painel">
      <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin-bottom:10px">
        <label class="campo" style="max-width:200px;margin:0">Mês<input type="month" id="des-mes" value="${esc(mes)}" max="${esc(hoje().slice(0, 7))}"></label>
        <p class="small muted" style="margin:0 0 6px">Artes com o arquivo pronto em ${esc(nomeMesArte(r.mes))}, comparadas com o mês passado inteiro. "Em andamento" e "Atrasadas" são de agora.</p>
      </div>
      ${ds.length || linhaSem ? `<div class="tabela-wrap"><table class="tab-pre tab-abre" data-abre="desAberto"><thead><tr><th>Designer</th><th class="dir">Artes prontas</th><th class="dir">Valor ganho</th><th class="dir">Em andamento</th><th class="dir">Atrasadas</th><th></th></tr></thead>
        ${ds.map(linha).join('')}${linhaSem}</table></div>` : '<div class="vazio">Nenhum designer cadastrado.</div>'}
    </div>`;
  $('#des-mes').onchange = e => { if (e.target.value) { S.cache.mesDesigners = e.target.value; recarregar(); } };
  ligarLinhasQueAbrem(el);
  // o detalhe só é buscado quando a linha abre (e de novo para as que já estavam abertas)
  const carregar = id => id === 'sem' ? detalheSemDesigner(el) : detalheDesigner(el, ds.find(d => d.id === id), r);
  el.querySelectorAll('tr.pre-linha[data-abrir]').forEach(tr => {
    if (abertos[tr.dataset.abrir]) carregar(tr.dataset.abrir);
    // este clique chega antes do da tabela (que abre e fecha): sem "aberta" ainda = vai abrir
    tr.addEventListener('click', e => { if (e.target.closest('a,button,input,select,label')) return; if (!tr.classList.contains('aberta')) carregar(tr.dataset.abrir); });
  });
}
async function detalheDesigner(el, x, r) {
  const box = el.querySelector(`[data-det-des="${CSS.escape(x.id)}"]`); if (!box) return;
  // semanas completas: da segunda-feira da semana do dia 1 até o fim do mês
  const ini = new Date(r.mes + 'T12:00:00'), seg = addDiasISO(r.mes, -((ini.getDay() + 6) % 7));
  let p; try { p = await api('artes_pagamentos', { designer_id: x.id, de: seg, ate: r.ate }, true); } catch (e) { box.innerHTML = `<div class="small" style="color:var(--vermelho)">${esc(e.message)}</div>`; return; }
  const tipos = x.por_tipo || [];
  box.innerHTML = `<div class="pre-caixa" style="grid-template-columns:1fr">
    <div class="small">
      <b>Tempo médio do designer:</b> ${x.seg_designer_medio != null ? esc(tempoCurto(x.seg_designer_medio)) : '—'}
      · <b>Espera média do cliente:</b> ${x.seg_cliente_medio != null ? esc(tempoCurto(x.seg_cliente_medio)) : '—'}
      <span class="muted">(artes prontas em ${esc(nomeMesArte(r.mes))})</span>
    </div>
    ${tipos.length ? `<div class="tabela-wrap"><table><thead><tr><th>Tipo de arte</th><th class="dir">Artes</th><th class="dir">Valor</th></tr></thead>
      <tbody>${tipos.map(t => `<tr><td>${esc(t.nome)}</td><td class="dir num">${esc(t.qtd)}</td><td class="dir num">${brl(t.valor)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="small muted">Nenhuma arte pronta neste mês.</div>'}
    <div><div class="small muted" style="margin-bottom:6px">Semanas de pagamento que tocam ${esc(nomeMesArte(r.mes))} (a semana inteira, de segunda a domingo):</div>
      ${htmlSemanasPag(p, false) || '<div class="small muted">Nenhuma semana com pagamento neste mês.</div>'}</div>
    <div class="small"><a href="#/arte" onclick="S.cache.abaArte='em_andamento';S.cache.desArte='${esc(x.id)}'">Ver as artes em andamento de ${esc(x.nome)}</a></div>
  </div>`;
  ligarPagArte(box, p.semanas);
}
async function detalheSemDesigner(el) {
  const box = el.querySelector('[data-det-des="sem"]'); if (!box) return;
  let r; try { r = await api('listar_artes', { situacao: 'em_andamento', sem_designer: true, limite: 100 }, true); } catch (e) { box.innerHTML = `<div class="small" style="color:var(--vermelho)">${esc(e.message)}</div>`; return; }
  const a = r.artes || [];
  box.innerHTML = a.length ? `<div class="pre-caixa" style="grid-template-columns:1fr"><div class="tabela-wrap"><table><thead><tr><th>Pedido</th><th>Item</th><th>Vendedor</th><th>Entrega</th></tr></thead>
    <tbody>${a.map(x => `<tr><td><a href="#/arte-pedido/${esc(x.pedido_id)}"><b>${esc(x.pedido_numero)}</b></a><div class="small muted">${esc(x.cliente_nome || '')}</div></td>
      <td>${esc(x.item_descricao)}</td><td class="small">${esc(x.vendedor_nome || '')}</td>
      <td class="num small" style="${x.entrega_atrasada ? 'color:var(--vermelho);font-weight:600' : ''}">${data(x.data_prevista_entrega)}</td></tr>`).join('')}</tbody></table></div>
    <div class="small muted">Abra o pedido e escolha o designer no bloco Artes.</div></div>`
    : '<div class="small muted">Nenhuma arte sem designer.</div>';
}
// situação do pagamento da semana (conta a pagar automática, Parte 1D): o financeiro marca aqui ou em Contas a pagar
function situacaoPagArte(s) {
  const c = s.conta; if (!c) return '';
  const fin = pode('edita_financeiro');
  if (c.situacao === 'paga') return `${badge('Pago em ' + data(c.pago_em), 'b-verde')}${fin ? ` <button class="btn link peq" data-desf-arte="${esc(c.id)}">Desfazer</button>` : ''}`;
  if (c.situacao === 'prevista') return badge('Semana em andamento · paga em ' + data(c.vencimento), 'b-cinza');
  if (c.situacao === 'cancelada') return '';
  return `${badge('A pagar em ' + data(c.vencimento), 'b-ambar')}${Number(c.pago_total) ? ` <span class="small muted">pago ${brl(c.pago_total)} de ${brl(c.valor)}</span>` : ''}${fin ? ` <button class="btn prim peq" data-pag-arte="${esc(c.id)}">Marcar como pago</button>` : ''}`;
}
async function marcarPagArte(s, desfazer) {
  if (!s || !s.conta) return;
  const c = s.conta;
  if (desfazer) {
    if (!await confirmar(`Desfazer o pagamento de ${s.designer_nome} da semana de ${data(s.semana)}? Em Contas a pagar a conta volta para "a pagar".`, 'Desfazer')) return;
    try { await api('conta_pagar_baixar', { id: c.id, desfazer: true }); } catch { return; }
    toast('Pagamento desfeito.'); return recarregar();
  }
  const m = abrirModal({ titulo: 'Marcar como pago · ' + s.designer_nome, corpo: `
    <p class="small" style="margin:0 0 10px">Semana de ${esc(data(s.semana))} · <b class="num">${brl(Number(c.valor) - Number(c.pago_total || 0))}</b>${Number(c.pago_total) ? ' (o que falta)' : ''}. Fica paga também em Contas a pagar.
      Se o pagamento foi por Pix do Inter, ele vira pago sozinho quando aparece no extrato (com o CPF/CNPJ do designer em "Quem recebe").</p>
    <label class="campo" style="max-width:200px">Pago em *<input type="date" id="pga-data" value="${esc(hoje())}" max="${esc(hoje())}"></label>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Confirmar</button>` });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async e => {
    const dt = m.el.querySelector('#pga-data').value;
    if (!dt) return toast('Informe a data do pagamento.', true);
    try { await ocupado(e.currentTarget, () => api('conta_pagar_baixar', { id: c.id, pago_em: dt })); } catch { return; }
    m.fechar(); toast('Pagamento marcado.'); recarregar();
  };
}
const addDiasISO = (iso, d) => { const x = new Date(String(iso).slice(0, 10) + 'T12:00:00'); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

// mostra os arquivos de arte de cada arte (material do cliente, prova, arte final)
async function preencherArquivosArte(el) {
  ligarSelectsGabarito(el);
  el.querySelectorAll('[data-abrir-arte]').forEach(c => c.onclick = e => {
    if (e.target.closest('a,button,select,input,textarea,label')) return;
    location.hash = '#/arte-pedido/' + c.dataset.abrirArte;
  });
  const caixas = [...el.querySelectorAll('[data-arte-item]')].filter(c => c.dataset.arteItem);
  if (!caixas.length) return;
  let r; try { r = await api('listar_arquivos_itens', { item_ids: [...new Set(caixas.map(c => c.dataset.arteItem))] }, true); } catch { return; }
  const porItem = r.itens || {};
  caixas.forEach(c => {
    const arqs = porItem[c.dataset.arteItem] || [];
    c.innerHTML = arqs.length
      ? '<span class="muted">Arte final:</span> ' + arqs.map(a => `<a href="${esc(a.url)}" target="_blank" rel="noopener" title="${esc(a.nome)}">${esc(a.rotulo || a.nome)}</a>`).join(' · ')
      : '<span class="muted">Sem arquivo de arte ainda.</span>';
  });
}

/* ---------- bloco "Artes" na tela do pedido (vendedor / diretor) ---------- */
async function preencherArtesPedido(el, p) {
  const alvo = el.querySelector('[data-artes-pedido]'); if (!alvo) return;
  let r;
  try { r = await api('listar_artes', { situacao: 'todas', limite: 200, pedido_id: p.id }, true); }
  catch (e) { alvo.innerHTML = `<div class="painel-cab"><h2>Artes</h2></div><p class="small" style="color:var(--vermelho);margin:0">Não foi possível carregar as artes: ${esc(e.message)}</p>`; return; }
  const artes = r.artes || [];
  vistaDoEl(el).artes = artes;
  await carregarGabaritos().catch(() => {});
  const designers = S.base?.designers || [];
  const desPedido = artes.find(a => a.designer_id)?.designer_id || '';
  const podeMexer = pode('cria_pedidos') || gerenciaArtes();
  const itens = p.itens.filter(i => i.status !== 'cancelado');

  // (09/12) bloco enxuto: designer no topo, um bloco menor por material; os arquivos do pedido ficam no fim do mesmo painel
  const nomeDes = (designers.find(d => d.id === desPedido) || {}).nome || artes.find(a => a.designer_nome)?.designer_nome || '';
  alvo.innerHTML = `
    <div class="painel-cab"><h2>Artes</h2>
      <div class="cab-artes">
        ${p.prova_chave ? `<button class="btn link peq" onclick="copiarLinkProva('${p.prova_chave}')" title="Link de aprovação das provas deste pedido (sempre o mesmo)">Copiar link de aprovação</button>` : ''}
        ${podeMexer && designers.length && p.status !== 'cancelado' ? `<label class="small muted cab-des">Designer
          <select id="des-pedido" aria-label="Designer do pedido">
            <option value="">Sem designer</option>
            ${designers.map(d => `<option value="${d.id}" ${desPedido === d.id ? 'selected' : ''}>${esc(d.nome)}</option>`).join('')}
          </select></label>` : `<span class="small muted">Designer: <b>${esc(nomeDes || 'sem designer')}</b></span>`}
      </div>
    </div>
    ${itens.length ? itens.map(i => {
      const as = artes.filter(a => a.item_id === i.id && a.situacao !== 'cancelada');
      const naArte = ITEM_NA_ARTE.includes(i.status);
      if (i.sem_arte || !as.length) return `
        <div class="material-arte compacto" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center">
          <span><b>${esc(i.descricao)}</b> <span class="small muted">${num(i.quantidade)} un ·</span> ${i.sem_arte ? '<span class="small muted">não precisa de arte</span>' : '<span class="small muted">sem arte</span>'}</span>
          <span style="display:flex;gap:6px;flex-wrap:wrap">
            ${podeMexer && naArte && i.sem_arte ? `<button class="btn peq" onclick="alternarSemArte('${i.id}',false)">Precisa de arte</button>` : ''}
            ${podeMexer && naArte && !i.sem_arte && p.status !== 'cancelado' ? `<button class="btn prim peq" onclick="criarArteItem('${i.id}')" title="O item está na etapa de arte sem nenhuma arte (ex.: voltou da pré-impressão)">Criar arte</button>` : ''}
            ${naArte ? `<button class="btn peq" onclick="testarArquivo('${i.id}')">Testar arquivo do cliente</button>` : ''}</span></div>`;
      const extra = podeMexer && naArte && p.status !== 'cancelado' ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">
          <label class="small muted" title="Quantos modelos (artes diferentes) o item tem; cada um tem prova e aprovação próprias">Modelos <input type="number" min="1" max="20" value="${as.length}" style="width:64px" data-qtd-artes="${i.id}"></label>
          <button class="btn peq" onclick="alternarSemArte('${i.id}',true)">Não precisa de arte</button></div>` : '';
      return blocoMaterialArte(as, 'interno', { podeMexer: podeMexer && p.status !== 'cancelado', extraItem: extra, compacto: true });
    }).join('') : '<p class="small muted" style="margin:0">Nenhum item ativo.</p>'}`;

  const sel = alvo.querySelector('#des-pedido');
  if (sel) sel.onchange = async () => {
    try { await api('pedido_designer', { pedido_id: p.id, designer_id: sel.value || null }); toast('Designer do pedido atualizado.'); recarregar(); }
    catch (e) { toast(e.message, true); sel.value = desPedido; }
  };
  ligarSelectsGabarito(alvo);
  // quantidade e nome dos modelos: ouvinte único (ver podeNomearModelo)
  filaArteCliente(p);
}
// Itens criados com "Arte do cliente (testar agora)" (23/11): abre o teste do arquivo do cliente logo depois de criar.
// Um item: abre o teste direto. Vários: uma lista com "Testar arquivo"; a cada arquivo usado a tela recarrega e a lista volta sem ele.
function filaArteCliente(p) {
  const f = S.cache.testarArte; if (!f || f.pedido_id !== p.id) return;
  if (f.modal && !f.modal.el.isConnected) { S.cache.testarArte = null; return; }   // a pessoa fechou a lista: para de oferecer
  if (!f.itens) f.itens = (f.ordens || []).map(k => (p.itens[k] || {}).id).filter(Boolean);
  const pend = p.itens.filter(i => f.itens.includes(i.id) && ITEM_NA_ARTE.includes(i.status) && i.status !== 'arte_aprovada');
  const chave = pend.map(i => i.id).join();
  if (f.modal && f.chave === chave) return;   // nada mudou: não reabre (o teste pode estar aberto por cima)
  f.chave = chave;
  if (f.modal) f.modal.fechar();
  if (!pend.length) { S.cache.testarArte = null; return; }
  if (pend.length === 1 && !f.modal) { S.cache.testarArte = null; testarArquivo(pend[0].id); return; }
  f.modal = abrirModal({ titulo: 'Testar a arte do cliente', corpo: `
    <p class="small muted" style="margin:0 0 10px">Teste o arquivo de cada item contra o gabarito. Ao usar o arquivo, o item segue para a pré-impressão (se o pedido tiver pagamento ou autorização).</p>
    <div class="lista-exp">${pend.map(i => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0">
      <span><b>${esc(i.descricao)}</b> <span class="small muted">${num(i.quantidade)} un</span></span>
      <button class="btn peq prim" data-tac="${i.id}">Testar arquivo</button></div>`).join('')}</div>`,
    rodape: '<button class="btn" data-v>Fechar</button>' });
  f.modal.el.querySelector('[data-v]').onclick = () => { S.cache.testarArte = null; f.modal.fechar(); };
  f.modal.el.querySelectorAll('[data-tac]').forEach(b => b.onclick = () => testarArquivo(b.dataset.tac));
}
// (10/12) item na etapa de arte sem nenhuma arte: cria 1 arte pendente (designer do pedido, se houver)
async function criarArteItem(itemId) {
  try { await api('item_qtd_artes', { item_id: itemId, qtd: 1 }); toast('Arte criada. Escolha o designer ou teste o arquivo do cliente.'); }
  catch (e) { return; }
  recarregar();
}
async function alternarSemArte(itemId, valor) {
  if (valor && !confirm('Marcar que este item não precisa de arte? Ele não aparece para o designer e não gera pagamento.')) return;
  try { await api('item_sem_arte', { item_id: itemId, sem_arte: valor }); toast('Item atualizado.'); recarregar(); }
  catch (e) { toast(e.message, true); }
}
