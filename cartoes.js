// Cartões no celular (até 720 px): /blog/ vira uma pilha de artigos (tocar = artigo inteiro no verso; direita = "Para ler")
// e /podcast/ vira uma pilha de episódios com player. Mesma mecânica do Deu Match! (racas/racas.js): mexa lá e cá juntos.
// Sem JS ou em tela grande, a lista de sempre fica como está.
(function () {
  'use strict';
  const corpo = document.body;
  const modo = corpo.classList.contains('podcast-page') ? 'podcast' : (document.getElementById('lista-artigos') ? 'blog' : null);
  // shortcut: o modo é decidido ao carregar; girar o celular ou redimensionar não troca (recarregar troca)
  if (!modo || !matchMedia('(max-width: 720px)').matches) return;

  const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const h = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const txt = (el, s) => { const x = el.querySelector(s); return x ? x.textContent.trim() : ''; };
  const evento = (n, p) => { if (window.gtag) gtag('event', n, p || {}); };
  const IC = {
    nao: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    guardar: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M6 3.5h12v17l-6-4.2-6 4.2z"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
    pausa: '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
    ant: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
    prox: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
  };

  // ---------- a pilha (comum aos dois) ----------
  function Pilha(raiz, cfg) {
    const st = { itens: [], i: 0, mexeu: false };
    const pilha = raiz.querySelector('.c-pilha'), dedo = raiz.querySelector('.c-dedo'), voz = raiz.querySelector('.c-voz');
    const topo = () => pilha.querySelector('.cartao[data-pos="0"]');
    const anunciar = s => { voz.textContent = ''; setTimeout(() => { voz.textContent = s; }, 30); };
    const carimbos = cfg.carimbos ? `<span class="carimbo c-sim" aria-hidden="true">${cfg.carimbos[0]}</span><span class="carimbo c-nao" aria-hidden="true">${cfg.carimbos[1]}</span>` : '';

    function cartaoHTML(it, pos) {
      const oculto = pos ? 'aria-hidden="true" inert' : 'tabindex="0"';
      return `<article class="cartao" data-pos="${pos}" ${oculto} aria-label="${h(cfg.rotulo(it))}">${carimbos}
        <div class="giro">
          <div class="face frente">${cfg.frente(it, pos)}</div>
          <div class="face verso" aria-hidden="true">
            <div class="verso-barra"><button type="button" class="c-desvirar"><span aria-hidden="true">↻</span> Voltar ao cartão</button>${cfg.versoBarra(it)}</div>
            <div class="verso-corpo">${cfg.verso(it)}</div>
          </div>
        </div></article>`;
    }
    function desenhar() {
      const n = st.itens.length;
      if (!n) { pilha.innerHTML = ''; cfg.aoTopo(null, null, 0, 0); return; }
      st.i = (st.i + n) % n;
      const resto = [0, 1, 2].map(k => (st.i + k) % n).filter((x, k, a) => a.indexOf(x) === k);
      raiz.classList.remove('lendo');
      pilha.innerHTML = resto.map((x, k) => cartaoHTML(st.itens[x], k)).reverse().join('');
      const el = topo();
      arrastar(el);
      el.querySelector('.c-desvirar').onclick = () => { virar(el); el.focus({ preventScroll: true }); };
      cfg.aoTopo(st.itens[st.i], el, st.i, n);
      if (!st.mexeu) ensinar(el);
    }
    function virar(el) {
      if (!el) return;
      const v = el.classList.toggle('virado');
      if (v) { el.dataset.rotulo = el.getAttribute('aria-label'); el.removeAttribute('aria-label'); }
      else if (el.dataset.rotulo) el.setAttribute('aria-label', el.dataset.rotulo);
      const esconde = (f, x) => x ? f.setAttribute('aria-hidden', 'true') : f.removeAttribute('aria-hidden');
      esconde(el.querySelector('.frente'), v); esconde(el.querySelector('.verso'), !v);
      raiz.classList.toggle('lendo', v);  // virado, a doca some para não tapar o texto
      if (v) { el.querySelector('.verso-corpo').scrollTop = 0; cfg.aoVirar(st.itens[st.i], el); }
    }
    // sim = para a direita; qualquer outro rumo passa. "rumo" = para onde o cartão voa (x, y).
    function decidir(sim, v = 1.2, rumo = null) {
      const it = st.itens[st.i], el = topo();
      if (!it || !el || el.dataset.saindo) return;
      aprendeu();
      el.dataset.saindo = '1';
      el.style.setProperty('--sim', sim ? 1 : 0); el.style.setProperty('--nao', sim ? 0 : 1);
      const [rx, ry] = rumo || [sim ? 1 : -1, 0.08], len = Math.hypot(rx, ry) || 1, ux = rx / len, uy = ry / len;
      const voo = Math.max(innerWidth, innerHeight) + 300, ms = calmo() ? 0 : clamp(520 / Math.abs(v), 220, 420);
      const atual = getComputedStyle(el).transform;
      if (ms) {
        el.animate([{ transform: atual === 'none' ? 'none' : atual }, { transform: `translate(${ux * voo}px, ${uy * voo}px) rotate(${(ux || 0.3) * 30}deg)` }],
          { duration: ms, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' });
        const prox = pilha.querySelector('.cartao[data-pos="1"]');
        if (prox) prox.animate([{ transform: getComputedStyle(prox).transform }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' });
      }
      setTimeout(() => {
        anunciar(cfg.decidiu(it, sim));
        st.i++;
        desenhar(); const n = topo(); if (n) n.focus({ preventScroll: true });
      }, ms);
    }
    function voltarAoLugar(el) {
      const atual = getComputedStyle(el).transform;
      el.style.transform = '';
      el.style.setProperty('--sim', 0); el.style.setProperty('--nao', 0);
      if (!calmo() && atual !== 'none') el.animate([{ transform: atual }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      const prox = pilha.querySelector('.cartao[data-pos="1"]');
      if (prox) prox.style.transform = '';
    }
    // O cartão segue o dedo. Virado, ele não arrasta: o verso rola para ler.
    function arrastar(el) {
      let x0 = null, y0 = 0, dx = 0, dy = 0, tA = 0, xA = 0, yA = 0, vx = 0, vy = 0;
      const ehSim = () => cfg.carimbos && dx > 0 && Math.abs(dx) >= Math.abs(dy);
      el.addEventListener('pointerdown', e => {
        if (e.button || el.classList.contains('virado') || e.target.closest('button,input,a,label,select') || el.dataset.saindo) return;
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
        const p = clamp(dist / 160, 0, 1), q = pilha.querySelector('.cartao[data-pos="1"]');
        if (q) q.style.transform = `translateY(${16 * (1 - p)}px) scale(${0.95 + 0.05 * p})`;
      });
      const solta = e => {
        if (x0 === null) return;
        x0 = null; el.classList.remove('arrastando');
        const dist = Math.hypot(dx, dy), v = Math.hypot(vx, vy);
        const forte = v > 0.55 && dist > 30 && (vx * dx + vy * dy) > 0;
        if (dist > el.offsetWidth * 0.32 || forte) return decidir(ehSim(), Math.max(v, 0.6), [dx, dy]);
        if (dist < 6 && e.type === 'pointerup') virar(el);
        voltarAoLugar(el);
      };
      el.addEventListener('pointerup', solta); el.addEventListener('pointercancel', solta);
    }
    // Demonstração: um dedo arrasta o 1º cartão para os lados até a pessoa mexer.
    let demo = null;
    function ensinar(el) {
      dedo.hidden = false;
      if (calmo()) return;
      clearTimeout(demo);
      const ida = 'translate(84px,8px) rotate(6deg)', volta = 'translate(-76px,8px) rotate(-5.5deg)';
      const passo = () => {
        if (st.mexeu || el !== topo()) return;
        const o = { duration: 2800, easing: 'cubic-bezier(.45,0,.2,1)' };
        el.animate([{ offset: 0, transform: 'none' }, { offset: .28, transform: ida }, { offset: .44, transform: ida }, { offset: .6, transform: 'none' },
          { offset: .8, transform: volta }, { offset: .9, transform: volta }, { offset: 1, transform: 'none' }], o);
        if (cfg.carimbos) {
          el.querySelector('.c-sim').animate([{ opacity: 0 }, { opacity: 1, offset: .28 }, { opacity: 1, offset: .44 }, { opacity: 0, offset: .58 }, { opacity: 0 }], o);
          el.querySelector('.c-nao').animate([{ opacity: 0 }, { opacity: 0, offset: .62 }, { opacity: 1, offset: .8 }, { opacity: 1, offset: .9 }, { opacity: 0 }], o);
        }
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
      dedo.hidden = true;
      raiz.classList.add('aprendeu');
    }
    raiz.addEventListener('keydown', e => {
      const el = topo();
      if (e.target !== el) return;
      if (e.key === 'Escape' && el.classList.contains('virado')) { e.preventDefault(); virar(el); return; }
      if ((e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); virar(el); return; }
      if (el.classList.contains('virado')) return;  // virado, as setas rolam o artigo
      if (e.key === 'ArrowRight') { e.preventDefault(); decidir(!!cfg.carimbos); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); decidir(false, 1.2, { ArrowLeft: [-1, 0.08], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]); }
    });
    return {
      carregar(itens) { st.itens = itens; st.i = 0; desenhar(); },
      decidir, topo,
      ir(d) { aprendeu(); st.i += d; desenhar(); },
    };
  }

  // As capas são paisagem (3:2): inteiras no alto do cartão, e a mesma foto desfocada enche o fundo.
  const capa = (src, pos) => { const l = pos > 1 ? ' loading="lazy"' : '';
    return `<img class="fig" src="${h(src)}" alt="" draggable="false"${l}><img class="capa" src="${h(src)}" alt="" draggable="false"${l}>`; };

  function montarRaiz(antes, rotulo, doca) {
    const s = document.createElement('section');
    s.className = 'cartoes c-' + modo;
    s.setAttribute('aria-label', rotulo);
    s.innerHTML = `<div class="c-mesa"><div class="c-pilha"></div><div class="c-dedo" aria-hidden="true" hidden><i></i></div><div class="c-doca">${doca}</div></div>
      <p class="sr-only c-voz" aria-live="polite"></p>`;
    antes.before(s);
    corpo.classList.add('modo-cartoes');
    // o botão flutuante "Agendar Consulta" sai enquanto os cartões estão na tela (tapava a doca)
    new IntersectionObserver(([e]) => corpo.classList.toggle('cartoes-na-tela', e.isIntersecting), { threshold: 0.35 }).observe(s);
    return s;
  }

  // ---------- blog: artigos, artigo inteiro no verso, "Para ler" ----------
  function blog() {
    const lista = document.getElementById('lista-artigos');
    const raiz = montarRaiz(lista, 'Artigos em cartões',
      `<button type="button" class="redondo r-nao" aria-label="Outra hora">${IC.nao}</button>
       <p class="doca-meio"><span class="dica-dedo">Toque para ler · direita guarda</span><button type="button" class="ver-lista" hidden></button><span class="c-contador"></span></p>
       <button type="button" class="redondo r-sim" aria-label="Guardar para ler">${IC.guardar}</button>`);
    const painel = document.createElement('div');
    painel.className = 'c-lista'; painel.hidden = true; painel.tabIndex = -1;
    painel.innerHTML = '<button type="button" class="c-link c-fechar"><span aria-hidden="true">←</span> Voltar aos cartões</button><h2>Para ler</h2><ul></ul>';
    raiz.append(painel);
    const CH = 'fernanda_para_ler';
    let salvos = []; try { salvos = JSON.parse(localStorage.getItem(CH) || '[]'); } catch (e) {}
    const gravar = () => { try { localStorage.setItem(CH, JSON.stringify(salvos)); } catch (e) {} };
    const verLista = raiz.querySelector('.ver-lista');
    const contar = () => { verLista.hidden = !salvos.length; verLista.textContent = 'Para ler · ' + salvos.length; };

    const cache = new Map();
    async function carregarArtigo(it, alvo) {
      if (alvo.dataset.ok) return;
      alvo.dataset.ok = '1';
      try {
        if (!cache.has(it.href)) { const r = await fetch(it.href); if (!r.ok) throw new Error(r.status); cache.set(it.href, await r.text()); }
        const doc = new DOMParser().parseFromString(cache.get(it.href), 'text/html');
        const art = doc.querySelector('.article-shell');
        if (!art) throw new Error('sem artigo');
        art.querySelectorAll('.article-breadcrumb,.article-toc,.article-related,.article-feature-image,.article-author,.podcast-player,script').forEach(x => x.remove());
        const base = new URL(it.href, location.href);
        art.querySelectorAll('[src],[href]').forEach(x => ['src', 'href'].forEach(a => {
          const v = x.getAttribute(a);
          if (v === null) return;
          if (v.startsWith('#')) x.removeAttribute(a);  // âncoras de dentro do artigo levariam a página de fora
          else x.setAttribute(a, new URL(v, base).href);
        }));
        art.querySelectorAll('img').forEach(i => { i.loading = 'lazy'; i.removeAttribute('fetchpriority'); });
        const t = art.querySelector('h1');
        if (t) { const h2 = doc.createElement('h2'); h2.className = 'c-artigo-tit'; h2.innerHTML = t.innerHTML; t.replaceWith(h2); }
        alvo.replaceChildren(...art.childNodes);
        evento('blog_cartao_leu', { artigo: it.slug });
      } catch (e) {
        delete alvo.dataset.ok;
        alvo.innerHTML = `<p>Não deu para abrir o artigo aqui. <a href="${h(it.href)}">Ler na página do artigo</a>.</p>`;
      }
    }

    const pilha = Pilha(raiz, {
      carimbos: ['Para ler', 'Outra hora'],
      rotulo: it => `${it.titulo}. ${it.tema}. Toque para ler.`,
      frente: (it, pos) => `${capa(it.img, pos)}
        <div class="info"><p class="c-kicker">${h(it.tema)}</p><h3 class="titulo">${h(it.titulo)}</h3><p class="dica">${h(it.resumo)}</p>
        <p class="virar"><span aria-hidden="true">↻</span> Toque para ler aqui</p></div>`,
      versoBarra: it => `<a class="c-abrir" href="${h(it.href)}">Abrir a página</a>`,
      verso: () => '<div class="c-artigo article-shell"><p class="c-carregando">Carregando o artigo…</p></div>',
      aoVirar: (it, el) => carregarArtigo(it, el.querySelector('.c-artigo')),
      aoTopo: (it, el, i, n) => { raiz.querySelector('.c-contador').textContent = n ? (i + 1) + ' de ' + n : ''; },
      decidiu: (it, sim) => {
        if (!sim) return 'Outra hora: ' + it.titulo;
        if (!salvos.some(s => s.href === it.href)) salvos.unshift({ href: it.href, titulo: it.titulo, img: it.img });
        gravar(); contar(); evento('blog_cartao_guardou', { artigo: it.slug });
        verLista.classList.remove('pulo'); void verLista.offsetWidth; verLista.classList.add('pulo');
        return 'Guardado em Para ler: ' + it.titulo;
      },
    });

    // os cartões seguem o filtro por tema (blog.js esconde os cards de outros temas)
    const montar = () => pilha.carregar([...lista.querySelectorAll('.article-card:not([hidden])')].map(c => {
      const a = c.querySelector('.article-card-link'), href = new URL(a.getAttribute('href'), location.href).href;
      return { href, slug: href.split('/').filter(Boolean).pop(), img: c.querySelector('img').getAttribute('src'),
        tema: txt(c, '.article-kicker'), titulo: txt(c, 'h3'), resumo: txt(c, '.article-card-content > p:not(.article-kicker)') };
    }));
    document.querySelectorAll('.blog-main .tema-chip').forEach(c => c.addEventListener('click', () => setTimeout(montar)));

    function mostrarLista(sim) {
      raiz.querySelector('.c-mesa').hidden = sim; painel.hidden = !sim;
      if (!sim) { contar(); return pilha.topo() && pilha.topo().focus({ preventScroll: true }); }
      painel.querySelector('ul').innerHTML = salvos.length ? salvos.map(s => `<li><img src="${h(s.img)}" alt="" width="56" height="56">
        <a href="${h(s.href)}">${h(s.titulo)}</a><button type="button" class="c-tirar" data-tirar="${h(s.href)}" aria-label="Tirar de Para ler: ${h(s.titulo)}">×</button></li>`).join('')
        : '<li class="c-vazio">Nada guardado ainda. Arraste para a direita os artigos que quer ler depois.</li>';
      painel.focus({ preventScroll: true });
      raiz.scrollIntoView({ block: 'start', behavior: calmo() ? 'auto' : 'smooth' });
    }
    verLista.onclick = () => mostrarLista(true);
    painel.querySelector('.c-fechar').onclick = () => mostrarLista(false);
    painel.addEventListener('click', e => {
      const b = e.target.closest('[data-tirar]'); if (!b) return;
      salvos = salvos.filter(s => s.href !== b.dataset.tirar); gravar(); mostrarLista(true);
    });
    raiz.querySelector('.r-nao').onclick = () => pilha.decidir(false);
    raiz.querySelector('.r-sim').onclick = () => pilha.decidir(true);
    contar(); montar();
  }

  // ---------- podcast: um cartão por episódio, com player ----------
  function podcast() {
    const lista = document.querySelector('.podcast-lista');
    if (!lista) return;
    const eps = [...lista.querySelectorAll('.podcast-ep')].map(e => {
      const t = e.querySelector('.pp-trecho, .pp-aviso');
      return { href: e.querySelector('.podcast-ep-foto').getAttribute('href'), img: e.querySelector('.podcast-ep-foto img').getAttribute('src'),
        data: txt(e, 'time'), titulo: txt(e, 'h2'), meta: txt(e, '.pp-meta'), audio: e.querySelector('audio').getAttribute('src'), trecho: t ? t.outerHTML : '' };
    });
    if (!eps.length) return;
    const raiz = montarRaiz(lista, 'Episódios em cartões',
      `<button type="button" class="redondo r-pulo c-ant" aria-label="Episódio anterior">${IC.ant}</button>
       <button type="button" class="redondo r-play c-play" aria-label="Ouvir o episódio">${IC.play}</button>
       <button type="button" class="redondo r-pulo c-prox" aria-label="Próximo episódio">${IC.prox}</button>`);
    const audio = new Audio(); audio.preload = 'metadata';
    const play = raiz.querySelector('.c-play');
    const mmss = s => { s = Math.floor(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    let atual = null, el = null;
    const contados = new Set();
    const tocando = () => !audio.paused && !audio.ended;
    const pintar = () => {
      play.innerHTML = tocando() ? IC.pausa : IC.play;
      play.setAttribute('aria-label', tocando() ? 'Pausar' : 'Ouvir o episódio');
      if (!el) return;
      const r = el.querySelector('.c-pos'), d = audio.duration;
      if (r && d) r.value = Math.round(audio.currentTime / d * 1000);
      const t = el.querySelector('.c-tempo'); if (t) t.textContent = mmss(audio.currentTime) + (d ? ' / ' + mmss(d) : '');
    };
    ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata'].forEach(n => audio.addEventListener(n, pintar));
    audio.addEventListener('play', () => {
      document.querySelectorAll('.podcast-player audio').forEach(o => o.pause());
      if (!contados.has(atual.audio)) { contados.add(atual.audio); evento('podcast_play', { episodio: atual.audio }); }  // igual ao script.js: 1 por episódio
    });

    const pilha = Pilha(raiz, {
      carimbos: null,  // aqui todo lado leva ao próximo episódio
      rotulo: it => `${it.titulo}. ${it.meta}. Toque para ver o trecho.`,
      frente: (it, pos) => `${capa(it.img, pos)}
        <div class="info"><p class="c-kicker">${h(it.data)} · ${h(it.meta)}</p><h3 class="titulo">${h(it.titulo)}</h3>
        <div class="c-barra"><input class="c-pos" type="range" min="0" max="1000" value="0" step="1" aria-label="Posição no episódio"><span class="c-tempo">0:00</span></div>
        <p class="virar"><span aria-hidden="true">↻</span> Toque para ver o trecho</p></div>`,
      versoBarra: it => `<a class="c-abrir" href="${h(it.href)}">Ler o artigo</a>`,
      verso: it => `<div class="c-ep"><img class="c-ep-capa" src="${h(it.img)}" alt="" loading="lazy">${it.trecho}<p class="c-educativo">Conteúdo educativo: não substitui a consulta.</p>
        <a class="ilha principal" href="/agendar/">Agendar consulta</a></div>`,
      aoVirar: () => {},
      aoTopo: (it, novo) => {
        el = novo;
        if (it !== atual) {
          const seguia = tocando();
          atual = it; audio.src = it.audio;
          if (seguia) audio.play().catch(() => {});  // tocando, o próximo episódio já começa
        }
        el.querySelector('.c-pos').addEventListener('input', e => { if (audio.duration) audio.currentTime = e.target.value / 1000 * audio.duration; });
        pintar();
      },
      decidiu: it => 'Próximo episódio depois de: ' + it.titulo,
    });
    play.onclick = () => { if (tocando()) audio.pause(); else audio.play().catch(() => {}); };
    raiz.querySelector('.c-ant').onclick = () => pilha.ir(-1);
    raiz.querySelector('.c-prox').onclick = () => pilha.decidir(false, 1.2, [-1, 0.08]);
    pilha.carregar(eps);
  }

  if (modo === 'blog') blog(); else podcast();
})();
