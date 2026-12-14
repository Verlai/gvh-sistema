/* ---------- ENDEREÇOS E GOOGLE MAPS (Módulo 5, Parte A1, D246) ----------
   Cada cliente tem vários endereços (cobrança, entrega ou os dois). A busca do Google grava o ponto no mapa (lat/lng).
   O banco confere tudo (fn_cliente_enderecos_salvar); aqui só mostra e coleta.
   A chave do Google fica no banco (config_sistema.google_maps_chave, ação pública 'config_publica'), nunca neste repositório.
   Ela é travada no Google Cloud para só funcionar no endereço do sistema.
   Sem chave ou sem Google, a busca some e o resto funciona como antes (CEP pela BrasilAPI). */
let _googleMaps = null;
function googleMaps() {
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps);
  return _googleMaps ||= (async () => {
    const chave = (await api('config_publica', {}, true, true).catch(() => ({})))?.google_maps_chave;
    if (!chave) return null;
    return new Promise(ok => {
      window.__gvhGoogleMaps = () => ok(window.google.maps);
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(chave)}&v=weekly&loading=async&language=pt-BR&region=BR&callback=__gvhGoogleMaps`;
      s.async = true; s.onerror = () => ok(null);
      document.head.appendChild(s);
    });
  })();
}
function enderecoDoGoogle(pl) {
  const comp = t => (pl.addressComponents || []).find(c => (c.types || []).includes(t));
  const L = t => comp(t)?.longText || '', C = t => comp(t)?.shortText || '';
  return { cep: L('postal_code').replace(/\D/g, ''), logradouro: L('route'), numero: L('street_number'),
    bairro: L('sublocality_level_1') || L('sublocality') || L('neighborhood'),
    cidade: L('administrative_area_level_2') || L('locality'), uf: C('administrative_area_level_1'),
    lat: pl.location?.lat(), lng: pl.location?.lng(), place_id: pl.id || null };
}
// monta a busca do Google em `alvo`; devolve false se não houver Google (sem chave ou sem conexão).
// aoErro: o Google recusou a busca (ex.: limite do dia na Places API) → quem chamou mostra os campos à mão
async function montarBuscaGoogle(alvo, aoEscolher, aoErro) {
  const gm = await googleMaps().catch(() => null); if (!gm || !alvo.isConnected) return false;
  try {
    const { PlaceAutocompleteElement } = await gm.importLibrary('places');
    const el = new PlaceAutocompleteElement({ includedRegionCodes: ['br'] });
    el.style.width = '100%'; el.style.colorScheme = 'light';   // sem isso fica preta no Windows em modo escuro
    alvo.replaceChildren(el);
    const escolher = async place => {
      await place.fetchFields({ fields: ['addressComponents', 'location', 'id'] });
      aoEscolher(enderecoDoGoogle(place));
    };
    el.addEventListener('gmp-select', e => e.placePrediction && escolher(e.placePrediction.toPlace()));
    el.addEventListener('gmp-placeselect', e => e.place && escolher(e.place));   // versão antiga do evento
    el.addEventListener('gmp-error', () => { if (aoErro) aoErro(); });
    return true;
  } catch { return false; }
}
// acha o ponto no mapa de um endereço digitado à mão (null se não houver Google ou não achar)
async function geocodificarEndereco(e) {
  const gm = await googleMaps().catch(() => null); if (!gm) return null;
  const txt = [e.logradouro && `${e.logradouro}${e.numero ? ', ' + e.numero : ''}`, e.bairro, e.cidade, e.uf, e.cep, 'Brasil'].filter(Boolean).join(', ');
  try {
    const { Geocoder } = await gm.importLibrary('geocoding');
    const g = (await new Geocoder().geocode({ address: txt, region: 'br' })).results?.[0]; if (!g) return null;
    return { lat: g.geometry.location.lat(), lng: g.geometry.location.lng(), place_id: g.place_id || null };
  } catch { return null; }
}

const CAMPOS_END = ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];
const CAMPOS_PONTO = ['cep', 'logradouro', 'numero', 'cidade'];   // mudar estes tira o ponto do mapa
const endVazio = e => !CAMPOS_END.some(k => String(e[k] || '').trim());
const seloPonto = e => e.lat != null && e.lat !== ''
  ? '<span class="small" title="Ponto no mapa encontrado">📍 no mapa</span>'
  : '<span class="small muted" title="Ao salvar, o sistema tenta achar o ponto no mapa">sem ponto no mapa</span>';
// A3a (D280): o sistema faz uma cotação de teste de moto do balcão até o endereço; fora do alcance ganha o selo
const seloAlcance = e => e && (e.lalamove_alcance === 'fora' || e.fora_alcance === true)
  ? '<span class="mk mk-verm" title="A Lalamove não entrega neste endereço. Combine outra entrega com o cliente.">Fora do alcance da Lalamove</span>' : '';
// confere o alcance dos endereços de entrega do cliente ainda não conferidos (uma vez por cliente enquanto a aba estiver aberta)
async function conferirAlcance(clienteId, ends) {
  if (!clienteId || !(ends || []).some(e => e.entrega && e.lat != null && e.lat !== '' && !e.lalamove_alcance)) return null;
  const feitos = (S.cache.alcance ||= {});
  if (feitos[clienteId] && Date.now() - feitos[clienteId] < 120000) return null;
  feitos[clienteId] = Date.now();
  try { return (await api('lalamove_alcance', { cliente_id: clienteId }, true, true)).enderecos || null; } catch { return null; }
}

/* Lista de endereços do cliente (janela do cliente). Resumo por endereço; um aberto por vez (princípio 11).
   (10/12, pedido do dono) Busca do Google primeiro; depois de escolher, só aparecem os campos que faltam (e o complemento).
   "Corrigir à mão" mostra todos. Sem Google, todos os campos aparecem como antes. */
let googleOk = null;   // null = ainda não sabe; true/false depois da primeira tentativa
// op.unico (A1b): um endereço só, sem cobrança/entrega nem adicionar/remover (fornecedor, balcão, novo endereço pelo pedido).
//   op.nome / op.contato mostram esses campos no modo unico; op.titulo troca o título ('' = sem título).
function editorEnderecos(caixa, inicial, podeEditar, op = {}) {
  const U = !!op.unico, comNome = !U || op.nome, comContato = !U || op.contato;
  const dis = podeEditar ? '' : 'disabled';
  // 'todos' | 'nenhum' (só a busca) | 'faltam' (resumo + campos vazios + complemento)
  const modo = e => !podeEditar || e._manual || googleOk === false ? 'todos'
    : endVazio(e) ? 'nenhum' : (e.lat == null || e.lat === '') ? 'todos' : 'faltam';
  const mostra = (e, f) => { const m = modo(e); return m === 'todos' || (m === 'faltam' && (f === 'complemento' || !String(e[f] || '').trim())); };
  let lista = (inicial || []).map(e => ({ ...e, telefone: e.telefone ? fmtTel(e.telefone) : '' }));
  if (!lista.length) lista.push(U ? { nome: '', cobranca: false, entrega: true } : { nome: 'Principal', cobranca: true, entrega: true });
  let aberto = U || lista.length === 1 ? 0 : -1;
  const linha = (e, k) => `<div class="end-linha clicavel" data-end-abrir="${k}" title="Clique para ver e editar">
      <b>${esc(e.nome || 'Endereço ' + (k + 1))}</b> ${e.cobranca ? badge('Cobrança', 'b-azul') : ''} ${e.entrega ? badge('Entrega', 'b-verde') : ''}
      <span class="small muted cortar">${esc(enderecoCliente(e) || 'sem endereço')}</span> ${endVazio(e) ? '' : seloPonto(e)} ${seloAlcance(e)}<span class="seta">›</span></div>`;
  const inp = (e, f, rot, extra = '', estilo = '') => `<label class="campo" ${estilo} ${CAMPOS_END.includes(f) && !mostra(e, f) ? 'hidden' : ''}>${rot}<input type="text" data-f="${f}" value="${esc(e[f] ?? '')}" ${extra} ${dis}></label>`;
  const cartao = (e, k) => `<div class="end-card" data-k="${k}">
      <div class="grade g3">
        ${comNome ? inp(e, 'nome', 'Nome do endereço', 'placeholder="Ex.: Matriz, Filial Centro" maxlength="80"', U ? 'style="grid-column:1/-1"' : '') : ''}
        ${U ? '' : `<label class="check" style="align-self:end;padding-bottom:9px"><input type="checkbox" data-f="cobranca" ${e.cobranca ? 'checked' : ''} ${dis}> Cobrança</label>
        <label class="check" style="align-self:end;padding-bottom:9px"><input type="checkbox" data-f="entrega" ${e.entrega ? 'checked' : ''} ${dis}> Entrega</label>`}
        <div class="campo" style="grid-column:1/-1" data-gbusca-l ${googleOk && podeEditar ? '' : 'hidden'}>Buscar o endereço no mapa<div data-gbusca></div>
          <span class="small muted">Digite e escolha na lista: o endereço e o ponto no mapa se preenchem sozinhos.</span></div>
        ${modo(e) === 'faltam' ? `<div class="small" style="grid-column:1/-1">📍 ${esc(enderecoCliente(e))} · <button type="button" class="btn link peq" data-end-manual>Corrigir à mão</button>${CAMPOS_END.some(f => f !== 'complemento' && mostra(e, f)) ? '<div class="muted">Preencha o que falta abaixo.</div>' : ''}</div>` : ''}
        ${modo(e) === 'nenhum' && podeEditar ? `<div class="small" style="grid-column:1/-1"><button type="button" class="btn link peq" data-end-manual>Não achou? Preencher à mão</button></div>` : ''}
        ${inp(e, 'cep', 'CEP', 'maxlength="9" inputmode="numeric"')}${inp(e, 'logradouro', 'Rua / avenida', '', 'style="grid-column:span 2"')}
        ${inp(e, 'numero', 'Número')}${inp(e, 'complemento', 'Complemento')}${inp(e, 'bairro', 'Bairro')}
        ${inp(e, 'cidade', 'Cidade')}${inp(e, 'uf', 'UF', 'maxlength="2" style="text-transform:uppercase"')}
        ${comContato ? inp(e, 'contato', 'Quem recebe', 'placeholder="Nome de quem recebe a entrega"') + inp(e, 'telefone', 'Telefone de quem recebe', 'placeholder="(11) 99999-9999"') : ''}
        <div style="grid-column:1/-1;display:flex;gap:12px;align-items:center;justify-content:space-between">
          <span data-pto>${seloPonto(e)}</span>
          <span>${!U && lista.length > 1 ? '<button type="button" class="btn link peq" data-end-fechar>Recolher</button>' : ''}${podeEditar && !U ? '<button type="button" class="btn link peq" data-end-rm>Remover endereço</button>' : ''}</span></div>
      </div></div>`;
  const desenhar = () => {
    const tit = op.titulo ?? (U ? 'Endereço' : 'Endereços');
    caixa.innerHTML = `${tit || (!U && podeEditar) ? `<div class="painel-cab" style="margin-bottom:6px"><h3>${esc(tit)}</h3>${podeEditar && !U ? '<button type="button" class="btn peq" data-end-add>Adicionar endereço</button>' : ''}</div>` : ''}
      ${lista.map((e, k) => k === aberto ? cartao(e, k) : linha(e, k)).join('')}`;
    caixa.querySelectorAll('[data-end-abrir]').forEach(b => b.onclick = () => { aberto = +b.dataset.endAbrir; desenhar(); });
    const add = caixa.querySelector('[data-end-add]');
    if (add) add.onclick = () => { lista.push({ nome: '', cobranca: !lista.some(x => x.cobranca), entrega: true }); aberto = lista.length - 1; desenhar(); };
    const card = caixa.querySelector('.end-card'); if (!card) return;
    const e = lista[aberto];
    const pto = () => { card.querySelector('[data-pto]').innerHTML = seloPonto(e); };
    card.querySelectorAll('input[data-f]').forEach(i => {
      const f = i.dataset.f;
      if (i.type === 'checkbox') i.onchange = () => {
        e[f] = i.checked;
        if (f === 'cobranca' && i.checked) lista.forEach(x => { if (x !== e) x.cobranca = false; });   // só um de cobrança
      };
      else i.oninput = () => {
        e[f] = i.value;
        if (CAMPOS_PONTO.includes(f) && e.lat != null) { e.lat = e.lng = e.place_id = null; pto(); }
      };
    });
    const cep = card.querySelector('[data-f="cep"]');
    if (cep) cep.onblur = async () => {
      const d = cep.value.replace(/\D/g, ''); if (d.length !== 8) return;
      cep.value = e.cep = d.replace(/^(\d{5})(\d{3})$/, '$1-$2');
      try { const r = await fetch(`https://brasilapi.com.br/api/cep/v2/${d}`); if (!r.ok) return; const j = await r.json();
        [['logradouro', j.street], ['bairro', j.neighborhood], ['cidade', j.city], ['uf', j.state]].forEach(([k, v]) => {
          const el = card.querySelector(`[data-f="${k}"]`); if (v && el && !el.value.trim()) { el.value = v; e[k] = v; } });
      } catch {}
    };
    const manual = card.querySelector('[data-end-manual]'); if (manual) manual.onclick = () => { e._manual = true; desenhar(); };
    const fechar = card.querySelector('[data-end-fechar]'); if (fechar) fechar.onclick = () => { aberto = -1; desenhar(); };
    const rm = card.querySelector('[data-end-rm]');
    if (rm) rm.onclick = () => {
      const eraCob = e.cobranca; lista.splice(aberto, 1);
      if (!lista.length) lista.push({ nome: 'Principal', cobranca: true, entrega: true });
      if (eraCob && !lista.some(x => x.cobranca)) lista[0].cobranca = true;
      aberto = lista.length === 1 ? 0 : -1; desenhar();
    };
    if (podeEditar) montarBuscaGoogle(card.querySelector('[data-gbusca]'), g => {
      // o endereço escolhido substitui o anterior inteiro (menos o complemento); sem número, o cursor vai para o Número
      Object.assign(e, { cep: g.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2'), logradouro: g.logradouro, numero: g.numero, bairro: g.bairro,
        cidade: g.cidade, uf: g.uf, lat: g.lat, lng: g.lng, place_id: g.place_id });
      e._manual = false; desenhar();
      const n = caixa.querySelector('[data-f="numero"]'); if (n && !n.value) n.focus();
    }, () => { googleOk = false; desenhar(); toast('A busca do Google não respondeu. Preencha o endereço à mão.', true); }).then(ok => {
      if (googleOk === false) return;   // já deu erro nesta aba: fica no preenchimento à mão
      const antes = googleOk; googleOk = ok;
      if (antes !== ok) desenhar();   // primeira resposta do Google: mostra a busca (ou, sem Google, todos os campos)
    });
  };
  desenhar();
  return {
    // dados da Receita (CNPJ) entram no primeiro endereço, se ele estiver vazio
    preencherPrimeiro(dados) {
      const e = lista[0]; if (!e || !endVazio(e)) return;
      CAMPOS_END.forEach(k => { if (dados[k]) e[k] = dados[k]; }); desenhar();
    },
    // lista para o banco; acha o ponto no mapa dos que não têm (se houver Google)
    async coletar() {
      const l = lista.filter(e => !endVazio(e));
      if (!U && l.length && !l.some(e => e.cobranca)) l[0].cobranca = true;
      for (const e of l) if (e.lat == null || e.lat === '') { const g = await geocodificarEndereco(e); if (g) Object.assign(e, g); }
      return l.map(e => ({ id: e.id || null, nome: e.nome, cobranca: !!e.cobranca, entrega: !!e.entrega,
        ...Object.fromEntries(CAMPOS_END.map(k => [k, e[k] || ''])), lat: e.lat ?? null, lng: e.lng ?? null,
        place_id: e.place_id || null, contato: e.contato || '', telefone: e.telefone || '' }));
    }
  };
}

/* ---------- A1b: novo endereço pelo pedido, balcão (D246) ---------- */
// cadastra um endereço de entrega no cliente sem abrir o cadastro inteiro; devolve o endereço salvo
function modalNovoEndereco(cli, aoSalvar) {
  const m = abrirModal({ titulo: `Novo endereço de entrega · ${cli.nome_fantasia || cli.nome}`, largo: true,
    corpo: `<div data-ne></div><p class="small muted" style="margin:8px 0 0">O endereço vai para o cadastro do cliente.</p>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar endereço</button>` });
  const ed = editorEnderecos(m.el.querySelector('[data-ne]'), [], true, { unico: true, nome: true, contato: true, titulo: '' });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async ev => {
    const bt = ev.currentTarget;
    const [e] = await ed.coletar(); if (!e) return toast('Informe o endereço.', true);
    const r = await ocupado(bt, () => api('cliente_endereco_novo', { cliente_id: cli.id, endereco: e }));
    m.fechar(); toast('Endereço cadastrado no cliente.'); aoSalvar(r.endereco);
  };
}
// texto do balcão para a retirada (configuração; sem ela, o endereço fixo do orçamento)
const balcaoTexto = () => S.base?.balcao?.texto || EMPRESA.endereco;
function htmlBalcao() {
  const b = S.base.balcao || {};
  return `<div class="painel"><div class="painel-cab"><h2>Balcão</h2>${pode('gerencia_cadastros') ? '<button class="btn peq" onclick="modalBalcao()">Editar</button>' : ''}</div>
    <div>${esc(b.texto || 'Sem endereço')}${b.endereco && b.endereco.lat == null ? ' <span class="small muted">· sem ponto no mapa</span>' : ''}</div>
    <div class="small muted">Telefone de contato: ${b.telefone ? esc(fmtTel(b.telefone)) : 'não informado'}</div></div>`;
}
function modalBalcao() {
  const b = S.base.balcao || {};
  const m = abrirModal({ titulo: 'Balcão', largo: true,
    corpo: `<div data-bal-end></div><label class="campo" style="margin-top:10px">Telefone de contato do balcão (Ruth)<input type="text" data-bal-tel value="${esc(b.telefone ? fmtTel(b.telefone) : '')}" placeholder="(11) 99999-9999"></label>`,
    rodape: `<button class="btn" data-v>Voltar</button><button class="btn prim" data-s>Salvar balcão</button>` });
  const ed = editorEnderecos(m.el.querySelector('[data-bal-end]'), b.endereco && !endVazio(b.endereco) ? [{ ...b.endereco }] : [], true, { unico: true, titulo: 'Endereço do balcão' });
  m.el.querySelector('[data-v]').onclick = m.fechar;
  m.el.querySelector('[data-s]').onclick = async ev => {
    const bt = ev.currentTarget;
    const [end] = await ed.coletar(); if (!end) return toast('Informe o endereço do balcão.', true);
    await ocupado(bt, () => api('balcao_salvar', { endereco: end, telefone: m.el.querySelector('[data-bal-tel]').value }));
    m.fechar(); toast('Balcão salvo.'); await carregarBase(); recarregar();
  };
}
