(function () {
  'use strict';
  /* o cano enche até ao meio do ecrã */
  var cano = document.getElementById('cano'), pontos = [].slice.call(cano.children), pedido = false;
  var parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function encher() {
    pedido = false;
    var r = cano.getBoundingClientRect(), ate = innerHeight * 0.62;
    var x = parado ? 1 : Math.max(0, Math.min(1, (ate - r.top) / r.height));
    cano.style.setProperty('--cheio', x);
    pontos.forEach(function (li) { li.classList.toggle('chegou', parado || li.getBoundingClientRect().top < ate); });
  }
  addEventListener('scroll', function () { if (!pedido) { pedido = true; requestAnimationFrame(encher); } }, { passive: true });
  addEventListener('resize', encher); encher();

  /* menus do painel */
  var TEXTO = {
    painel: 'Mostra a água a passar pela instalação, os setores a regar, o caudal, a pressão e o pH. É só para ver: nada aqui muda a rega por engano.',
    manual: 'Liga e desliga cada válvula, bomba e filtro, um a um, com o esquema à vista. Pode também regar uma só vez e o sistema volta sozinho ao automático.',
    configuracoes: 'Aqui se monta a instalação: setores, bombas, filtros, depósitos, sensores e os limites de cada alarme. Este menu só aparece com a senha de administrador.',
    programacao: 'Setores em sequência ou em simultâneo, nos dias e à hora que escolher. Também rega por pulsos, com pausas entre regas. Se chover, suspenda um programa por umas horas.',
    fertirrega: 'Os depósitos de adubo enchem e esvaziam pelas boias. O agitador liga antes da injeção. Vários depósitos podem ser usados ao mesmo tempo ou um a seguir ao outro.',
    alarmes: 'Cada alarme diz o que aconteceu, onde e a causa provável. Fica na lista até alguém o dar como resolvido, e um setor bloqueado não rega até lá.',
    historico: 'Tempo de rega e água gasta por dia e por setor, com o pH e a condutividade médios. Mais abaixo está o registo do que ligou, desligou e falhou.'
  };
  var abas = [].slice.call(document.querySelectorAll('.menus button')), img = document.getElementById('vista-img');
  function abrir(b) {
    abas.forEach(function (x) { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1; });
    document.getElementById('vista').setAttribute('aria-labelledby', b.id);
    document.getElementById('vista-txt').textContent = TEXTO[b.dataset.img];
    img.srcset = 'imagens/' + b.dataset.img + '-p.webp 800w, imagens/' + b.dataset.img + '.webp 1600w'; img.src = 'imagens/' + b.dataset.img + '.webp'; img.alt = b.dataset.alt;
  }
  abas.forEach(function (b, i) {
    b.onclick = function () { abrir(b); };
    b.onkeydown = function (e) { var d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { var n = abas[(i + d + abas.length) % abas.length]; abrir(n); n.focus(); } };
  });
})();
