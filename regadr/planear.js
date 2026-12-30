/* Estimativa do que o RegaDR comanda, recebe e mede numa instalação */
(function () {
  'use strict';
  var f = document.getElementById('plano'), v = {}, $ = function (i) { return document.getElementById(i); }, texto = '', dados = {};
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
    var parcelas = {
      saidas: [[v.setores, 'válvula de setor', 'válvulas de setor'], [v.mestres, 'válvula mestre', 'válvulas mestre'], [bombas, 'bomba de água', 'bombas de água'], [fertB, 'bomba de fertirrega', ''],
        [s.limpeza ? v.filtros : 0, 'limpeza de filtro', 'limpezas de filtro'], [v.adubos * 2, '', 'válvulas dos depósitos de adubo'], [s.agitador ? 1 : 0, 'agitador', ''], [s.acido ? 1 : 0, 'bomba doseadora de ácido', '']],
      contactos: [[bombas + fertB, 'confirmação de que a bomba ligou', 'confirmações de que as bombas ligaram'], [s.seletor ? bombas + fertB : 0, 'posição de seletor', 'posições dos seletores'], [bombas + v.depositos, 'nível de água', 'níveis de água (um por bomba e um por depósito)'],
        [v.adubos * 2, '', 'sinais das boias de adubo (vazio e cheio)'], [s.agitador ? 1 : 0, 'confirmação do agitador', ''], [s.acido ? 1 : 0, 'boia do ácido', ''], [s.pressostato ? 1 : 0, 'aviso de pressão alta', '']],
      medidas: [[s.caudal ? 1 : 0, 'caudal', ''], [s.pressao ? Math.max(1, v.filtros * 2) : 0, 'pressão', 'pressões (antes e depois de cada filtro)'], [s.consumo ? bombas : 0, 'consumo elétrico', 'consumos elétricos'], [s.ph ? 1 : 0, 'pH', ''], [s.ph ? 1 : 0, 'condutividade', '']]
    }, soma = {};
    Object.keys(parcelas).forEach(function (k) {
      var ps = parcelas[k].filter(function (x) { return x[0]; });
      soma[k] = ps.reduce(function (t, x) { return t + x[0]; }, 0);
      $('r-' + k).textContent = soma[k];
      $('q-' + k).textContent = ps.map(function (x) { return x[0] + '\u00a0' + (x[0] === 1 ? x[1] : x[2]); }).join(', ') || 'Nenhuma';
    });
    var saidas = soma.saidas, contactos = soma.contactos, medidas = soma.medidas;
    var g = ['Rega por programas de ' + pl(v.setores, 'setor', 'setores') + ', que continua depois de uma falha de energia'], n = [];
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
    texto = ['A minha instalação (RegaDR)', 'Bombas de furo, poço ou rio: ' + v.origem, 'Depósitos de água: ' + v.depositos, 'Bombas de rega: ' + v.rega, 'Setores de rega: ' + v.setores, 'Válvulas mestre: ' + v.mestres, 'Filtros: ' + v.filtros, 'Depósitos de adubo: ' + v.adubos, 'Com: ' + (sim.join(', ') || 'só o essencial'), 'Estimativa: ' + saidas + ' equipamentos a ligar e desligar, ' + contactos + ' sinais a receber, ' + medidas + ' valores a medir'].join('\n');
    /* o que passa para o pedido de orçamento */
    dados = { origem: v.origem, depositos: v.depositos, rega: v.rega, setores: v.setores, mestres: v.mestres, filtros: v.filtros, adubos: v.adubos, limpeza: s.limpeza, agitador: s.agitador, acido: s.acido,
      caudal: s.caudal ? 1 : 0, pressao: s.pressao ? Math.max(1, v.filtros * 2) : 0, nivel: bombas + v.depositos, consumo: s.consumo ? bombas : 0, ph: s.ph ? 1 : 0, ce: s.ph ? 1 : 0, pressostato: s.pressostato ? 1 : 0 };
    $('r-aviso').textContent = '';
  }
  $('copiar').onclick = async function () {
    try { await navigator.clipboard.writeText(texto); }
    catch (e) { var t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select(); var ok = document.execCommand('copy'); t.remove(); if (!ok) { $('r-aviso').textContent = 'Não foi possível copiar. Use “Imprimir”.'; return; } }
    $('r-aviso').textContent = 'Resumo copiado. Pode colá-lo num e-mail ou numa mensagem.';
  };
  $('imprimir').onclick = function () { print(); };
  $('usar').onclick = function () { try { sessionStorage.setItem('regadr-plano', JSON.stringify({ d: dados })); } catch (e) {} };
  calcular();
})();
