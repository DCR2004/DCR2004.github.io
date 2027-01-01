/* RegaDR · ambiente simulado: junta o painel, o relógio e a instalação */
(function () {
  'use strict';
  var N = window.RegaSimNucleo, $ = function (id) { return document.getElementById(id); };
  var quadro = $('painel'), relogio = null, inst = null, bd = null, vel = 1, w = null, estado = null, geracao = 0, atraso = 0, ligacoes = {};
  var programasIniciais = 0, alarmesAntes = 0, viuPausa = false, outroAte = null;

  /* ---------- o "servidor": base de dados, hora, temperatura ---------- */
  function resposta(o, estadoHttp) {
    var t = JSON.stringify(o);
    return { ok: !estadoHttp, status: estadoHttp || 200, headers: { get: function () { return null; } }, text: function () { return Promise.resolve(t); }, json: function () { return Promise.resolve(JSON.parse(t)); } };
  }
  function servidor(rel) {
    return function (url, op) {
      var u = new URL(url, 'https://x.invalid/'), g = function (k) { return u.searchParams.get(k); }, onde = u.pathname.slice(1), r;
      if (onde === 'bd') {
        if (g('posse')) r = { dono: g('acao') === 'assumir' ? outroAcaba() : outroAte === null || (outroAte && rel.agora() >= outroAte ? outroAcaba() : false) };
        else if (g('temperatura')) r = { ok: true, temperatura: Math.round(inst.temp * 10) / 10 };
        else if (g('hora') === 'estado') r = { agora: rel.agora(), sincronizado: true, acertavel: true, arranque: 'sim' + geracao, ligadoHaSeg: Math.round(rel.perf() / 1000) };
        else if (g('hora') === 'acertar') { var m = /^(\d+)-(\d+)-(\d+) (\d+):(\d+)$/.exec(g('valor') || ''); if (m) rel.acertar(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime()); r = { ok: !!m }; }
        else if (inst.avarias.semBd) return Promise.reject(new TypeError('sem resposta'));
        else if (op && op.method === 'POST') { bd = String(op.body); r = { ok: true }; }
        else r = JSON.parse(bd);
      } else if (onde === 'pt') {
        if (g('sistema') === 'reiniciar') { if (inst.avarias.semBd) avariar('semBd', false); setTimeout(function () { corte(20000, 'A reiniciar o sistema…'); }, 1200); r = { ok: true }; }
        else if (g('sistema') === 'estado') r = { ok: true, reiniciar: true };
        else r = { ok: true, apagadas: 0 };
      } else return Promise.resolve(resposta({}, 404));
      return Promise.resolve(resposta(r));
    };
  }

  /* outro ecrã da casa fica a comandar e, 20 segundos depois, deixa de responder: este volta a assumir */
  function outroAcaba() { outroAte = null; if (inst.avarias.outroEcra) avariar('outroEcra', false); return true; }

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

  function arrancar(avanco, manter) {
    geracao++;
    if (relogio) relogio.terminar();
    var antes = relogio ? relogio.agora() : Date.now();
    relogio = new N.Relogio();
    if (avanco !== undefined) relogio.acertar(antes + avanco);
    relogio.velocidade(vel);
    if (document.hidden) relogio.parar(true);
    if (!bd) { inst = new N.Instalacao(); inst.aoMudarAvarias = function () { mostrarAvarias(); mostrarFuncoes(); }; bd = JSON.stringify(N.configuracao(relogio.agora())); programasIniciais = JSON.parse(bd).dados.programs.length; }
    if (!manter) inst.cmd = {};
    ligacoes = {}; estado = null; w = null;
    var minha = geracao;
    $('a-abrir').hidden = false;   /* tapa o painel enquanto ele se desenha */
    setTimeout(function () { if (minha === geracao) $('a-abrir').hidden = true; }, 8000);
    quadro.onload = function () { if (minha === geracao) ligar(minha); };
    quadro.src = 'painel.html?' + geracao;
  }

  /* ---------- ligação entre o painel e a instalação ---------- */
  function ligar(minha) {
    var j = quadro.contentWindow;
    if (!j || !j.__sim) return;
    w = j; estado = w.__sim.estado();
    w.__recarregar = function () { geracao++; setTimeout(function () { arrancar(0, true); }, 0); };   /* mudou quem comanda: o painel recomeça e a instalação fica como está */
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
      if (estado.pronto && !$('a-abrir').hidden) $('a-abrir').hidden = true;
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
    ['filtro', 'O filtro fica obstruído', 'Com um programa a regar: a rega faz uma pausa, o filtro é limpo e a rega continua.'],
    ['fuga', 'Rotura na tubagem', 'A regar, o setor é bloqueado. Com tudo parado, aparece “Possível fuga”.'],
    ['valvulaParcial', 'Gotejadores obstruídos', 'A regar: o caudal desce, a pressão sobe e o setor é bloqueado.'],
    ['contactorColado', 'O contactor da bomba fica colado', 'Com a rega parada, a bomba trabalha sem ordem e aparece um alarme crítico.'],
    ['agitadorParado', 'O agitador não trabalha', 'Durante a fertirrega: o adubo deixa de entrar e a rega continua só com água.'],
    ['fertParada', 'A bomba de fertirrega não trabalha', 'Durante a fertirrega: só ela para. A rega continua com água.'],
    ['setorAberto', 'Alguém abre um setor no quadro', 'Nenhum programa o comanda: passados 2 minutos, o sistema fecha-o e avisa.'],
    ['aut3', 'O autómato da vinha perde a comunicação', 'Veja a lista de autómatos no Painel geral. Os setores da vinha e a horta ficam bloqueados.'],
    ['pressostato', 'Pressão alta demais', 'Com um setor a regar: a rega desse setor é suspensa.'],
    ['acidoVazio', 'Acaba o ácido do pH', 'A injeção para. Se o pH subir durante 5 minutos, para também a fertirrega.'],
    ['sondaPh', 'A sonda de pH deixa de ler', 'Durante a rega: sem leitura, o painel não injeta ácido.'],
    ['calor', 'O quadro aquece demais', 'Veja a temperatura no topo do painel: passa a amarelo e depois a vermelho.'],
    ['semBd', 'A base de dados deixa de responder', 'Assim que houver algo para guardar, aparece o aviso com o botão para reiniciar o sistema.'],
    ['outroEcra', 'Outro ecrã passa a comandar', 'Este fica só a ver. O outro deixa de responder pouco depois e este volta a assumir.']];
  function mostrarAvarias() {
    $('avarias').innerHTML = '';
    AVARIAS.forEach(function (a) {
      var b = document.createElement('button'), on = !!(inst && inst.avarias[a[0]]);
      b.type = 'button'; b.setAttribute('aria-pressed', on);
      b.innerHTML = '<span></span><em></em>'; b.firstChild.textContent = a[1]; b.lastChild.textContent = on ? 'Reparar' : '';
      b.onclick = function () { avariar(a[0], !inst.avarias[a[0]]); $('avarias').querySelectorAll('button')[AVARIAS.indexOf(a)].focus(); };
      $('avarias').appendChild(b);
      if (on) { var d = document.createElement('p'); d.textContent = a[2]; $('avarias').appendChild(d); }
    });
  }
  function avariar(k, liga) {
    if (k === 'setorAberto' && estado) { var q = estado.setores[4]; if (q) { inst.cmd[q.tag] = !!liga; q.mestres.forEach(function (m) { if (liga) inst.cmd[m] = true; }); } }
    if (k === 'outroEcra') outroAte = liga ? relogio.agora() + 20000 : null;
    if (liga) { inst.avarias[k] = true; alarmesAntes = estado ? estado.alarmes : 0; inst.provocada = true; } else delete inst.avarias[k];
    mostrarAvarias(); mostrarFuncoes();
  }
  $('seletor').onchange = function () { inst.seletor = this.value; };

  /* ---------- tarefas ---------- */
  var feitas = {}, TAREFAS = [
    ['programa', 'painel', 'Veja um programa iniciar', 'O “Pomar com fertirrega” começa dentro de 1 a 2 minutos. Com o tempo a 10× são segundos.', function (e) { return e.aDecorrer.length > 0; }],
    ['manual', 'manual', 'Abra um setor à mão', 'No Modo manual, ligue um setor e a bomba. O esquema mostra por onde passa a água.', function (e) { return e.modo === 'manual' && e.aRegar.length > 0; }],
    ['novo', 'programacao', 'Crie um programa', 'Escolha os setores, os dias, a hora e a duração.', function (e) { return e.programas.length > programasIniciais; }],
    ['pausa', 'programacao', 'Pause a rega e retome', 'Com um programa a decorrer. Cada setor continua no ponto em que estava.', function (e) { if (e.pausa) viuPausa = true; return viuPausa && !e.pausa; }],
    ['avaria', 'alarmes', 'Provoque uma avaria', 'Escolha uma na lista abaixo e siga o que o painel faz.', function (e) { return !!inst.provocada && (e.alarmes > alarmesAntes || (inst.avarias.filtro && e.aLimpar)); }],
    ['historico', 'historico', 'Veja quanta água gastou cada setor', 'Dois meses de rega, por dia e por setor.', function (e) { return e.vista === 'historico'; }],
    ['config', 'configuracoes', 'Mude a instalação', 'Entre com 0000, a senha de administrador, e junte um setor, uma bomba ou um sensor.', function (e) { return e.vista === 'configuracoes'; }]];
  function irPara(vista) { var n = w && w.document.querySelector('.nav-item[data-view="' + vista + '"]'); if (n) n.click(); fecharBancada(); }
  function mostrarTarefas() {
    var ul = $('tarefas'); ul.innerHTML = '';
    TAREFAS.forEach(function (t) {
      var li = document.createElement('li'), f = !!feitas[t[0]];
      li.className = f ? 'feita' : '';
      li.innerHTML = '<button type="button"><i aria-hidden="true">' + (f ? '✓' : '') + '</i><span><b></b><span></span></span></button>';
      li.querySelector('b').textContent = t[2] + (f ? ' (feito)' : ''); li.querySelector('span span').textContent = t[3];
      li.firstChild.onclick = function () { irPara(t[1]); };
      ul.appendChild(li);
    });
  }
  /* ---------- todas as funções e automações ---------- */
  var GRUPOS = window.REGADR_FUNCOES, vistas = {}, aberta = '', MENUS = { painel: 'Painel geral', programacao: 'Programação', fertirrega: 'Fertirrega', manual: 'Modo manual', alarmes: 'Alarmes', historico: 'Histórico', configuracoes: 'Configurações' };
  var TOTAL = GRUPOS.reduce(function (n, g) { return n + g.f.length; }, 0);
  function el(tag, classe, texto) { var e = document.createElement(tag); if (classe) e.className = classe; if (texto) e.textContent = texto; return e; }
  function botao(texto, fn) { var b = el('button', '', texto); b.type = 'button'; b.onclick = fn; return b; }
  function contar() {
    $('contagem').textContent = Object.keys(vistas).length + ' de ' + TOTAL + ' vistas';
    GRUPOS.forEach(function (g) { $('n-' + g.id).textContent = g.f.filter(function (x) { return vistas[x.id]; }).length + ' de ' + g.f.length + ' vistas'; });
  }
  function mostrarFuncoes() {
    var x = aberta && document.getElementById('f-' + aberta), a = x && x.querySelector('[data-avaria]');
    if (a && a.dataset.avaria !== 'corte') a.textContent = inst.avarias[a.dataset.avaria] ? 'Reparar' : 'Provocar a avaria';
  }
  function abrirFuncao(id, levar) {
    var antes = aberta; aberta = antes === id && !levar ? '' : id;
    [antes, aberta].forEach(function (k) {
      var li = k && document.getElementById('f-' + k); if (!li) return;
      var on = k === aberta; li.classList.toggle('aberta', on); li.firstChild.setAttribute('aria-expanded', on); li.lastChild.hidden = !on;
    });
    if (aberta) { vistas[id] = true; $('f-' + id).classList.add('vista'); contar(); mostrarFuncoes(); }
    if (levar && $('f-' + id)) { $('f-' + id).closest('details').open = true; $('f-' + id).scrollIntoView({ block: 'center' }); }
  }
  function criarFuncoes() {
    GRUPOS.forEach(function (g) {
      var d = el('details'), s = el('summary', '', g.nome), n = el('span'); n.id = 'n-' + g.id; s.appendChild(n); d.appendChild(s);
      var ul = el('ul');
      g.f.forEach(function (x) {
        var li = el('li'), b = botao('', function () { abrirFuncao(x.id); }), c = el('div', 'detalhe'); li.id = 'f-' + x.id;
        b.setAttribute('aria-expanded', 'false'); b.appendChild(el('span', '', x.nome)); if (x.auto) b.appendChild(el('em', '', 'automático'));
        c.hidden = true; c.appendChild(el('p', '', x.d));
        var p = el('p', 'como'); p.appendChild(el('b', '', x.c ? 'Como ver aqui: ' : 'Só na instalação real. ')); p.appendChild(document.createTextNode(x.c || 'O simulador não a consegue mostrar.')); c.appendChild(p);
        var acoes = el('div', 'acoes');
        if (x.c) acoes.appendChild(botao('Abrir ' + MENUS[x.v] + (x.v === 'configuracoes' ? ' (senha 0000)' : ''), function () { irPara(x.v); }));
        if (x.a) {
          var av = botao(x.a === 'corte' ? 'Cortar a energia' : 'Provocar a avaria', function () { if (x.a === 'corte') $('corte').click(); else avariar(x.a, !inst.avarias[x.a]); });
          av.dataset.avaria = x.a; acoes.appendChild(av);
        }
        c.appendChild(acoes); li.appendChild(b); li.appendChild(c); ul.appendChild(li);
      });
      d.appendChild(ul); $('funcoes').appendChild(d);
    });
    contar();
  }
  /* separadores do painel lateral */
  var abas = [$('aba-exp'), $('aba-fun')];
  function aba(b) { abas.forEach(function (x) { var on = x === b; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; }); $('bancada').scrollTop = 0; }
  abas.forEach(function (b, i) { b.onclick = function () { aba(b); }; b.onkeydown = function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { aba(abas[1 - i]); abas[1 - i].focus(); } }; });
  $('ver-funcoes').onclick = function () { aba(abas[1]); abas[1].focus(); };

  setInterval(function () {
    if (!w || !estado || !inst) return;
    var mudou = false;
    TAREFAS.forEach(function (t) { if (!feitas[t[0]] && t[4](estado)) { feitas[t[0]] = true; mudou = true; } });
    if (mudou) mostrarTarefas();
    if (inst.avarias.setorAberto && estado.setores[4] && !inst.cmd[estado.setores[4].tag]) avariar('setorAberto', false);   /* o sistema já o fechou */
    if (inst.ver) {
      var f = function (x, c) { return x.toFixed(c).replace('.', ','); };
      $('l-q').textContent = f(inst.ver.q, 1) + ' m³/h'; $('l-p').textContent = f(inst.ver.p, 1) + ' bar'; $('l-n').textContent = Math.round(inst.ver.nivel * 100) + ' %';
    }
  }, 500);

  /* ---------- painel maior: esconde a coluna do lado (ecrãs grandes) ---------- */
  $('maior').onclick = function () { var on = document.body.classList.toggle('so-painel'); this.setAttribute('aria-pressed', on); this.textContent = on ? 'Mostrar experiências' : 'Painel maior'; };

  /* ---------- gaveta (ecrãs pequenos) ---------- */
  function fecharBancada() { $('bancada').classList.remove('aberta'); $('abrir').setAttribute('aria-expanded', 'false'); }
  $('abrir').onclick = function () { $('bancada').classList.add('aberta'); this.setAttribute('aria-expanded', 'true'); $('fechar').focus(); };
  $('fechar').onclick = function () { fecharBancada(); $('abrir').focus(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fecharBancada(); });

  window.RegaSim.ver = function () { return { inst: inst, estado: estado, relogio: relogio }; };
  arrancar(); mostrarAvarias(); mostrarTarefas(); criarFuncoes();
  $('pedir').closest('section').hidden = $('pedir').hidden = true;
  if (window.REGADR_CONTACTO) REGADR_CONTACTO.pronto(function () { $('pedir').closest('section').hidden = $('pedir').hidden = false; });
  /* ligação direta a uma função: simulador/#fugas */
  function daLigacao() { var id = decodeURIComponent(location.hash.slice(1)); if (id && document.getElementById('f-' + id)) { $('bancada').classList.add('aberta'); $('abrir').setAttribute('aria-expanded', 'true'); aba(abas[1]); abrirFuncao(id, true); } }
  addEventListener('hashchange', daLigacao); daLigacao();
})();
