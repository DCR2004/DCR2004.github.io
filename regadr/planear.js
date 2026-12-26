/* Estimativa do que o RegaDR comanda, recebe e mede numa instalação */
(function () {
  'use strict';
  var f = document.getElementById('plano'), v = {}, $ = function (i) { return document.getElementById(i); }, texto = '';
  var pl = function (n, um, varios) { return n + ' ' + (n === 1 ? um : varios); };
  f.addEventListener('submit', function (e) { e.preventDefault(); });
  f.querySelectorAll('.num').forEach(function (d) {
    var k = d.dataset.n, min = +(d.dataset.min || 0), max = +d.dataset.max, nome = d.querySelector('span').textContent, c = document.createElement('div'), o = document.createElement('output');
    v[k] = +d.dataset.v; c.className = 'passo'; c.setAttribute('role', 'group'); c.setAttribute('aria-label', nome);
    function bt(s, diz, soma) { var b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.setAttribute('aria-label', diz + ': ' + nome); b.onclick = function () { v[k] = Math.max(min, Math.min(max, v[k] + soma)); o.textContent = v[k]; calcular(); }; return b; }
    o.textContent = v[k]; c.appendChild(bt('−', 'Menos', -1)); c.appendChild(o); c.appendChild(bt('+', 'Mais', 1)); d.appendChild(c);
  });
  f.addEventListener('change', calcular);
  function lista(id, xs) { var u = $(id); u.textContent = ''; xs.forEach(function (x) { var l = document.createElement('li'); l.textContent = x; u.appendChild(l); }); }
  function calcular() {
    var s = {}; f.querySelectorAll('input[type=checkbox]').forEach(function (i) { s[i.name] = i.checked; });
    var fert = v.adubos > 0;
    f.agitador.disabled = f.acido.disabled = !fert && !s.ph; f.agitador.disabled = !fert; f.acido.disabled = !s.ph; f.limpeza.disabled = !v.filtros;
    s.agitador = s.agitador && fert; s.acido = s.acido && s.ph; s.limpeza = s.limpeza && v.filtros > 0;
    var bombas = v.origem + v.rega, fertB = fert ? 1 : 0;
    /* o mesmo que o painel pede: um comando por equipamento, dois por depósito de adubo (encher e esvaziar) */
    var saidas = v.setores + v.mestres + bombas + fertB + (s.limpeza ? v.filtros : 0) + v.adubos * 2 + (s.agitador ? 1 : 0) + (s.acido ? 1 : 0);
    var contactos = (bombas + fertB) * (s.seletor ? 2 : 1) + v.origem + v.depositos + v.adubos * 2 + (s.agitador ? 1 : 0) + (s.acido ? 1 : 0) + (s.pressostato ? 1 : 0);
    var medidas = (s.caudal ? 1 : 0) + (s.pressao ? Math.max(1, v.filtros * 2) : 0) + (s.consumo ? bombas : 0) + (s.ph ? 2 : 0);
    $('r-saidas').textContent = saidas; $('r-contactos').textContent = contactos; $('r-medidas').textContent = medidas;
    var g = ['Rega por programas de ' + pl(v.setores, 'setor', 'setores') + ', com falhas de energia incluídas'], n = [];
    if (v.depositos) g.push('Enchimento automático ' + (v.depositos === 1 ? 'do depósito' : 'dos ' + v.depositos + ' depósitos'));
    if (bombas) g.push('Bombas paradas a tempo quando falta a água ou quando não ligam');
    (s.caudal ? g : n).push('Água gasta por setor e aviso de fugas');
    (s.pressao || s.caudal ? g : n).push('Setor fechado sozinho quando há uma rotura ou gotejadores obstruídos');
    if (v.filtros) (s.pressao ? g : n).push('Aviso de filtro obstruído' + (s.limpeza ? ', com limpeza a meio da rega' : ''));
    if (s.limpeza && !s.pressao) g.push('Limpeza dos filtros à hora marcada ou no fim da rega');
    if (bombas) (s.consumo ? g : n).push('Confirmação de que cada bomba está mesmo a puxar água');
    if (fert) g.push('Fertirrega com pré-rega e lavagem da tubagem, de ' + pl(v.adubos, 'depósito', 'depósitos'));
    if (s.ph) g.push(s.acido ? 'pH vigiado e corrigido com ácido' : 'pH e condutividade vigiados'); else if (fert) n.push('Aviso quando o pH ou a condutividade saem dos limites');
    if (!s.pressostato) n.push('Paragem imediata das bombas por pressão alta');
    lista('r-ganha', g); lista('r-falta', n); $('r-falta-caixa').hidden = !n.length;
    var sim = []; [['limpeza', 'limpeza automática dos filtros'], ['agitador', 'agitador'], ['ph', 'medição de pH e condutividade'], ['acido', 'correção do pH com ácido'], ['caudal', 'medição do caudal'], ['pressao', 'medição da pressão'], ['consumo', 'consumo elétrico das bombas'], ['pressostato', 'proteção contra pressão alta'], ['seletor', 'seletor no quadro']].forEach(function (x) { if (s[x[0]]) sim.push(x[1]); });
    texto = ['A minha instalação (RegaDR)', 'Bombas de furo, poço ou rio: ' + v.origem, 'Depósitos de água: ' + v.depositos, 'Bombas de rega: ' + v.rega, 'Setores de rega: ' + v.setores, 'Válvulas mestre: ' + v.mestres, 'Filtros: ' + v.filtros, 'Depósitos de adubo: ' + v.adubos, 'Com: ' + (sim.join(', ') || 'só o essencial'), 'Estimativa: ' + saidas + ' equipamentos a comandar, ' + contactos + ' avisos a receber, ' + medidas + ' medições'].join('\n');
    $('r-aviso').textContent = '';
  }
  $('copiar').onclick = async function () {
    try { await navigator.clipboard.writeText(texto); }
    catch (e) { var t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select(); var ok = document.execCommand('copy'); t.remove(); if (!ok) { $('r-aviso').textContent = 'Não foi possível copiar. Use “Imprimir”.'; return; } }
    $('r-aviso').textContent = 'Resumo copiado. Pode colá-lo num e-mail ou numa mensagem.';
  };
  $('imprimir').onclick = function () { print(); };
  $('usar').onclick = function () { try { sessionStorage.setItem('regadr-plano', JSON.stringify({ t: texto, s: v.setores })); } catch (e) {} };
  calcular();
})();
