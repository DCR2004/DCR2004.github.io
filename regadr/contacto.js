/* Formulário de contacto. Só aparece quando está pronto a receber pedidos (contacto.config.js). */
(function () {
  'use strict';
  var onde = window.REGADR_CONTACTO && REGADR_CONTACTO.endereco, f = document.getElementById('form-contacto');
  if (!onde || !f) return;
  var $ = function (i) { return document.getElementById(i); }, aberto = Date.now(), aviso = $('c-aviso'), bt = f.querySelector('button[type=submit]'), caixa = $('c-instalacao'), MAX_LOCAIS = 12;
  var NUMEROS = ['origem', 'depositos', 'rega', 'setores', 'mestres', 'filtros', 'adubos', 'caudal', 'pressao', 'nivel', 'consumo', 'ph', 'ce', 'pressostato'];
  var DE_SENSOR = NUMEROS.slice(7), ESCOLHAS = ['bombas_tipo', 'bombas_potencia', 'quadro', 'valvulas_tipo', 'programador', 'sensores_tem'], SIM = ['limpeza', 'agitador', 'acido'];
  var orcamento = function () { return f.assunto.value === 'Orçamento'; }, sensores = function () { return f.querySelector('[name=sensores]:checked').value; };

  /* ---------- locais: o primeiro é a casa de rega, de onde se contam as distâncias ---------- */
  function juntarLocal(d) {
    var k = $('c-locais').children.length + 1, el = document.createElement('div'), id = 'c-l' + Date.now().toString(36) + k;
    el.className = 'local'; el.setAttribute('role', 'group');
    el.innerHTML = '<div class="campo"><label for="' + id + 'n">Local</label><input type="text" id="' + id + 'n" data-l="nome" maxlength="60" placeholder="Por exemplo: caixa da vinha"></div>' +
      '<div class="quanto"><label for="' + id + 'b">Bombas neste local</label><input type="text" inputmode="numeric" autocomplete="off" id="' + id + 'b" data-l="bombas" maxlength="2"></div>' +
      '<div class="quanto"><label for="' + id + 'v">Válvulas neste local</label><small>De setor e mestre</small><input type="text" inputmode="numeric" autocomplete="off" id="' + id + 'v" data-l="valvulas" maxlength="2"></div>' +
      '<div class="quanto"><label for="' + id + 'd">Distância à casa de rega, em metros</label><input type="text" inputmode="numeric" autocomplete="off" id="' + id + 'd" data-l="distancia" maxlength="5"></div>' +
      '<div class="campo"><label for="' + id + 'e">Tem eletricidade?</label><select id="' + id + 'e" data-l="luz"><option value="">Não sei</option><option value="sim">Sim</option><option value="nao">Não</option></select></div>' +
      '<button type="button" class="tirar"></button>';
    Object.keys(d || {}).forEach(function (c) { el.querySelector('[data-l=' + c + ']').value = d[c]; });
    el.querySelector('.tirar').onclick = function () { var ant = el.previousElementSibling; el.remove(); arrumarLocais(); ant.querySelector('input').focus(); };
    $('c-locais').appendChild(el); arrumarLocais(); return el;
  }
  function arrumarLocais() {
    var ls = [].slice.call($('c-locais').children);
    ls.forEach(function (l, k) { l.setAttribute('aria-label', 'Local ' + (k + 1)); l.querySelector('label').textContent = 'Local ' + (k + 1); l.querySelector('.tirar').hidden = l.querySelector('[data-l=distancia]').parentNode.hidden = !k; l.querySelector('.tirar').textContent = 'Tirar o local ' + (k + 1); });
    $('c-mais-local').hidden = ls.length >= MAX_LOCAIS;
  }
  function comecarLocais() { $('c-locais').textContent = ''; juntarLocal({ nome: 'Casa de rega', distancia: '0' }); }
  $('c-mais-local').onclick = function () { juntarLocal().querySelector('input').focus(); };
  comecarLocais();

  /* ---------- o que aparece ---------- */
  function mostrar() {
    var o = orcamento();
    document.querySelectorAll('[data-so]').forEach(function (x) { x.hidden = (x.dataset.so === 'orcamento') !== o; });
    $('c-quais').hidden = sensores() !== 'sim';
    $('c-mensagem-rot').textContent = o ? 'Mais alguma coisa? (opcional)' : 'Mensagem';
    f.mensagem.required = !o; f.setores.required = o;
    var fert = +f.adubos.value > 0; f.agitador.disabled = !fert; f.limpeza.disabled = !(+f.filtros.value > 0);
  }
  f.addEventListener('change', mostrar);
  f.addEventListener('input', function (e) { if (e.target.inputMode === 'numeric') { var v = e.target.value.replace(/\D/g, ''); if (v !== e.target.value) e.target.value = v; if (e.target.maxLength === 2 && +v > 50) e.target.value = '50'; mostrar(); } });

  /* ---------- números vindos de planear.html ---------- */
  try {
    var pl = JSON.parse(sessionStorage.getItem('regadr-plano'));
    if (pl && pl.d) {
      sessionStorage.removeItem('regadr-plano');
      NUMEROS.forEach(function (k) { if (pl.d[k]) f[k].value = pl.d[k]; });
      SIM.forEach(function (k) { f[k].checked = !!pl.d[k]; });
      f.querySelector('[name=sensores][value=' + (DE_SENSOR.some(function (k) { return pl.d[k]; }) ? 'sim' : 'nao') + ']').checked = true;
      $('c-plano').hidden = false;
    }
  } catch (e) {}
  mostrar();
  if (location.hash === '#contacto') REGADR_CONTACTO.pronto(function () { $('contacto').scrollIntoView(); });

  function dizer(t, classe) { aviso.textContent = t; aviso.className = classe || ''; }
  function erro(c, t) { var e = $(c.id + '-erro'); c.setAttribute('aria-invalid', t ? 'true' : 'false'); e.textContent = t || ''; return !t; }
  function validar() {
    var o = orcamento();
    var ok = [[f.nome, f.nome.value.trim() ? '' : 'Escreva o seu nome.'],
      [f.email, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim()) ? '' : 'Escreva um e-mail completo, por exemplo ana@exemplo.pt.'],
      [f.setores, !o || +f.setores.value > 0 ? '' : 'Diga quantos setores tem ou quer ter.'],
      [f.mensagem, o || f.mensagem.value.trim().length >= 10 ? '' : 'Diga em poucas palavras o que pretende.']]
      .map(function (x) { return erro(x[0], x[1]) ? null : x[0]; }).filter(Boolean);
    if (ok[0]) ok[0].focus();
    return !ok.length;
  }
  function instalacao() {
    var d = { sensores: sensores() }, quais = d.sensores === 'sim';
    NUMEROS.forEach(function (k) { if (quais || DE_SENSOR.indexOf(k) < 0) d[k] = f[k].value.trim(); });
    ESCOLHAS.forEach(function (k) { d[k] = f[k].value.trim(); });
    SIM.forEach(function (k) { d[k] = f[k].checked && !f[k].disabled; });
    if (quais) d.sensores_outros = f.sensores_outros.value.trim();
    d.locais = [].map.call($('c-locais').children, function (l) { var x = {}; l.querySelectorAll('[data-l]').forEach(function (c) { x[c.dataset.l] = c.value.trim(); }); return x; });
    /* só o local que já lá estava, por preencher: não conta como resposta */
    if (d.locais.length === 1 && !d.locais[0].bombas && !d.locais[0].valvulas && !d.locais[0].luz) d.locais = [];
    return d;
  }
  f.noValidate = true;
  f.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    if (!validar()) return;
    var d = {}; ['assunto', 'nome', 'email', 'telefone', 'localidade', 'mensagem', 'pagina'].forEach(function (k) { d[k] = f[k].value.trim(); });
    if (orcamento()) d.instalacao = instalacao();
    d.demora = Date.now() - aberto;
    bt.disabled = true; dizer('A enviar…');
    try {
      var r = await fetch(onde, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      var j = await r.json().catch(function () { return {}; });
      if (r.ok && j.ok) { f.reset(); $('c-plano').hidden = true; comecarLocais(); mostrar(); dizer('Pedido enviado. Respondemos para o e-mail que indicou.', 'bom'); }
      else dizer(j.erro || 'Não foi possível enviar o pedido. O que escreveu continua aqui: tente de novo daqui a pouco.', 'mau');
    } catch (e) { dizer('Sem ligação. O que escreveu continua aqui: verifique a internet e tente de novo.', 'mau'); }
    bt.disabled = false;
  });
})();
