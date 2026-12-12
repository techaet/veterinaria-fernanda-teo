// Deu Match! (/racas/): pilha de cartões de foto inteira que se arrasta com o dedo para qualquer lado; direita = match.
// Mecânica portada de site-pousada-campeche-lofts/pacotes/pacotes.js (aprovada em 12/12/2026): mexa lá e cá juntos.
// Dados em racas.json: "racas" (textos, revisados pela veterinária) e "cartoes" (vários por raça, cada um com suas figurinhas).
'use strict';
const MIDIA = '/images/racas/', WHATS = 'https://wa.me/5548999690448';
const IC = {
  nao: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  sim: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l4.8 4.8L19.5 7"/></svg>',
};
const $ = s => document.querySelector(s);
const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ehVideo = f => f.endsWith('.mp4');
const anunciar = s => { $('#anuncio').textContent = ''; setTimeout(() => { $('#anuncio').textContent = s; }, 30); };
// Só GA4 (sem link pessoal nem registro no servidor).
const evento = (tipo, raca) => { if (window.gtag) gtag('event', 'racas_' + tipo, raca ? { raca } : {}); };

let RACA = {}, CARTOES = [], ESPECIE = {}, FATOS = [];
const st = { especie: null, deck: [], i: 0, volta: 1, pegos: [], fora: new Set(), mexeu: false };
const guardar = () => { try { sessionStorage.setItem('deu_match_racas', JSON.stringify({ m: st.pegos, k: [...st.fora] })); } catch (e) {} };

const fotosDaRaca = id => CARTOES.filter(c => c.raca === id).flatMap(c => c.midia).filter(f => !ehVideo(f));
function figurinhas(c) {  // as figurinhas do cartão; a ordem gira a cada volta
  const r = (st.volta - 1) % c.midia.length;
  return c.midia.slice(r).concat(c.midia.slice(0, r));
}
function montarDeck() {
  const l = CARTOES.filter(c => !st.fora.has(c.id) && (!st.especie || RACA[c.raca].especie === st.especie));
  st.deck = [...l, { id: 'fecho' }];  // no fim de cada volta, "Não achou a sua?"; depois a pilha recomeça
  st.i = 0;
}
const carimbos = () => '<span class="carimbo c-sim" aria-hidden="true">Deu match!</span><span class="carimbo c-nao" aria-hidden="true">Outra hora</span>';
const linha = r => [ESPECIE[r.especie], r.porte, r.pelo].join(' · ');
function figHTML(f, k, pos) {
  const cls = 'fig' + (k ? '' : ' ativa');
  if (ehVideo(f)) return `<video class="${cls}" src="${MIDIA + f}" poster="${MIDIA + f.replace('.mp4', '.webp')}" muted loop playsinline preload="none" aria-hidden="true"></video>`;
  return `<img src="${MIDIA + f}" alt="" class="${cls}" draggable="false" width="900" height="1350" ${pos > 1 || k ? 'loading="lazy"' : ''}>`;
}
function cartaoHTML(c, pos) {
  const oculto = pos ? 'aria-hidden="true" inert' : 'tabindex="0"';
  if (c.id === 'fecho') return `<article class="cartao cartao-fecho" data-pos="${pos}" ${oculto} aria-label="Não achou a sua?">
    <img src="${MIDIA + (CARTOES[0] ? CARTOES[0].midia.find(f => !ehVideo(f)) : '')}" alt="" class="fig ativa" draggable="false" width="900" height="1350">${carimbos()}
    <div class="info">
      <h3 class="titulo">Não achou a sua?</h3>
      <p class="linha">Todo pet tem lugar aqui, com ou sem raça. Conte como ele é e tire a sua dúvida.</p>
      <a class="ilha principal" href="${WHATS}" target="_blank" rel="noopener noreferrer">Tirar uma dúvida</a>
    </div></article>`;
  const r = RACA[c.raca], fs = figurinhas(c);
  const outras = fotosDaRaca(c.raca), minhas = c.midia.filter(f => !ehVideo(f));
  const mos = [...outras.filter(f => !minhas.includes(f)), ...minhas].slice(0, 3);  // no verso, primeiro as fotos dos outros cartões da raça
  return `<article class="cartao" data-pos="${pos}" ${oculto} aria-label="${r.nome}, ${linha(r)}. ${c.frase}">
    ${carimbos()}
    <div class="giro">
      <div class="face frente">
        ${fs.map((f, k) => figHTML(f, k, pos)).join('')}
        <div class="barras" aria-hidden="true">${fs.map((f, k) => `<i class="${k ? '' : 'on'}${ehVideo(f) ? ' v' : ''}"></i>`).join('')}</div>
        <div class="info">
          <h3 class="titulo">${r.nome}</h3>
          <p class="linha">${linha(r)}</p>
          <p class="dica">${c.frase}</p>
          <p class="virar"><span aria-hidden="true">↻</span> Toque para ver mais</p>
        </div>
      </div>
      <div class="face verso" aria-hidden="true">
        <div class="mosaico">${mos.map(f => `<img src="${MIDIA + f}" alt="" draggable="false" loading="lazy" width="900" height="1350">`).join('')}</div>
        <div class="verso-info">
          <h3 class="verso-tit">${r.nome} <small>${r.temperamento}</small></h3>
          <ul class="fatos">${FATOS.map(([k, n]) => `<li><b>${n}</b> ${r.fatos[k]}</li>`).join('')}</ul>
          <p class="educativo">Conteúdo educativo: não substitui a consulta.</p>
          <p class="virar"><span aria-hidden="true">↻</span> Toque para voltar</p>
        </div>
      </div>
    </div>
  </article>`;
}

function virar(el) {
  if (!el || el.classList.contains('cartao-fecho')) return;
  const v = el.classList.toggle('virado');
  if (v) { el.dataset.rotulo = el.getAttribute('aria-label'); el.removeAttribute('aria-label'); }  // virado: o leitor de tela lê o verso, não o rótulo da frente
  else if (el.dataset.rotulo) el.setAttribute('aria-label', el.dataset.rotulo);
  const esconde = (f, x) => x ? f.setAttribute('aria-hidden', 'true') : f.removeAttribute('aria-hidden');
  esconde(el.querySelector('.frente'), v); esconde(el.querySelector('.verso'), !v);
  el.querySelectorAll('.barras i.on').forEach(b => { b.style.animationPlayState = v ? 'paused' : ''; });
}
function tocar(el) {  // só o vídeo da figurinha ativa do cartão do topo roda
  el.querySelectorAll('video.fig').forEach(v => {
    if (v.classList.contains('ativa') && !calmo()) v.play().catch(() => {}); else v.pause();
  });
}

// ---- Pilha ----
const topo = () => $('#pilha .cartao[data-pos="0"]');
function desenhar() {
  if (st.i >= st.deck.length) { st.volta++; montarDeck(); }
  const n = st.deck.length;
  const resto = [0, 1, 2].map(k => st.deck[(st.i + k) % n]).filter((c, k, a) => a.indexOf(c) === k);
  $('#pilha').innerHTML = resto.map((c, k) => cartaoHTML(c, k)).reverse().join('');
  $('#contador').textContent = st.deck[st.i].id === 'fecho' ? '' : (st.i + 1) + ' de ' + (n - 1) + (st.volta > 1 ? ' · volta ' + st.volta : '');
  $('#b-guardados').hidden = !st.pegos.length;
  $('#b-guardados').textContent = 'Ver ' + st.pegos.length + (st.pegos.length > 1 ? ' matches' : ' match');
  const el = topo();
  arrastar(el);
  el.querySelectorAll('.barras i').forEach(b => b.addEventListener('animationend', () => irFoto(el, 1)));
  tocar(el);
  if (!st.mexeu) ensinar(el);
}
function irFoto(el, d) {  // a barra ativa enche e passa a foto
  const figs = [...el.querySelectorAll('.fig')], bars = [...el.querySelectorAll('.barras i')];
  if (figs.length < 2) return;
  const k = figs.findIndex(x => x.classList.contains('ativa')), n = (k + d + figs.length) % figs.length;
  figs[k].classList.remove('ativa'); figs[n].classList.add('ativa');
  bars.forEach((b, j) => { b.classList.remove('cheia', 'on'); if (j < n) b.classList.add('cheia'); if (j === n) b.classList.add('on'); });
  tocar(el);
}
// sim = deu match (para a direita); qualquer outro rumo passa. "rumo" = para onde o cartão voa (x, y).
function decidir(sim, v = 1.2, rumo = null) {
  const c = st.deck[st.i], el = topo();
  if (!c || !el || el.dataset.saindo) return;
  if (sim && c.id === 'fecho') { voltarAoLugar(el); el.querySelector('a').focus(); return; }
  aprendeu();
  el.dataset.saindo = '1';
  el.style.setProperty('--sim', sim ? 1 : 0); el.style.setProperty('--nao', sim ? 0 : 1);
  const [rx, ry] = rumo || [sim ? 1 : -1, 0.08], len = Math.hypot(rx, ry) || 1, ux = rx / len, uy = ry / len;
  const voo = Math.max(innerWidth, innerHeight) + 300, ms = calmo() ? 0 : clamp(520 / Math.abs(v), 220, 420);
  const atual = getComputedStyle(el).transform;
  if (ms) {
    el.animate([{ transform: atual === 'none' ? 'none' : atual }, { transform: `translate(${ux * voo}px, ${uy * voo}px) rotate(${(ux || 0.3) * 30}deg)` }],
      { duration: ms, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' });
    const prox = $('#pilha .cartao[data-pos="1"]');
    if (prox) prox.animate([{ transform: getComputedStyle(prox).transform }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' });
  }
  setTimeout(() => {
    if (c.id !== 'fecho') anunciar((sim ? 'Guardado nos seus matches' : 'Outra hora') + ': ' + RACA[c.raca].nome);
    if (sim) {
      if (!st.pegos.includes(c.raca)) st.pegos.push(c.raca);  // o match vale para a raça; os outros cartões dela seguem na pilha
      st.fora.add(c.id); st.deck.splice(st.i, 1); guardar(); festejar(c); evento('match', c.raca);
    } else { st.i++; if (c.id !== 'fecho') evento('passou', c.raca); }
    desenhar(); const n = topo(); if (n) n.focus({ preventScroll: true });
  }, ms);
}
function voltarAoLugar(el) {
  const atual = getComputedStyle(el).transform;
  el.style.transform = '';
  el.style.setProperty('--sim', 0); el.style.setProperty('--nao', 0);
  if (!calmo() && atual !== 'none') el.animate([{ transform: atual }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  const prox = $('#pilha .cartao[data-pos="1"]');
  if (prox) prox.style.transform = '';
}
// O cartão segue o dedo para qualquer lado. Solto longe ou com força: para a direita = deu match; para os outros lados = passa.
function arrastar(el) {
  let x0 = null, y0 = 0, dx = 0, dy = 0, tA = 0, xA = 0, yA = 0, vx = 0, vy = 0;
  const ehSim = () => dx > 0 && Math.abs(dx) >= Math.abs(dy);
  el.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button,input,a,label,select') || el.dataset.saindo) return;
    x0 = e.clientX; y0 = e.clientY; dx = dy = vx = vy = 0; tA = e.timeStamp; xA = e.clientX; yA = e.clientY;
    el.setPointerCapture(e.pointerId); el.classList.add('arrastando'); aprendeu();
  });
  el.addEventListener('pointermove', e => {
    if (x0 === null) return;
    dx = e.clientX - x0; dy = e.clientY - y0;
    const d = e.timeStamp - tA; if (d > 0) { vx = (e.clientX - xA) / d; vy = (e.clientY - yA) / d; tA = e.timeStamp; xA = e.clientX; yA = e.clientY; }
    el.style.transform = `translate(${dx}px, ${dy}px) rotate(${clamp(dx * 0.07, -16, 16)}deg)`;
    const dist = Math.hypot(dx, dy);
    el.style.setProperty('--sim', ehSim() ? clamp(dx / 90, 0, 1) : 0);
    el.style.setProperty('--nao', ehSim() ? 0 : clamp(dist / 90, 0, 1));
    const p = clamp(dist / 160, 0, 1), q = $('#pilha .cartao[data-pos="1"]');
    if (q) q.style.transform = `translateY(${16 * (1 - p)}px) scale(${0.95 + 0.05 * p})`;
  });
  const solta = e => {
    if (x0 === null) return;
    x0 = null; el.classList.remove('arrastando');
    const dist = Math.hypot(dx, dy), v = Math.hypot(vx, vy);
    const forte = v > 0.55 && dist > 30 && (vx * dx + vy * dy) > 0;
    if (dist > el.offsetWidth * 0.32 || forte) return decidir(ehSim(), Math.max(v, 0.6), [dx, dy]);
    if (dist < 6 && e.type === 'pointerup') virar(el);  // toque vira o cartão; as fotos da frente passam sozinhas
    voltarAoLugar(el);
  };
  el.addEventListener('pointerup', solta); el.addEventListener('pointercancel', solta);
}
// Demonstração: um dedo arrasta o 1º cartão para os dois lados, de tempos em tempos, até a pessoa mexer.
let demo = null;
function ensinar(el) {
  const dedo = $('#dedo');
  dedo.hidden = false;
  if (calmo()) return;
  clearTimeout(demo);
  const ida = 'translate(84px,8px) rotate(6deg)', volta = 'translate(-76px,8px) rotate(-5.5deg)';
  const passo = () => {
    if (st.mexeu || el !== topo()) return;
    const o = { duration: 2800, easing: 'cubic-bezier(.45,0,.2,1)' };
    el.animate([{ offset: 0, transform: 'none' }, { offset: .28, transform: ida }, { offset: .44, transform: ida }, { offset: .6, transform: 'none' },
      { offset: .8, transform: volta }, { offset: .9, transform: volta }, { offset: 1, transform: 'none' }], o);
    el.querySelector('.c-sim').animate([{ opacity: 0 }, { opacity: 1, offset: .28 }, { opacity: 1, offset: .44 }, { opacity: 0, offset: .58 }, { opacity: 0 }], o);
    el.querySelector('.c-nao').animate([{ opacity: 0 }, { opacity: 0, offset: .62 }, { opacity: 1, offset: .8 }, { opacity: 1, offset: .9 }, { opacity: 0 }], o);
    dedo.animate([{ offset: 0, opacity: 0, transform: 'translate(0,0) scale(1.15)' }, { offset: .06, opacity: 1, transform: 'translate(0,0) scale(1)' },
      { offset: .28, transform: 'translate(84px,8px)' }, { offset: .44, transform: 'translate(84px,8px)' }, { offset: .6, transform: 'translate(0,0)' },
      { offset: .8, transform: 'translate(-76px,8px)' }, { offset: .9, opacity: 1, transform: 'translate(-76px,8px)' }, { offset: 1, opacity: 0, transform: 'translate(0,0) scale(1.15)' }], o);
    demo = setTimeout(passo, 4600);
  };
  demo = setTimeout(passo, 700);
}
function aprendeu() {
  if (st.mexeu) return;
  st.mexeu = true; clearTimeout(demo);
  const el = topo();
  if (el) { el.getAnimations().forEach(a => a.cancel()); el.querySelectorAll('.carimbo').forEach(c => c.getAnimations().forEach(a => a.cancel())); }
  $('#dedo').hidden = true;
  $('#app').classList.add('aprendeu');
}

// ---- Match: festa rápida e a pilha segue; os matches se juntam na tela "Seus matches" ----
let festaT = null;
function festejar(c) {
  const f = $('#flash'), fotos = fotosDaRaca(c.raca);
  f.querySelector('.f1').src = MIDIA + fotos[0];
  f.querySelector('.f2').src = MIDIA + (fotos[1] || fotos[0]);
  f.hidden = false; f.classList.remove('vai'); void f.offsetWidth; f.classList.add('vai');
  clearTimeout(festaT); festaT = setTimeout(() => { f.hidden = true; }, calmo() ? 900 : 1500);
  const b = $('#b-guardados'); b.classList.remove('pulo'); void b.offsetWidth; b.classList.add('pulo');
}
function mostrar(id) { $('#app').dataset.tela = id.slice(3); ['#t-pilha', '#t-match'].forEach(s => { $(s).hidden = s !== id; }); }
function atualizarMatch() {
  $('#match-lista').innerHTML = st.pegos.length ? st.pegos.map(id => {
    const r = RACA[id];
    return `<li class="item"><img src="${MIDIA + fotosDaRaca(id)[0]}" alt="" width="56" height="56">
      <span class="item-txt"><b>${r.nome}</b><span>${linha(r)}</span>
        <span class="item-cuidado">${r.fatos.pelagem}</span><span class="item-cuidado">${r.fatos.consulta}</span>
        ${r.artigo ? `<a href="${r.artigo.url}">Leia: ${r.artigo.titulo}</a>` : ''}</span>
      <button type="button" class="tirar" data-tirar="${id}" aria-label="Tirar dos matches: ${r.nome}">×</button></li>`;
  }).join('') : '<li class="vazio">Nenhum match ainda. Volte aos cartões e arraste para a direita os que combinam.</li>';
}
function abrirMatches() {
  atualizarMatch();
  mostrar('#t-match');
  $('#t-match').focus({ preventScroll: true });
  scrollTo(0, 0);
  evento('abriu_matches');
}
$('#match-lista').addEventListener('click', e => {
  const b = e.target.closest('[data-tirar]'); if (!b) return;
  st.pegos = st.pegos.filter(x => x !== b.dataset.tirar);
  CARTOES.forEach(c => { if (c.raca === b.dataset.tirar) st.fora.delete(c.id); });  // os cartões da raça voltam à pilha
  guardar(); atualizarMatch();
});

// ---- Espécie, ligações ----
function filtro() {
  $('#sel-especie').innerHTML = [[null, 'Todos'], ['cao', 'Cães'], ['gato', 'Gatos']].map(([e, txt]) =>
    `<option value="${e || ''}" ${st.especie === e ? 'selected' : ''}>${txt} · ${CARTOES.filter(c => !e || RACA[c.raca].especie === e).length}</option>`).join('');
}
$('#sel-especie').onchange = e => { st.especie = e.target.value || null; st.volta = 1; montarDeck(); desenhar(); };
$('#b-passar').innerHTML = IC.nao; $('#b-pegar').innerHTML = IC.sim;
$('#b-passar').onclick = () => decidir(false);
$('#b-pegar').onclick = () => decidir(true);
$('#b-continuar').onclick = () => { mostrar('#t-pilha'); montarDeck(); desenhar(); };
$('#b-guardados').onclick = abrirMatches;
$('#b-agendar').onclick = () => evento('agendar');
document.addEventListener('keydown', e => {
  if ($('#t-pilha').hidden || (e.target.closest && e.target.closest('input,select,textarea,button,a'))) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); decidir(true); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); decidir(false, 1.2, { ArrowLeft: [-1, 0.08], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target === topo()) { e.preventDefault(); virar(topo()); }
});
fetch('racas.json').then(r => r.json()).then(d => {
  RACA = Object.fromEntries(d.racas.map(r => [r.id, r]));
  CARTOES = d.cartoes; ESPECIE = d.especies; FATOS = d.fatos;
  let salvo = {}; try { salvo = JSON.parse(sessionStorage.getItem('deu_match_racas') || '{}'); } catch (e) {}
  st.pegos = (salvo.m || []).filter(id => RACA[id]);
  st.fora = new Set((salvo.k || []).filter(id => CARTOES.some(c => c.id === id && st.pegos.includes(c.raca))));
  filtro(); montarDeck(); desenhar();
});
