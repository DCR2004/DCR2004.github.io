(function () {
  'use strict';
  var p = document.getElementById('procura'), so = document.getElementById('so-auto'), itens = [].slice.call(document.querySelectorAll('.grupo li'));
  var limpo = function (t) { return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  itens.forEach(function (li) { li.texto = limpo(li.closest('section').querySelector('h2').textContent + ' ' + li.querySelector('h3').textContent + ' ' + li.querySelector('p').textContent); });
  function filtrar() {
    var q = limpo(p.value.trim()), n = 0;
    itens.forEach(function (li) { var v = (!q || li.texto.indexOf(q) >= 0) && (!so.checked || li.hasAttribute('data-auto')); li.hidden = !v; if (v) n++; });
    document.querySelectorAll('.grupo').forEach(function (s) { s.hidden = !s.querySelector('li:not([hidden])'); });
    document.getElementById('nada').hidden = n > 0;
    document.getElementById('quantas').textContent = q || so.checked ? n + (n === 1 ? ' função' : ' funções') : '';
  }
  p.oninput = so.onchange = filtrar; filtrar();
  if (window.REGADR_CONTACTO && REGADR_CONTACTO.endereco) document.querySelectorAll('[data-contacto]').forEach(function (x) { x.hidden = false; });
})();
