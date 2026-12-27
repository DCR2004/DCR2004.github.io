/* Comum a todas as páginas: menu no telemóvel e ligações ao formulário (só com ele ativo) */
(function () {
  'use strict';
  var b = document.querySelector('.menu'), n = document.getElementById('nav');
  if (b && n) {
    var por = function (x) { n.classList.toggle('aberto', x); b.setAttribute('aria-expanded', x); };
    b.onclick = function () { por(b.getAttribute('aria-expanded') !== 'true'); };
    n.addEventListener('click', function (e) { if (e.target.closest('a')) por(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && n.classList.contains('aberto')) { por(false); b.focus(); } });
  }
  if (window.REGADR_CONTACTO) REGADR_CONTACTO.pronto(function () { document.querySelectorAll('[data-contacto]').forEach(function (x) { x.hidden = false; }); });
})();
