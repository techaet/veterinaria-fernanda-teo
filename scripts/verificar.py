#!/usr/bin/env python3
"""Verifica o site antes do deploy. Uso: python3 scripts/verificar.py
Sai com código 1 se houver erro (o deploy no GitHub Actions para)."""
import html, json, re, sys
from urllib.parse import unquote, urldefrag
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sincronizar as sync
DOMINIO = "https://www.fernandateo.vet.br"
CRMV = "CRMV/SC 5669"
WHATS = "5548999690448"
BAIRROS = ["Campeche", "Morro das Pedras", "Rio Tavares", "Lagoa da Conceição"]
# Textos de status editorial que já vazaram para o HTML público (ver regras-compliance.md §3)
VAZAMENTOS = re.compile(r"revisão obrigatória|pendente de aprovação|rascunho|aguardando aprovação|antes da publicação|antes de publicar", re.I)
MAX_IMG_KB = 400

erros = []

def erro(arquivo, msg):
    erros.append(f"{arquivo.relative_to(RAIZ)}: {msg}")

def texto_visivel(s):
    s = re.sub(r"<script.*?</script>|<style.*?</style>", " ", s, flags=re.S)
    return html.unescape(re.sub(r"<[^>]+>", " ", s))

paginas = [p for p in RAIZ.glob("**/*.html")
           if not any(x in p.relative_to(RAIZ).parts for x in ("incorporacao-agenda-vet", ".git", ".claude", "node_modules", "pagefind", "scripts"))
           and not p.name.startswith("google")]
artigos = sorted(RAIZ.glob("blog/*/index.html"))
sitemap = (RAIZ / "sitemap.xml").read_text(encoding="utf-8")
feed = (RAIZ / "blog/feed.xml").read_text(encoding="utf-8")
indice_blog = (RAIZ / "blog/index.html").read_text(encoding="utf-8")

def destino(p, href):
    """Arquivo local a que um href interno aponta (None se externo/ignorado)."""
    href = urldefrag(unquote(href.strip()))[0]
    if not href or re.match(r"(?:[a-z][a-z0-9+.-]*:|//)", href, re.I):
        return None
    if href.startswith("/pagefind/"):  # índice de busca: gerado no deploy, não está no repositório
        return None
    alvo = (RAIZ / href.split("?")[0].lstrip("/")) if href.startswith("/") else (p.parent / href.split("?")[0])
    return alvo / "index.html" if alvo.is_dir() else alvo

def ancoras(arquivo):
    return set(re.findall(r'\sid=["\']([^"\']+)', arquivo.read_text(encoding="utf-8")))

linkadas = set()
for p in paginas:
    s = p.read_text(encoding="utf-8")
    for href in re.findall(r'<a\s[^>]*?href=["\']([^"\']+)', s):
        if (d := destino(p, href)) and d.suffix == ".html" and d.exists():
            linkadas.add(d.resolve())
for p in paginas:
    s = p.read_text(encoding="utf-8")
    visivel = texto_visivel(s)
    if m := VAZAMENTOS.search(visivel):
        erro(p, f'texto de status editorial visível: "{m.group(0)}"')
    if sync.NAV not in s and str(p.relative_to(RAIZ)) not in sync.CFG.get("sem_menu", []):
        erro(p, "sem o menu padrão (ou desatualizado) — rode python3 scripts/sincronizar.py")
    if sync.versionar_css(p, s) != s:
        erro(p, "?v= dos CSS/JS desatualizado — rode python3 scripts/sincronizar.py")
    rel = p.relative_to(RAIZ).as_posix()
    url_pag = DOMINIO + "/" + re.sub(r"index\.html$", "", rel)
    if re.search(r'<meta[^>]+name=["\']robots["\'][^>]*noindex', s, re.I) and f"<loc>{url_pag}</loc>" in sitemap:
        erro(p, "tem noindex mas está no sitemap.xml")
    if rel not in ("404.html",) and f"<loc>{url_pag}</loc>" not in sitemap and not re.search(r"noindex", s, re.I):
        erro(p, "página pública fora do sitemap.xml (ou adicione noindex se for privada)")
    sem_scripts = re.sub(r"<script.*?</script>|<style.*?</style>", "", s, flags=re.S)
    if len(re.findall(r"<h1[\s>]", sem_scripts)) != 1:
        erro(p, f"deve ter exatamente 1 <h1> (tem {len(re.findall(r'<h1[\s>]', sem_scripts))})")
    nivel = 1  # o 1º heading tem de ser h1; depois nenhum pode pular nível
    for n in map(int, re.findall(r"<h([1-6])[\s>]", sem_scripts)):
        if n > nivel + 1:
            erro(p, f"heading pula nível: h{nivel} → h{n}")
            break
        nivel = n
    for tag in re.findall(r"<img\b[^>]*>", sem_scripts):
        if not re.search(r"\salt=", tag):
            erro(p, f"<img> sem alt: {tag[:80]}")
    for src in re.findall(r'<img\s[^>]*?src=["\']([^"\']+)', sem_scripts):
        if (d := destino(p, src)) is not None and not d.exists():
            erro(p, f"imagem quebrada: {src}")
    for href in re.findall(r'<(?:a|link)\s[^>]*?href=["\']([^"\']+)', sem_scripts):
        if (d := destino(p, href)) is None:
            continue
        if not d.exists():
            erro(p, f"link interno quebrado: {href}")
        elif "#" in href and d.suffix == ".html" and urldefrag(href)[1] not in ancoras(d):
            erro(p, f"âncora inexistente: {href}")
    if "CRMV" in s and CRMV not in s:
        erro(p, f"CRMV fora do padrão (esperado {CRMV})")
    for num in re.findall(r"wa\.me/(\d+)", s):
        if num != WHATS:
            erro(p, f"link de WhatsApp com número diferente: {num}")
    # Lista de bairros: se cita um bairro do sul da ilha junto com outro, cita os quatro
    citados = [b for b in BAIRROS if b in visivel]
    if 1 < len(citados) < len(BAIRROS):
        erro(p, f"lista de bairros incompleta: {', '.join(citados)}")
    for bloco in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        try:
            dados = json.loads(bloco)
        except json.JSONDecodeError as e:
            erro(p, f"JSON-LD inválido: {e}")
            continue
        if dados.get("@type") == "FAQPage":
            for q in dados["mainEntity"]:
                for t in (q["name"], q["acceptedAnswer"]["text"]):
                    if " ".join(t.split()) not in " ".join(visivel.split()):
                        erro(p, f'FAQ do schema não bate com o texto visível: "{t[:60]}…"')

for a in artigos:
    s = a.read_text(encoding="utf-8")
    slug = a.parent.name
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
        erro(a, f"slug fora do padrão (minúsculas, sem acento, hífens): {slug}")
    if a.resolve() not in linkadas:
        erro(a, "artigo órfão: nenhuma página linka para ele")
    url = f"{DOMINIO}/blog/{slug}/"
    if 'class="article-safety"' not in s:
        erro(a, "falta o aviso aside.article-safety")
    if f'href="{url}"' not in s:
        erro(a, f"canonical ausente ou diferente de {url}")
    for classe, o_que in (("article-tema", "tema (1º item de article-meta deve ser um tema de scripts/site.json)"),
                          ("article-byline", "byline (rode scripts/sincronizar.py)"),
                          ("article-author", "caixa da autora (rode scripts/sincronizar.py)")):
        if f'class="{classe}"' not in s:
            erro(a, f"falta {o_que}")
    if '"datePublished"' not in s:
        erro(a, "schema Article sem datePublished")
    if f"<loc>{url}</loc>" not in sitemap:
        erro(a, "artigo não está no sitemap.xml")
    if f"<link>{url}</link>" not in feed:
        erro(a, "artigo não está no blog/feed.xml")
    if f'href="{slug}/"' not in indice_blog:
        erro(a, "artigo sem card em blog/index.html")

home = (RAIZ / "index.html").read_text(encoding="utf-8")
if home.count('class="instagram-media"') != 2:
    erro(RAIZ / "index.html", "a seção do Instagram deve ter exatamente 2 posts (rode scripts/instagram.py)")

for ep in sync.PODCASTS:
    if not (RAIZ / f"podcast/audio/{ep['artigo']}.mp3").exists():
        erro(RAIZ / "scripts/site.json", f"podcast sem áudio: podcast/audio/{ep['artigo']}.mp3")
    if not (RAIZ / f"blog/{ep['artigo']}/index.html").exists():
        erro(RAIZ / "scripts/site.json", f"podcast de artigo inexistente: {ep['artigo']}")

autora = RAIZ / sync.AUT["pagina"].strip("/") / "index.html"
if not autora.exists():
    erro(autora, "página da autora não existe")
elif f'<loc>{DOMINIO}{sync.AUT["pagina"]}</loc>' not in sitemap:
    erro(autora, "página da autora não está no sitemap.xml")

for img in list(RAIZ.glob("images/**/*")) + list(RAIZ.glob("blog/assets/*")):
    if img.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp") and img.stat().st_size > MAX_IMG_KB * 1024:
        erro(img, f"imagem com {img.stat().st_size // 1024} KB (máx. {MAX_IMG_KB} KB) — converta com cwebp -q 80 -resize 1600 0")

# Raças (Deu Match!): toda raça com os campos obrigatórios, todo cartão com raça e frase, toda figurinha no disco
arq_racas = RAIZ / "racas/racas.json"
if arq_racas.exists():
    dm = json.loads(arq_racas.read_text(encoding="utf-8"))
    ids = {r.get("id") for r in dm["racas"]}
    for r in dm["racas"]:
        for campo in ("id", "nome", "especie", "porte", "pelo", "temperamento"):
            if not r.get(campo):
                erro(arq_racas, f'raça {r.get("id")}: falta "{campo}"')
        if r.get("especie") not in dm["especies"]:
            erro(arq_racas, f'raça {r.get("id")}: espécie desconhecida "{r.get("especie")}"')
        for k, _ in dm["fatos"]:
            if not r.get("fatos", {}).get(k):
                erro(arq_racas, f'raça {r.get("id")}: falta o fato "{k}"')
        if (a := r.get("artigo")) and not (RAIZ / a["url"].strip("/") / "index.html").exists():
            erro(arq_racas, f'raça {r.get("id")}: artigo inexistente {a["url"]}')
        fotos = [f for c in dm["cartoes"] if c.get("raca") == r.get("id") for f in c.get("midia", []) if f.endswith(".webp")]
        if not fotos:
            erro(arq_racas, f'raça {r.get("id")}: nenhum cartão com foto')
    for c in dm["cartoes"]:
        if c.get("raca") not in ids:
            erro(arq_racas, f'cartão {c.get("id")}: raça desconhecida "{c.get("raca")}"')
        if not c.get("frase") or not c.get("midia"):
            erro(arq_racas, f'cartão {c.get("id")}: falta frase ou figurinha')
        for f in c.get("midia", []):
            for alvo in [f] + ([f.replace(".mp4", ".webp")] if f.endswith(".mp4") else []):  # vídeo tem capa .webp de mesmo nome
                if not (RAIZ / "images/racas" / alvo).exists():
                    erro(arq_racas, f'cartão {c.get("id")}: arquivo ausente images/racas/{alvo}')
    for mp4 in RAIZ.glob("images/racas/*.mp4"):
        if mp4.stat().st_size > 1500 * 1024:
            erro(mp4, f"vídeo com {mp4.stat().st_size // 1024} KB (máx. 1500 KB)")

if erros:
    print(f"✗ {len(erros)} problema(s):")
    print("\n".join(f"  - {e}" for e in erros))
    sys.exit(1)
print(f"✓ {len(paginas)} páginas e {len(artigos)} artigos verificados, nenhum problema.")
