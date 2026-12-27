// Cria regadr/simulador/painel.html a partir do rega_scada.html verdadeiro.
// Uso: node construir_simulador.js <rega_scada.html> <painel.html de saída>
// O que faz: troca a senha de administrador pela de demonstração, tira a ligação ao servidor
// de comunicação e ao AgroDR, liga o painel à instalação simulada e compacta o código.
const fs = require('fs');
const { minify } = require(process.env.TERSER || 'terser');
const [, , origem, destino] = process.argv;
const SENHA_DEMO = '0000';

(async () => {
  let h = fs.readFileSync(origem, 'utf8');
  const trocar = (de, para, min = 1) => {
    const n = typeof de === 'string' ? h.split(de).length - 1 : (h.match(de) || []).length;
    if (n < min) throw new Error('não encontrado no painel: ' + de);
    h = typeof de === 'string' ? h.split(de).join(para) : h.replace(de, para);
  };
  // senha de administrador das instalações: nunca sai daqui
  const senha = (/const SENHA_MESTRE = '([^']+)'/.exec(h) || [])[1];
  if (!senha) throw new Error('senha de administrador não encontrada');
  trocar(/const SENHA_MESTRE = '[^']+'/g, `const SENHA_MESTRE = '${SENHA_DEMO}'`);
  const versao = (/const VERSAO_PAINEL = '([^']+)'/.exec(h) || [])[1];

  // tipos de letra do próprio site (sem pedidos à Google)
  const letras = [['Space Grotesk', 'space-grotesk', [500, 600, 700]], ['IBM Plex Sans', 'plex-sans', [400, 500, 600]], ['IBM Plex Mono', 'plex-mono', [400, 500, 600]]]
    .map(([f, a, ps]) => ps.map(p => `@font-face{font-family:'${f}';font-weight:${p};font-display:swap;src:url(../fontes/${a}-${p}.woff2) format('woff2')}`).join('')).join('');
  // (desde a versão 2026-12-26.1 as letras vêm dentro do painel; antes eram pedidas à Google)
  trocar(/\/\* LETRAS [\s\S]*?\/\* FIM DAS LETRAS \*\/|@import url\('https:\/\/fonts\.googleapis[^;]*;[^;]*;[^;]*;[^)]*\);|@import url\('https:\/\/fonts\.googleapis[^)]*\);/, letras);

  // sem ligação ao AgroDR
  trocar(/^if\(\/\^https\?:\$\/\.test\(location\.protocol\)[^\n]*carregarLigacaoAgroDR, 5000\);[^\n]*$/m, '');
  // nomes de exemplo do painel (são substituídos pela exploração de demonstração ao abrir)
  [[/Rochas \(?/g, 'Pera '], [/Mina/g, 'Ribeira'], [/'mina'/g, "'ribeira'"], [/Oliveira/g, 'Olival'], [/'oliveira'/g, "'olival'"]].forEach(([a, b]) => { h = h.replace(a, b); });
  h = h.replace(/Pera Encosta (Norte|Sul)\)/g, 'Pera Encosta $1');
  // vocabulário do site: "obstruído" em vez de "entupir"
  h = h.replace(/pode entupir o sistema/g, 'o sistema pode ficar obstruído').replace(/ e entupir o sistema/g, ' e o sistema ficar obstruído').replace(/entupimento/g, 'obstrução');
  // nomes internos da comunicação com o servidor
  const nomes = { scadaCommand: 'q1', scadaUpdate: 'q2', scadaConnectionStatus: 'q3', scadaTagsEmFalta: 'q4', scadaSyncConfigFromServer: 'q5', scadaSyncConfig: 'q6', scadaSyncProgramToServer: 'q7', scadaSyncPrograms: 'q8', listaPontosNecessarios: 'q9' };
  Object.entries(nomes).forEach(([a, b]) => { h = h.replace(new RegExp('\\b' + a + '\\b', 'g'), b); });
  h = h.replace(/rega_dados\.jsp/g, 'bd').replace(/ponte\.jsp/g, 'pt').replace(/rega_dados\.json/g, 'base de dados').replace(/Base de dados \(base de dados\)/g, 'Base de dados');
  h = h.replace(/\(sem ponte ao ScadaBR\)|\(por ligar ao ScadaBR\)/g, '').replace(/ScadaBR/g, 'servidor');

  // ligação à simulação, no fim do código do painel
  const gancho = `
;window.__sim = {
  estado(){
    return {
      vista: (document.querySelector('.view.active')||{}).id || '',
      modo: modoDoSistema(1), aRegar: sectors.filter(s=>s.status==='regando').map(s=>s.n),
      setores: sectors.map(s=>({n:s.n, tag:tagSetor(s)+'_COMANDO', mestres:mestresDoSetor(s).map(id=>tagMestreBase(mestres.find(m=>m.id===id))+'_COMANDO'), aut:s.aut})),
      programas: programs.map(p=>p.nome), aDecorrer: execucoesAtivas.filter(r=>!r.terminada).map(r=>r.nome),
      pausa: !!pausaRega, alarmes: alarms.filter(a=>a.cls==='ativo').length, aLimpar: filtros.some(f=>getFiltroLimpeza(f.id).aLimpar), desbloqueado: unlocked, admin: acessoAdministrador,
      limpezas: filtros.some(f=>getFiltroLimpeza(f.id).aLimpar), pronto: dadosCarregados && scadaConnected
    };
  },
  aut: ()=> mapaAutDasSaidas()
};`;
  const fim = h.lastIndexOf('</script>', h.indexOf('<div id="aviso-guardado"'));
  h = h.slice(0, fim) + gancho + '\n' + h.slice(fim);

  // comentários de HTML e CSS fora; scripts compactados
  const partes = h.split(/(<script>[\s\S]*?<\/script>)/);
  for (let i = 0; i < partes.length; i++) {
    if (partes[i].startsWith('<script>')) {
      const r = await minify(partes[i].slice(8, -9), { compress: { passes: 2, drop_console: ['log'] }, mangle: { toplevel: true }, format: { comments: false } });
      partes[i] = '<script>' + r.code.replace(/<\/script>/gi, '<\\/script>') + '</script>';
    } else {
      partes[i] = partes[i].replace(/<!--[\s\S]*?-->/g, '').replace(/<style>([\s\S]*?)<\/style>/g, (m, c) => '<style>' + c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '\n') + '</style>').replace(/\n\s+/g, '\n');
    }
  }
  h = partes.join('');
  // antes de tudo: o relógio simulado e a base de dados simulada (dados pela página do simulador)
  h = h.replace(/<head>/, `<head><meta name="robots" content="noindex"><script>(function(){var s;try{s=window.parent!==window&&window.parent.RegaSim}catch(e){}if(!s){location.replace('./');throw 0}s.preparar(window)})()</script>`);
  if (/ent[uo]p/i.test(h)) throw new Error('ainda há "entupir" no painel');
  if (h.includes(`'${senha}'`) || h.includes(`"${senha}"`)) throw new Error('a senha de administrador ficou no ficheiro');
  fs.writeFileSync(destino, h);
  console.log(`painel ${versao}: ${(h.length / 1024).toFixed(0)} KB`);
})().catch(e => { console.error(e); process.exit(1); });
