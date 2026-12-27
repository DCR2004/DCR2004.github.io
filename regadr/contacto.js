/* Formulário de contacto. Só aparece quando está pronto a receber pedidos (contacto.config.js). */
(function () {
  'use strict';
  var onde = window.REGADR_CONTACTO && REGADR_CONTACTO.endereco, f = document.getElementById('form-contacto');
  if (!onde || !f) return;
  /* resumo feito em planear.html */
  try { var pl = JSON.parse(sessionStorage.getItem('regadr-plano')); if (pl) { f.mensagem.value = pl.t + '\n\n'; f.setores.value = pl.s; sessionStorage.removeItem('regadr-plano'); } } catch (e) {}
  if (location.hash === '#contacto') REGADR_CONTACTO.pronto(function () { document.getElementById('contacto').scrollIntoView(); });
  var aberto = Date.now(), aviso = document.getElementById('c-aviso'), bt = f.querySelector('button[type=submit]');
  function dizer(t, classe) { aviso.textContent = t; aviso.className = classe || ''; }
  function erro(c, t) { var e = document.getElementById(c.id + '-erro'); c.setAttribute('aria-invalid', t ? 'true' : 'false'); e.textContent = t || ''; return !t; }
  function validar() {
    var ok = [[f.nome, f.nome.value.trim() ? '' : 'Escreva o seu nome.'],
      [f.email, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim()) ? '' : 'Escreva um e-mail completo, por exemplo ana@exemplo.pt.'],
      [f.mensagem, f.mensagem.value.trim().length >= 10 ? '' : 'Diga em poucas palavras o que pretende.']]
      .map(function (x) { return erro(x[0], x[1]) ? null : x[0]; }).filter(Boolean);
    if (ok[0]) ok[0].focus();
    return !ok.length;
  }
  f.noValidate = true;
  f.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    if (!validar()) return;
    var d = {}; new FormData(f).forEach(function (v, k) { d[k] = String(v).trim(); });
    d.demora = Date.now() - aberto;
    bt.disabled = true; dizer('A enviar…');
    try {
      var r = await fetch(onde, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      var j = await r.json().catch(function () { return {}; });
      if (r.ok && j.ok) { f.reset(); dizer('Pedido enviado. Respondemos para o e-mail que indicou.', 'bom'); }
      else dizer(j.erro || 'Não foi possível enviar o pedido. O que escreveu continua aqui: tente de novo daqui a pouco.', 'mau');
    } catch (e) { dizer('Sem ligação. O que escreveu continua aqui: verifique a internet e tente de novo.', 'mau'); }
    bt.disabled = false;
  });
})();
