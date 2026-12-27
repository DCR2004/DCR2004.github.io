// Cria as páginas do site com o cabeçalho e o rodapé da página inicial:
//   funcoes.html (de regadr/funcoes.js) e as que estão em ferramentas/paginas/. Acerta também os números e o sitemap.xml.
// Uso: node ferramentas/gerar_funcoes.js   (na raiz do repositório)
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'regadr');
require(path.join(R, 'funcoes.js'));
const G = globalThis.REGADR_FUNCOES, todas = G.flatMap(g => g.f), autos = todas.filter(x => x.auto).length;
const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let ini = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const minus = t => t.replace(/^(?!pH|AgroDR)./, c => c.toLowerCase());
const cartoes = G.map(g => `      <li><h3>${e(g.nome)}</h3><p>${e(g.f.slice(0, 3).map((x, i) => i ? minus(x.nome) : x.nome).join(', '))}, entre outras.</p><a href="funcoes.html#${g.id}" aria-label="Ver as ${g.f.length} funções de ${e(g.nome)}">Ver as ${g.f.length} funções</a></li>`).join('\n');
ini = ini.replace(/(<!-- funcoes -->)[\s\S]*?(<!-- \/funcoes -->)/, `$1\n    <h2>${todas.length} funções, ${autos} delas automáticas</h2>\n    <p class="intro">Tudo o que o RegaDR faz, grupo a grupo. Quase todas abrem diretamente no simulador.</p>\n    <ul class="grupos">\n${cartoes}\n    </ul>\n    <a class="bt" href="funcoes.html">Ver a lista completa</a>\n    $2`);
fs.writeFileSync(path.join(R, 'index.html'), ini);
const topo = ini.slice(ini.indexOf('<header class="topo">'), ini.indexOf('</header>') + 9).replace(/href="#/g, 'href="./#');
const rodape = ini.slice(ini.indexOf('<footer>'), ini.indexOf('</footer>') + 9);
const LETRAS = ['archivo', 'plex-sans-400', 'plex-sans-600'].map(x => `<link rel="preload" href="fontes/${x}.woff2" as="font" type="font/woff2" crossorigin>`).join('\n');
const partilha = (n, t, d) => `<meta property="og:title" content="${t} · RegaDR">\n<meta property="og:description" content="${d}">\n<meta property="og:type" content="website">\n<meta property="og:url" content="https://dcr2004.github.io/regadr/${n}">\n<meta property="og:image" content="https://dcr2004.github.io/regadr/imagens/partilha.jpg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:locale" content="pt_PT">`;
const topoDe = n => topo.replace(`href="${n}"`, `href="${n}" aria-current="page"`);
const corpo = G.map(g => `<section class="grupo" id="${g.id}"><h2>${e(g.nome)}</h2><ul>\n${g.f.map(x => `<li id="${x.id}"${x.auto ? ' data-auto' : ''}><h3>${e(x.nome)}</h3><p>${e(x.d)}</p>${x.auto ? '<span class="auto">Automático</span>' : ''}${x.c ? `<a href="simulador/#${x.id}" aria-label="Ver no simulador: ${e(x.nome)}">Ver no simulador</a>` : '<span class="real">Só na instalação real</span>'}</li>`).join('\n')}\n</ul></section>`).join('\n');
fs.writeFileSync(path.join(R, 'funcoes.html'), `<!DOCTYPE html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Todas as funções e automações · RegaDR</title>
<meta name="description" content="As ${todas.length} funções do RegaDR: programas de rega, fertirrega, pH, filtros, deteção de fugas, proteção das bombas, alarmes e histórico.">
<meta name="theme-color" content="#e9f0ee">
${partilha('funcoes.html', 'Todas as funções e automações', `As ${todas.length} funções do sistema, grupo a grupo, para experimentar no simulador.`)}
<link rel="canonical" href="https://dcr2004.github.io/regadr/funcoes.html">
<link rel="icon" href="icone.svg" type="image/svg+xml">
${LETRAS}
<link rel="stylesheet" href="base.css">
<link rel="stylesheet" href="site.css">
</head>
<body>
<a class="saltar" href="#conteudo">Saltar para o conteúdo</a>
${topoDe('funcoes.html')}
<main id="conteudo" class="larg lista">
<h1>Todas as funções e automações</h1>
<p class="intro">São ${todas.length}, e ${autos} trabalham sozinhas. Escolha uma para a experimentar no simulador.</p>
<div class="filtro"><label for="procura">Procurar</label><input type="search" id="procura" placeholder="filtro, bomba, pH…" autocomplete="off"><label class="so"><input type="checkbox" id="so-auto"> Só as automáticas</label><span id="quantas" role="status"></span></div>
<nav class="indice" aria-label="Grupos de funções">${G.map(g => `<a href="#${g.id}">${e(g.nome)}</a>`).join('')}</nav>
${corpo}
<p id="nada" hidden>Nenhuma função com essa palavra. Experimente outra, por exemplo “fuga” ou “programa”.</p>
</main>
${rodape}
<script src="contacto.config.js"></script>
<script src="comum.js"></script>
<script src="funcoes-pagina.js"></script>
</body>
</html>
`);
// páginas simples
const P = path.join(__dirname, 'paginas'), nomes = fs.readdirSync(P).filter(f => f.endsWith('.html'));
for (const n of nomes) {
  const t = fs.readFileSync(path.join(P, n), 'utf8'), m = k => (new RegExp(`<!-- ${k}: (.*?) -->`).exec(t) || [])[1] || '';
  const no = t.includes('<!-- noindex -->'), corpo = t.replace(/<!--[\s\S]*?-->\n?/g, '');
  const faq = [...corpo.matchAll(/<summary>(.*?)<\/summary><p>(.*?)<\/p>/g)].map(x => ({ '@type': 'Question', name: x[1], acceptedAnswer: { '@type': 'Answer', text: x[2].replace(/<[^>]+>/g, '') } }));
  fs.writeFileSync(path.join(R, n), `<!DOCTYPE html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${m('titulo')} · RegaDR</title>
<meta name="description" content="${m('descricao')}">
<meta name="theme-color" content="#e9f0ee">
${no ? '<meta name="robots" content="noindex">' : `${partilha(n, m('titulo'), m('descricao'))}\n<link rel="canonical" href="https://dcr2004.github.io/regadr/${n}">`}
<link rel="icon" href="icone.svg" type="image/svg+xml">
${LETRAS}
<link rel="stylesheet" href="base.css">
<link rel="stylesheet" href="site.css">
${faq.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq })}</script>\n` : ''}</head>
<body>
<a class="saltar" href="#conteudo">Saltar para o conteúdo</a>
${topoDe(n)}
<main id="conteudo" class="larg lista ${m('classe')}">
${corpo.trim()}
</main>
${rodape}
<script src="contacto.config.js"></script>
<script src="comum.js"></script>
${m('script') ? `<script src="${m('script')}"></script>\n` : ''}</body>
</html>
`);
}
const paginas = ['', 'simulador/', 'funcoes.html', ...nomes.filter(n => !fs.readFileSync(path.join(P, n), 'utf8').includes('<!-- noindex -->')), 'RegaDR_ficha_tecnica.pdf'];
fs.writeFileSync(path.join(R, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paginas.map(p => `  <url><loc>https://dcr2004.github.io/regadr/${p}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(todas.length, 'funções,', autos, 'automáticas');
