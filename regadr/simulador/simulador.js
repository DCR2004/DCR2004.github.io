/* RegaDR · ambiente simulado: junta o painel, o relógio e a instalação */
(function () {
  'use strict';
  var N = window.RegaSimNucleo, $ = function (id) { return document.getElementById(id); };
  var quadro = $('painel'), relogio = null, inst = null, bd = null, vel = 1, w = null, estado = null, geracao = 0, atraso = 0, ligacoes = {};
  var programasIniciais = 0, alarmesAntes = 0, viuPausa = false;

  /* ---------- o "servidor": base de dados, hora, temperatura ---------- */
  function resposta(o, estadoHttp) {
    var t = JSON.stringify(o);
    return { ok: !estadoHttp, status: estadoHttp || 200, headers: { get: function () { return null; } }, text: function () { return Promise.resolve(t); }, json: function () { return Promise.resolve(JSON.parse(t)); } };
  }
  function servidor(rel) {
    return function (url, op) {
      var u = new URL(url, 'https://x.invalid/'), g = function (k) { return u.searchParams.get(k); }, onde = u.pathname.slice(1), r;
      if (onde === 'bd') {
        if (g('posse')) r = { dono: true };
        else if (g('temperatura')) r = { ok: true, temperatura: Math.round(inst.temp * 10) / 10 };
        else if (g('hora') === 'estado') r = { agora: rel.agora(), sincronizado: true, acertavel: true, arranque: 'sim' + geracao, ligadoHaSeg: Math.round(rel.perf() / 1000) };
        else if (g('hora') === 'acertar') { var m = /^(\d+)-(\d+)-(\d+) (\d+):(\d+)$/.exec(g('valor') || ''); if (m) rel.acertar(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime()); r = { ok: !!m }; }
        else if (op && op.method === 'POST') { bd = String(op.body); r = { ok: true }; }
        else r = JSON.parse(bd);
      } else if (onde === 'pt') {
        if (g('sistema') === 'reiniciar') { setTimeout(function () { corte(20000, 'A reiniciar o sistema…'); }, 1200); r = { ok: true }; }
        else if (g('sistema') === 'estado') r = { ok: true, reiniciar: true };
        else r = { ok: true, apagadas: 0 };
      } else return Promise.resolve(resposta({}, 404));
      return Promise.resolve(resposta(r));
    };
  }

  /* chamado pelo painel, antes de qualquer outro código dele */
  window.RegaSim = {
    preparar: function (j) {
      relogio.instalar(j);
      j.fetch = servidor(relogio);
      try { j.navigator.sendBeacon = function () { return true; }; } catch (e) {}
    }
  };
  window.reenviarLeituras = function () { ligacoes = {}; };
  window.ponteConfigMudou = function () {};

  function arrancar(avanco) {
    geracao++;
    if (relogio) relogio.terminar();
    var antes = relogio ? relogio.agora() : Date.now();
    relogio = new N.Relogio();
    if (avanco !== undefined) relogio.acertar(antes + avanco);
    relogio.velocidade(vel);
    if (document.hidden) relogio.parar(true);
    if (!bd) { inst = new N.Instalacao(); inst.aoMudarAvarias = mostrarAvarias; bd = JSON.stringify(N.configuracao(relogio.agora())); programasIniciais = JSON.parse(bd).dados.programs.length; }
    inst.cmd = {}; ligacoes = {}; estado = null; w = null;
    var minha = geracao;
    quadro.onload = function () { if (minha === geracao) ligar(minha); };
    quadro.src = 'painel.html?' + geracao;
  }

  /* ---------- ligação entre o painel e a instalação ---------- */
  function ligar(minha) {
    var j = quadro.contentWindow;
    if (!j || !j.__sim) return;
    w = j; estado = w.__sim.estado();
    var aut = {}, pontos = [], contagem = 0, atrasados = [];
    function ler() { estado = w.__sim.estado(); aut = w.__sim.aut(); pontos = w.q9(); }
    function semCom(tag) { return !!inst.avarias['aut' + parseInt(String(aut[tag] || '').replace(/\D/g, ''), 10)]; }
    w.q1 = function (tag, v) { atrasados.push({ em: relogio.perf() + 250, tag: tag, v: !!v }); };
    ler();
    w.q3(true); w.q4([], [], {});
    relogio.por(function () {
      if (minha !== geracao) return;
      var t = relogio.perf();
      while (atrasados.length && atrasados[0].em <= t) { var c = atrasados.shift(); if (!semCom(c.tag)) inst.cmd[c.tag] = c.v; }
      if (contagem % 4 === 0) ler();
      var r = inst.passo(0.5, estado, t);
      pontos.forEach(function (p) {
        var x = p.xid, v = r[x];
        if (/_COMANDO$/.test(x)) { if (semCom(x)) return; v = !!inst.cmd[x]; }
        else if (v === undefined) {      /* equipamento acrescentado pelo visitante */
          if (/_CONTACTOR$/.test(x)) v = !!inst.cmd[x.replace('_CONTACTOR', '_COMANDO')];
          else if (/RELE_NIVEL$|_AUTOMATICO$|_CONTACTO$/.test(x)) v = true;
          else if (/BOIA/.test(x)) v = false;
          else if (/_COMUNICACAO$/.test(x)) v = 'ok';
          else if (p.tipo === 'Numérico') v = /bar\)/.test(p.desc) ? r.FILTRO_1_PRESSAO_SAIDA : /m³\/h\)/.test(p.desc) ? r.FILTRO_1_CAUDAL_SAIDA : /CE,/.test(p.desc) ? r.SENSOR_7_VALOR : /pH\)/.test(p.desc) ? r.SENSOR_6_VALOR : r.SENSOR_5_VALOR;
          else return;
        }
        if (ligacoes[x] === v && contagem % 20) return;
        ligacoes[x] = v;
        try { w.q2(x, v); } catch (e) { console.error(x, e); }
      });
      if (contagem % 8 === 0) w.q3(true);
      contagem++;
    }, 500, true, []);
  }

  /* ---------- falha de energia ---------- */
  function corte(ms, texto) {
    var tapa = $('sem-luz'); $('sem-luz-txt').textContent = texto; tapa.hidden = false;
    geracao++; relogio.parar(true); w = null;
    setTimeout(function () { arrancar(ms); tapa.hidden = true; }, 2600);
  }
  $('corte').onclick = function () { fecharBancada(); corte(120000, 'A energia volta dentro de momentos. No painel terão passado 2 minutos.'); };
  $('recomecar').onclick = function () { bd = null; relogio.terminar(); relogio = null; $('seletor').value = 'automatico'; viuPausa = false; feitas = {}; alarmesAntes = 0; arrancar(); mostrarAvarias(); mostrarTarefas(); fecharBancada(); };

  /* ---------- velocidade ---------- */
  document.querySelectorAll('[data-vel]').forEach(function (b) {
    b.onclick = function () {
      vel = +b.dataset.vel; relogio.velocidade(vel);
      document.querySelectorAll('[data-vel]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    };
  });
  document.addEventListener('visibilitychange', function () { if (relogio) relogio.parar(document.hidden || !$('sem-luz').hidden); });

  /* ---------- avarias ---------- */
  var AVARIAS = [ /* chave, avaria, onde se vê */
    ['bombaParada', 'A bomba de rega não trabalha', 'Com um programa a regar: o painel desliga a bomba e suspende o programa.'],
    ['furoSeco', 'O furo fica sem água', 'A bomba do furo fica impedida de ligar. Veja em Alarmes.'],
    ['depVazio', 'O depósito fica vazio', 'A bomba de rega desliga-se e fica impedida de ligar. Veja em Alarmes.'],
    ['filtro', 'O filtro entope', 'Com um programa a regar: a rega faz uma pausa, o filtro é limpo e a rega continua.'],
    ['fuga', 'Rotura na tubagem', 'A regar, o setor é bloqueado. Com tudo parado, aparece “Possível fuga”.'],
    ['valvulaParcial', 'Gotejadores a obstruir', 'A regar: o caudal desce, a pressão sobe e o setor é bloqueado.'],
    ['aut3', 'O autómato da vinha perde a comunicação', 'Veja a lista de autómatos no Painel geral. Os setores da vinha e a horta ficam bloqueados.'],
    ['pressostato', 'Pressão alta demais', 'Com um setor a regar: a rega desse setor é suspensa.'],
    ['acidoVazio', 'Acaba o ácido do pH', 'A injeção para. Se o pH subir durante 5 minutos, para também a fertirrega.'],
    ['sondaPh', 'A sonda de pH deixa de ler', 'Durante a rega: sem leitura, o painel não injeta ácido.'],
    ['calor', 'O quadro aquece demais', 'Veja a temperatura no topo do painel: passa a amarelo e depois a vermelho.']];
  function mostrarAvarias() {
    $('avarias').innerHTML = '';
    AVARIAS.forEach(function (a) {
      var b = document.createElement('button'), on = !!(inst && inst.avarias[a[0]]);
      b.type = 'button'; b.setAttribute('aria-pressed', on);
      b.innerHTML = '<span></span><em></em>'; b.firstChild.textContent = a[1]; b.lastChild.textContent = on ? 'Reparar' : '';
      b.onclick = function () {
        if (inst.avarias[a[0]]) delete inst.avarias[a[0]]; else { inst.avarias[a[0]] = true; alarmesAntes = estado ? estado.alarmes : 0; inst.provocada = true; }
        mostrarAvarias(); $('avarias').querySelectorAll('button')[AVARIAS.indexOf(a)].focus();
      };
      $('avarias').appendChild(b);
      if (on) { var d = document.createElement('p'); d.textContent = a[2]; $('avarias').appendChild(d); }
    });
  }
  $('seletor').onchange = function () { inst.seletor = this.value; };

  /* ---------- tarefas ---------- */
  var feitas = {}, TAREFAS = [
    ['programa', 'painel', 'Veja um programa iniciar', 'O “Pomar com fertirrega” começa dentro de 1 a 2 minutos. Com o tempo a 10× são segundos.', function (e) { return e.aDecorrer.length > 0; }],
    ['manual', 'manual', 'Abra um setor à mão', 'No Modo manual, ligue um setor e a bomba. O esquema mostra por onde passa a água.', function (e) { return e.modo === 'manual' && e.aRegar.length > 0; }],
    ['novo', 'programacao', 'Crie um programa', 'Escolha os setores, os dias, a hora e a duração.', function (e) { return e.programas.length > programasIniciais; }],
    ['pausa', 'programacao', 'Pause a rega e retome', 'Com um programa a decorrer. Cada setor continua no ponto em que estava.', function (e) { if (e.pausa) viuPausa = true; return viuPausa && !e.pausa; }],
    ['avaria', 'alarmes', 'Provoque uma avaria', 'Escolha uma na lista abaixo e siga o que aparece em Alarmes.', function (e) { return !!inst.provocada && e.alarmes > alarmesAntes; }],
    ['historico', 'historico', 'Veja quanta água gastou cada setor', 'Dois meses de rega, por dia e por setor.', function (e) { return e.vista === 'historico'; }],
    ['config', 'configuracoes', 'Mude a instalação', 'Junte um setor, uma bomba ou um sensor. Pede a senha de administrador.', function (e) { return e.vista === 'configuracoes'; }]];
  function mostrarTarefas() {
    var ul = $('tarefas'); ul.innerHTML = '';
    TAREFAS.forEach(function (t) {
      var li = document.createElement('li'), f = !!feitas[t[0]];
      li.className = f ? 'feita' : '';
      li.innerHTML = '<button type="button"><i aria-hidden="true">' + (f ? '✓' : '') + '</i><span><b></b><span></span></span></button>';
      li.querySelector('b').textContent = t[2] + (f ? ' (feito)' : ''); li.querySelector('span span').textContent = t[3];
      li.firstChild.onclick = function () { var n = w && w.document.querySelector('.nav-item[data-view="' + t[1] + '"]'); if (n) n.click(); fecharBancada(); };
      ul.appendChild(li);
    });
  }
  setInterval(function () {
    if (!w || !estado || !inst) return;
    var mudou = false;
    TAREFAS.forEach(function (t) { if (!feitas[t[0]] && t[4](estado)) { feitas[t[0]] = true; mudou = true; } });
    if (mudou) mostrarTarefas();
    if (inst.ver) {
      var f = function (x, c) { return x.toFixed(c).replace('.', ','); };
      $('l-q').textContent = f(inst.ver.q, 1) + ' m³/h'; $('l-p').textContent = f(inst.ver.p, 1) + ' bar'; $('l-n').textContent = Math.round(inst.ver.nivel * 100) + ' %';
    }
  }, 500);

  /* ---------- gaveta (ecrãs pequenos) ---------- */
  function fecharBancada() { $('bancada').classList.remove('aberta'); $('abrir').setAttribute('aria-expanded', 'false'); }
  $('abrir').onclick = function () { $('bancada').classList.add('aberta'); this.setAttribute('aria-expanded', 'true'); $('fechar').focus(); };
  $('fechar').onclick = function () { fecharBancada(); $('abrir').focus(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fecharBancada(); });

  window.RegaSim.ver = function () { return { inst: inst, estado: estado, relogio: relogio }; };
  arrancar(); mostrarAvarias(); mostrarTarefas();
})();
