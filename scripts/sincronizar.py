#!/usr/bin/env python3
"""Mantém o que se repete no site a partir de uma fonte só (scripts/site.json). Idempotente.
Uso: python3 scripts/sincronizar.py   (publicar_artigo.py já chama)
Faz: menu em todas as páginas; <head> padrão; em cada artigo, tema, byline, caixa da autora,
schema de autoria e marcação do Pagefind; no blog, chips de tema, "Comece por aqui" e data-tema
nos cards; na home, o bloco "Últimos artigos"; podcasts (player no artigo, bloco na home, /podcast/)."""
import hashlib, html, json, re, sys
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CFG = json.loads((RAIZ / "scripts/site.json").read_text(encoding="utf-8"))
AUT = CFG["autora"]
TEMAS = {t["nome"]: t["slug"] for t in CFG["temas"]}
NOME_TEMA = {v: k for k, v in TEMAS.items()}
PODCASTS = CFG.get("podcasts", [])  # do mais novo para o mais antigo; áudio em podcast/audio/<artigo>.mp3
POD = {e["artigo"]: e for e in PODCASTS}
MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split()

h = lambda t: html.escape(t, quote=True)
ler = lambda p: p.read_text(encoding="utf-8")


def gravar(p, s):
    if ler(p) != s:
        p.write_text(s, encoding="utf-8")


def data_br(iso):
    d = date.fromisoformat(iso)
    return f"{d.day} de {MESES[d.month - 1]} de {d.year}"


def trocar_bloco(s, marca, conteudo):
    """Substitui o que está entre <!--marca--> e <!--/marca-->."""
    return re.sub(rf"<!--{marca}-->.*?<!--/{marca}-->", lambda _: f"<!--{marca}-->{conteudo}<!--/{marca}-->", s, count=1, flags=re.S)


# ---------- menu e <head> (todas as páginas públicas) ----------
NAV = ler(RAIZ / "scripts/nav.html").strip()  # o menu de TODAS as páginas; edite o arquivo, não as páginas
NAV_BUSCA = """  <pagefind-modal></pagefind-modal>
"""
HEAD = [  # (trecho que prova que já existe, linha a inserir) — só em páginas com og:title
    ('property="og:site_name"', f'<meta property="og:site_name" content="{h(CFG["marca"])}">'),
    ('name="twitter:card"', '<meta name="twitter:card" content="summary_large_image">'),
    ('type="application/rss+xml"', f'<link rel="alternate" type="application/rss+xml" title="{h(CFG["feed_titulo"])}" href="/blog/feed.xml">'),
]
HEAD_BUSCA = [  # só em páginas com menu
    ("pagefind-component-ui.css", '<link href="/pagefind/pagefind-component-ui.css" rel="stylesheet">'),
    ("pagefind-component-ui.js", '<script src="/pagefind/pagefind-component-ui.js" type="module"></script>'),
]


FONTES = """<link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/poppins-800.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/fonts/fonts.css">"""


def versionar_css(p, s):
    """?v=<hash do arquivo> nos CSS e JS locais: o navegador baixa de novo quando o CSS muda (evita HTML novo com CSS velho em cache)."""
    def v(m):
        alvo = (RAIZ / href.lstrip("/")) if (href := m.group(2)).startswith("/") else (p.parent / href)
        if not alvo.exists() or href.startswith("/pagefind/"):
            return m.group(0)
        return f'{m.group(1)}{href}?v={hashlib.md5(alvo.read_bytes()).hexdigest()[:8]}{m.group(3)}'
    s = re.sub(r'(<link [^>]*?href=")([^"?]+\.css)(?:\?v=[0-9a-f]+)?(")', v, s)
    return re.sub(r'(<script [^>]*?src=")([^"?:]+\.js)(?:\?v=[0-9a-f]+)?(")', v, s)


def paginas_publicas():
    return [p for p in RAIZ.glob("**/*.html")
            if not any(x in p.relative_to(RAIZ).parts for x in ("incorporacao-agenda-vet", ".git", ".claude", "node_modules", "pagefind", "scripts"))
            and not p.name.startswith("google")]


def garantir_menu(p, s):
    """Páginas listadas em site.json 'menu_em': menu logo após <body> (se faltar), style.css e script.js."""
    if str(p.relative_to(RAIZ)) not in CFG.get("menu_em", []):
        return s
    if '<nav class="navbar"' not in s:
        s = re.sub(r'<header class="topo">.*?</header>\s*', "", s, flags=re.S)  # cabeçalho próprio antigo
        s = re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + "\n  " + NAV, s, count=1)
    if "style.css" not in s:
        s = s.replace("<style>", '<link rel="stylesheet" href="/style.css">\n<style>', 1)
    if "script.js" not in s:  # hambúrguer e sombra do menu
        s = s.replace("</body>", '  <script src="/script.js"></script>\n</body>', 1)
    return s


def pagina(p):
    s = garantir_menu(p, ler(p))
    if '<nav class="navbar"' in s:
        s = re.sub(r'<nav class="navbar".*?</nav>', lambda _: NAV, s, count=1, flags=re.S)
        if "<pagefind-modal>" not in s:
            s = s.replace("<main", NAV_BUSCA + "  <main", 1)
        for prova, linha in HEAD_BUSCA:
            if prova not in s:
                s = s.replace("</head>", f"  {linha}\n</head>", 1)
        # visual Floresta noturna (floresta.css) em toda página com menu
        if "floresta.css" not in s:
            s = s.replace("</head>", '  <link rel="stylesheet" href="/floresta.css">\n</head>', 1)
        if "tema-floresta" not in s:
            s = re.sub(r'<body( class="([^"]*)")?', lambda m: f'<body class="{(m.group(2) + " ") if m.group(2) else ""}tema-floresta"', s, count=1)
    if 'property="og:title"' in s:
        for prova, linha in HEAD:
            if prova not in s:
                s = s.replace("</head>", f"  {linha}\n</head>", 1)
    s = re.sub(r'\n[ \t]*<meta name="keywords"[^>]*>', "", s)  # o Google ignora
    s = versionar_css(p, s)
    # fontes hospedadas no lugar do Google Fonts (sem CSS bloqueante de terceiros)
    if (RAIZ / "fonts/fonts.css").exists():
        s = re.sub(r'[ \t]*<link rel="preconnect" href="https://fonts\.g[^>]*>\n', "", s)
    if (RAIZ / "fonts/fonts.css").exists():
        s = re.sub(r'<link href="https://fonts\.googleapis\.com/css2[^>]*>', lambda _: FONTES, s)
    gravar(p, s)


# ---------- podcasts ----------
PLAY = ('<svg class="pp-i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'
        '<svg class="pp-i-pausa" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>')


def player(ep):
    """Player do site; sem JavaScript fica o <audio controls> nativo (script.js troca)."""
    mp3 = f'/podcast/audio/{ep["artigo"]}.mp3'
    return (f'<div class="podcast-player" data-pagefind-ignore>'
            f'<button class="pp-play" type="button" aria-label="Ouvir o episódio" hidden>{PLAY}</button>'
            f'<div class="pp-corpo"><p class="pp-titulo">{h(ep["titulo"])}</p><p class="pp-meta">Podcast · {h(ep["duracao"])}</p>'
            f'<audio controls preload="metadata" src="{mp3}"><a href="{mp3}">Baixar o áudio</a></audio>'
            f'<div class="pp-barra" hidden><input type="range" min="0" max="1000" value="0" step="1" aria-label="Posição no episódio">'
            f'<span class="pp-tempo">0:00</span><button class="pp-vel" type="button" aria-label="Velocidade">1x</button></div></div>'
            + (f'<blockquote class="pp-trecho"><p>“{h(ep["trecho"])}”</p></blockquote>' if ep.get("trecho")  # trecho falado no episódio
               else f'<p class="pp-aviso">{h(CFG["podcast_aviso"])}</p>') + '</div>')


def capa(slug):
    """Imagem de capa do artigo (o nome do arquivo nem sempre é o slug)."""
    m = re.search(r'class="article-feature-image"><img src="(?:\.\./)*(?:/blog/)?assets/([^"]+)"', ler(RAIZ / f"blog/{slug}/index.html"))
    return f"/blog/assets/{m.group(1) if m else slug + '.webp'}"


def podcasts():
    home = RAIZ / "index.html"
    bloco = ""
    if PODCASTS:
        ep = PODCASTS[0]
        bloco = ('<section id="podcast" class="home-podcast" aria-labelledby="podcast-titulo"><div class="container"><div class="home-podcast-grid">'
                 f'<a class="home-podcast-foto" href="/blog/{ep["artigo"]}/"><img src="{capa(ep["artigo"])}" alt="" width="1600" height="1060" loading="lazy" decoding="async"></a>'
                 '<div class="home-podcast-texto"><h2 id="podcast-titulo">Ouça os artigos da Dra. Fernanda.</h2>'
                 '<p class="home-podcast-sub">Conversas sobre a saúde do seu pet para ouvir no passeio, no carro ou em casa.</p>'
                 + player(ep) +
                 f'<p class="home-podcast-links"><a href="/podcast/">Todos os episódios <span aria-hidden="true">→</span></a><a href="/blog/{ep["artigo"]}/">Ler o artigo</a></p>'
                 '</div></div></div></section>')
    gravar(home, trocar_bloco(ler(home), "podcast-home", bloco))

    pagina_pod = RAIZ / "podcast/index.html"
    eps = "".join(f'<article class="podcast-ep"><a class="podcast-ep-foto" href="/blog/{e["artigo"]}/"><img src="{capa(e["artigo"])}" alt="" width="1600" height="1060" loading="lazy" decoding="async"></a>'
                  f'<div><p class="podcast-ep-data"><time datetime="{e["data"]}">{data_br(e["data"])}</time></p><h2>{h(e["titulo"])}</h2>'
                  f'{player(e)}<a class="article-card-link" href="/blog/{e["artigo"]}/">Ler o artigo <span aria-hidden="true">→</span></a></div></article>'
                  for e in PODCASTS)
    gravar(pagina_pod, trocar_bloco(ler(pagina_pod), "episodios", f'<div class="podcast-lista">{eps}</div>'))


# ---------- artigos ----------
def autor_ld():
    return {"@type": "Person", "name": AUT["nome"], "jobTitle": AUT["funcao"], "identifier": AUT["registro"],
            "url": CFG["dominio"] + AUT["pagina"], "sameAs": AUT["sameAs"]}


def byline(pub, mod):
    datas = f'Publicado em <time datetime="{pub}">{data_br(pub)}</time>'
    if mod != pub:
        datas += f' · Atualizado em <time datetime="{mod}">{data_br(mod)}</time>'
    quem = CFG["byline_html"].format(nome=h(AUT["nome"]), registro=h(AUT["registro"]), pagina=AUT["pagina"])
    return f'<p class="article-byline" data-pagefind-ignore><span>{quem}</span><span class="article-datas">{datas}</span></p>'


CAIXA = (f'<aside class="article-author" data-pagefind-ignore><img src="{AUT["foto"]}" alt="{h(AUT["nome"])}" '
         f'width="84" height="84" loading="lazy" decoding="async"><div>'
         f'<p class="article-author-titulo">{h(AUT["caixa_titulo"])}</p><p><strong>{h(AUT["nome"])}</strong> · {h(AUT["registro"])}</p>'
         f'<p>{h(AUT["resumo"])}</p><a href="{AUT["pagina"]}">{h(AUT["caixa_link"])}</a></div></aside>')


def artigo(p):
    s, slug = ler(p), p.parent.name
    m = re.search(r'<div class="article-meta">(?:<span>|<a class="article-tema"[^>]*>)(.*?)</(?:span|a)>', s)
    nome = html.unescape(m.group(1)) if m else ""
    if nome not in TEMAS:
        sys.exit(f"ERRO {slug}: o primeiro item de article-meta deve ser um tema de scripts/site.json "
                 f"({' | '.join(TEMAS)}), veio {nome!r}")
    tema = (f'<a class="article-tema" href="/blog/?tema={TEMAS[nome]}" data-pagefind-filter="Tema">{h(nome)}</a>')
    s = re.sub(r'(<div class="article-meta">)(?:<span>.*?</span>|<a class="article-tema".*?</a>)', lambda x: x.group(1) + tema, s, count=1)

    # schema Article: datePublished obrigatório, autor com url e sameAs
    def ld(x):
        d = json.loads(x.group(2))
        if d.get("@type") != "Article":
            return x.group(0)
        mod = d.get("dateModified") or str(date.today())
        novo = {}
        for k, v in d.items():
            if k == "dateModified":
                novo["datePublished"] = d.get("datePublished") or mod
            if k not in ("datePublished", "author"):
                novo[k] = v
            if k == "author":
                novo["author"] = autor_ld()
        novo.setdefault("datePublished", mod)
        return x.group(1) + json.dumps(novo, ensure_ascii=False) + x.group(3)
    s = re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', ld, s, flags=re.S)
    pub, mod = (re.search(f'"{k}": "([0-9-]+)"', s).group(1) for k in ("datePublished", "dateModified"))

    s = re.sub(r"<!--podcast-->.*?<!--/podcast-->", "", s, flags=re.S)
    if slug in POD:  # logo abaixo da imagem de capa
        s = s.replace("</figure>", f"</figure><!--podcast-->{player(POD[slug])}<!--/podcast-->", 1)

    by = byline(pub, mod)
    s = re.sub(r'<p class="article-byline".*?</p>', lambda _: by, s, count=1, flags=re.S) if 'class="article-byline"' in s \
        else s.replace("</h1>", "</h1>" + by, 1)
    s = re.sub(r'<aside class="article-author".*?</aside>', lambda _: CAIXA, s, count=1, flags=re.S) if 'class="article-author"' in s \
        else s.replace("</article>", CAIXA + "</article>", 1)

    # Pagefind: indexa só o artigo; ignora o que não ajuda em trecho de busca
    s = s.replace('<article class="article-shell">', '<article class="article-shell" data-pagefind-body>', 1)
    for velho, novo in (('<nav class="article-toc"', '<nav class="article-toc" data-pagefind-ignore'),
                        ('<section class="article-related"', '<section class="article-related" data-pagefind-ignore'),
                        ):
        if novo not in s:
            s = s.replace(velho, novo, 1)
    s = s.replace(' data-pagefind-meta="image[src]"', "")
    meta = f'<meta data-pagefind-meta="image[content]" content="/blog/assets/{slug}.webp">'
    if meta not in s:
        s = s.replace("data-pagefind-body>", "data-pagefind-body>" + meta, 1)
    gravar(p, s)
    return slug, nome


# ---------- blog e home ----------
def chips(total, contagem):
    itens = [f'<a class="tema-chip" href="/blog/" data-tema="" aria-current="true">Todos <span>{total}</span></a>']
    itens += [f'<a class="tema-chip" href="/blog/?tema={t["slug"]}" data-tema="{t["slug"]}">{h(t["nome"])} <span>{contagem.get(t["slug"], 0)}</span></a>'
              for t in CFG["temas"] if contagem.get(t["slug"])]
    return '<nav class="tema-chips" aria-label="Filtrar por tema">' + "".join(itens) + "</nav>"


def blog_e_home(temas_por_slug):
    contagem = {}
    for nome in temas_por_slug.values():
        contagem[TEMAS[nome]] = contagem.get(TEMAS[nome], 0) + 1
    total = len(temas_por_slug)

    indice = RAIZ / "blog/index.html"
    t = ler(indice)

    def card(x):
        slug = re.search(r'href="([a-z0-9-]+)/"', x.group(0)).group(1)
        nome = temas_por_slug[slug]
        c = re.sub(r'<article class="article-card"[^>]*>', f'<article class="article-card" data-tema="{TEMAS[nome]}">', x.group(0), count=1)
        return re.sub(r'(<p class="article-kicker">).*?(</p>)', lambda y: y.group(1) + h(nome) + y.group(2), c, count=1)
    t = re.sub(r'<article class="article-card".*?</article>', card, t, flags=re.S)
    cartoes = {re.search(r'href="([a-z0-9-]+)/"', c).group(1): c for c in re.findall(r'<article class="article-card".*?</article>', t, re.S)}

    t = trocar_bloco(t, "chips", chips(total, contagem))
    destaques = "".join(cartoes[s] for s in CFG["comece_por_aqui"])
    t = trocar_bloco(t, "destaques", f'<section class="blog-destaques" aria-labelledby="comece"><p class="blog-section-label" id="comece">Comece por aqui</p>'
                                     f'<div class="article-grid article-grid--3">{destaques}</div></section>')
    gravar(indice, t)

    recentes = list(cartoes.values())[:3]
    para_home = "".join(re.sub(r'(src|href)="(assets/|[a-z0-9-]+/")', r'\1="blog/\2', c) for c in recentes)
    home = RAIZ / "index.html"
    s = ler(home)
    bloco = ('<section id="artigos" class="home-artigos" aria-label="Artigos recentes"><div class="container">'
             '<div class="blog-intro"><div><p class="blog-section-label">' + h(CFG["home"]["rotulo"]) + '</p>'
             '<h2>' + h(CFG["home"]["titulo"]) + '</h2></div><p>' + h(CFG["home"]["texto"]) + '</p></div>'
             + chips(total, contagem).replace('aria-current="true"', "")
             + f'<div class="article-grid article-grid--3">{para_home}</div>'
             '<p class="home-artigos-link"><a class="btn-secundario" href="/blog/">Ver todos os artigos</a></p></div></section>')
    gravar(home, trocar_bloco(s, "artigos-home", bloco))


# ---------- raças (Deu Match!) ----------
def racas():
    """As raças de racas/racas.json em HTML simples no fim de /racas/ (os cartões são montados por JavaScript; a busca lê este bloco)."""
    p = RAIZ / "racas/index.html"
    if not p.exists():
        return
    d = json.loads(ler(RAIZ / "racas/racas.json"))
    bloco = "".join(
        f'\n      <h3>{h(r["nome"])}</h3>\n      <p>{h(" · ".join([d["especies"][r["especie"]], r["porte"], r["pelo"]]))}. {h(r["temperamento"])}</p>\n      <dl>'
        + "".join(f'<dt>{h(n)}</dt><dd>{h(r["fatos"][k])}</dd>' for k, n in d["fatos"]) + "</dl>"
        for r in d["racas"])
    gravar(p, trocar_bloco(ler(p), "racas-lista", bloco + "\n      "))


def main():
    for p in paginas_publicas():
        pagina(p)
    racas()
    temas = dict(artigo(p) for p in sorted((RAIZ / "blog").glob("*/index.html")))
    blog_e_home(temas)
    podcasts()
    print(f"Sincronizado: {len(temas)} artigos.")


if __name__ == "__main__":
    main()
