/* RegaDR · ambiente simulado
   Instalação de rega inventada (furo, depósito, bombas, filtro, fertirrega e 7 setores) que responde
   aos comandos do painel como responderiam os autómatos. Corre toda no navegador do visitante. */
(function () {
  'use strict';
  var DIA = 86400000;

  /* ---------- relógio simulado: o painel vive neste tempo, que pode andar mais depressa ---------- */
  function Relogio() {
    var DateReal = Date, perf = performance, agora = perf.now(), t0 = DateReal.now() - agora, v = agora, vel = 1, parado = false;
    var lista = new Map(), prox = 1, ativo = true, ultimo = perf.now(), aCorrer = false;
    this.agora = function () { return t0 + v; };
    this.perf = function () { return v; };
    this.velocidade = function (x) { if (x !== undefined) vel = x; return vel; };
    this.parar = function (x) { parado = x; ultimo = perf.now(); };
    this.acertar = function (ms) { t0 = ms - v; };
    this.terminar = function () { ativo = false; lista.clear(); };
    this.por = function (fn, ms, cada, args) {
      ms = Math.max(cada ? 4 : 0, Number(ms) || 0);
      var id = prox++; lista.set(id, { fn: fn, em: v + ms, cada: cada ? ms : 0, args: args }); return id;
    };
    this.tirar = function (id) { lista.delete(id); };
    var self = this, canal = new MessageChannel(), espera = [];
    canal.port1.onmessage = function () { var r = espera.shift(); if (r) r(); };
    function folga() { return new Promise(function (r) { espera.push(r); canal.port2.postMessage(0); }); }
    async function passo() {
      if (!ativo || aCorrer) return;
      aCorrer = true;
      var real = perf.now(), dt = Math.min(250, real - ultimo); ultimo = real;
      if (!parado) {
        var alvo = v + dt * vel, limite = real + 24;
        while (ativo) {
          var pid = 0, pt = null;
          lista.forEach(function (t, id) { if (t.em <= alvo && (!pt || t.em < pt.em)) { pt = t; pid = id; } });
          if (!pt) { v = Math.max(v, alvo); break; }
          v = Math.max(v, pt.em);
          if (pt.cada) pt.em = v + pt.cada; else lista.delete(pid);
          try { typeof pt.fn === 'function' ? pt.fn.apply(null, pt.args) : 0; } catch (e) { setTimeout(function () { throw e; }); }
          if (vel > 1) await folga(); else await null;
          if (perf.now() > limite) break;               /* computador lento: o tempo simulado atrasa-se, não salta */
        }
      }
      aCorrer = false;
    }
    (function ciclo() { if (!ativo) return; passo(); setTimeout(ciclo, 16); })();
    /* põe este relógio na janela do painel */
    this.instalar = function (w) {
      var D = w.Date;
      class DataSim extends D { constructor() { if (arguments.length) super(...arguments); else super(self.agora()); } static now() { return self.agora(); } }
      w.Date = DataSim;
      w.performance.now = function () { return v; };
      w.setTimeout = function (f, ms) { return self.por(f, ms, false, [].slice.call(arguments, 2)); };
      w.setInterval = function (f, ms) { return self.por(f, ms, true, [].slice.call(arguments, 2)); };
      w.clearTimeout = w.clearInterval = function (id) { self.tirar(id); };
    };
  }

  /* ---------- a exploração de demonstração ---------- */
  var SETORES = [ /* nome, autómato, válvula mestre, caudal m³/h, pressão bar */
    ['Pera Rocha 1', 'AUT-02', 'pomares', 17.6, 3.1], ['Pera Rocha 2', 'AUT-02', 'pomares', 18.8, 3.0],
    ['Ameixeiras', 'AUT-02', 'pomares', 15.2, 3.2], ['Olival', 'AUT-02', 'pomares', 12.4, 3.4],
    ['Vinha Norte', 'AUT-03', 'vinha', 14.0, 3.3], ['Vinha Sul', 'AUT-03', 'vinha', 14.6, 3.2], ['Horta', 'AUT-03', null, 6.2, 3.7]];
  var Q = {}, P = {}; SETORES.forEach(function (s) { Q[s[0]] = s[3]; P[s[0]] = s[4]; });
  var corrente = function (q) { return q > 0 ? 5.2 + q * 0.2 : 4.2; };
  var arr = function (x, c) { var k = Math.pow(10, c); return Math.round(x * k) / k; };
  var dois = function (n) { return (n < 10 ? '0' : '') + n; };
  function chaveDia(t) { var d = new Date(t); return d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate()); }
  function hora(t) { var d = new Date(t); return dois(d.getHours()) + ':' + dois(d.getMinutes()); }
  function sorte(n) { var x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }

  function configuracao(agora) {
    var todos = [1, 1, 1, 1, 1, 1, 1];
    var inicio = agora + 60000 - (agora % 60000) + (agora % 60000 > 40000 ? 60000 : 0);
    /* os outros programas ficam longe da hora a que se abre o simulador */
    var daqui = function (h) { return hora(Math.round((agora + h * 3600000) / 900000) * 900000); };
    var programas = [
      { nome: 'Pomar com fertirrega', seq: ['Pera Rocha 1', 'Pera Rocha 2'], dur: '20 min', execucao: 'Sequencial', dias: todos, hora: hora(inicio), fert: ['Nitrato de cálcio'], limparFiltrosNoFim: true },
      { nome: 'Vinha simultânea', seq: ['Vinha Norte', 'Vinha Sul'], dur: '25 min', execucao: 'Simultânea', dias: [1, 0, 1, 0, 1, 0, 1], hora: daqui(16.5), fert: 'Nenhuma' },
      { nome: 'Ameixeiras por pulsos', seq: ['Ameixeiras'], dur: '12 min', execucao: 'Sequencial', dias: todos, hora: daqui(3), fert: 'Nenhuma', repeticoes: 3, pausaRepMin: 20 },
      { nome: 'Olival', seq: ['Olival'], dur: '40 min', execucao: 'Sequencial', dias: [0, 1, 0, 0, 1, 0, 0], hora: daqui(6), fert: 'Nenhuma' },
      { nome: 'Horta', seq: ['Horta'], dur: '10 min', execucao: 'Sequencial', dias: todos, hora: daqui(9), fert: 'Nenhuma' }
    ].map(function (p) { return Object.assign({ tipo: 'rega', bombas: ['Bomba de rega'], repeticoes: 1, pausaRepMin: 30, limparFiltrosNoFim: false, fertModo: 'simultaneo', ativo: true, sistemaId: 1 }, p); });
    programas.push({ tipo: 'agitador', nome: 'Agitação diária', dias: todos, hora: daqui(19), agitarVal: '10', agitarUnit: 'min', pararVal: '5', pararUnit: 'min', agitarVezes: 2, ativo: true, sistemaId: 1 });

    var setores = SETORES.map(function (s, i) {
      var normal = function () { return { pressaoNormal: s[4], consumoNormal: arr(corrente(s[3]), 2), caudalNormal: s[3], amostras: [], historico: [] }; };
      return { n: s[0], sub: '', mestres: s[2] ? [s[2]] : [], aut: s[1], porta: 'R' + (i % 4 + 1), status: 'parado', tempo: '', sistemaId: 1, tagN: i + 1, monitor: { semFert: normal(), comFert: normal() } };
    });

    /* histórico dos últimos 60 dias e acontecimentos dos últimos 2 */
    var hist = { desde: agora - 60 * DIA, totais: {}, dias: {}, fugas: {} }, qual = { dias: {}, acido: {} }, eventos = [];
    for (var k = 60; k >= 1; k--) {
      var t = agora - k * DIA, dia = (new Date(t).getDay() + 6) % 7, ch = chaveDia(t), o = {}, oq = {};
      programas.forEach(function (p, ip) {
        if (p.tipo !== 'rega' || !p.dias[dia]) return;
        p.seq.forEach(function (n) {
          var seg = parseInt(p.dur, 10) * 60 * p.repeticoes * (0.94 + sorte(k * 7 + ip) * 0.1), m3 = Q[n] * seg / 3600 * (0.98 + sorte(k + ip * 3) * 0.04);
          var a = o[n] || (o[n] = [0, 0]); a[0] += Math.round(seg); a[1] = arr(a[1] + m3, 3);
          var ph = 5.9 + sorte(k * 3 + ip) * 0.3, ce = (Array.isArray(p.fert) ? 1.9 : 0.8) + sorte(k * 5 + ip) * 0.1;
          oq[n] = [arr(ph * seg, 1), Math.round(seg), arr(ce * seg, 1), Math.round(seg)];
          var tt = hist.totais[n] || (hist.totais[n] = { seg: 0, m3: 0 }); tt.seg += Math.round(seg); tt.m3 = arr(tt.m3 + m3, 3);
        });
        if (k <= 2) {
          var d0 = new Date(t); d0.setHours(+p.hora.slice(0, 2), +p.hora.slice(3), 0, 0);
          var i0 = d0.getTime(), f0 = i0 + parseInt(p.dur, 10) * 60000 * (p.execucao === 'Sequencial' ? p.seq.length : 1);
          if (f0 < agora) eventos.push({ t: i0, c: 'programa', m: 'Programa "' + p.nome + '" iniciou.' }, { t: f0, c: 'programa', m: 'Programa "' + p.nome + '" terminou.' });
        }
      });
      hist.dias[ch] = o; qual.dias[ch] = oq; qual.acido[ch] = Math.round(900 + sorte(k) * 500);
    }
    eventos.sort(function (a, b) { return b.t - a.t; });

    return {
      sistema: 'RegaDR', versaoEsquema: 1, criadoEm: new Date(agora).toISOString(),
      dados: {
        sistemas: [{ id: 1, nome: 'Sistema de rega' }], sistemaAtivoId: 1, sectors: setores,
        mestres: [{ id: 'pomares', nome: 'Mestre Pomares', aut: 'AUT-02', porta: 'R5', sistemaId: 1, tagN: 1 }, { id: 'vinha', nome: 'Mestre Vinha', aut: 'AUT-03', porta: 'R5', sistemaId: 1, tagN: 2 }],
        bombasOrigem: [{ id: 1, nome: 'Bomba do furo', aut: 'AUT-01', porta: 'R1', consumoAtivo: false, consumoNominal: 11, contactoAtivo: true, seletorAtivo: true, temReleNivel: true, sistemaId: 1, tagN: 1 }],
        depositosPrincipais: [{ id: 1, nome: 'Depósito de água', enchimentoAtivo: true, tipo: 'armazenamento', aut: 'AUT-01', porta: 'R2', temReleNivel: true, usoRele: 'encher', sistemaId: 1 }],
        bombasAuxiliares: [{ id: 1, nome: 'Bomba de rega', aut: 'AUT-01', porta: 'R3', depositoOrigemId: 1, consumoAtivo: true, consumoNominal: 8, contactoAtivo: true, seletorAtivo: true, temReleNivel: true, sistemaId: 1 }],
        bombasFertirrega: [{ id: 1, nome: 'Bomba de fertirrega', aut: 'AUT-01', porta: 'R4', destino: 'rega', contactoAtivo: true, sistemaId: 1 }],
        filtros: [{ id: 1, nome: 'Filtro de areia', aut: 'AUT-01', porta: 'R5', temLimpeza: true, duracaoLimpeza: 45, dpLimite: 0.5, limpezaAutoDp: true, setoresLimpeza: ['Horta'], sistemaId: 1 }],
        tanks: [{ id: 1, name: 'Nitrato de cálcio', enchimentoMode: 'automatico', despejoMode: 'automatico', caudalLmin: 6, sistemaId: 1 }, { id: 2, name: 'Fósforo e potássio', enchimentoMode: 'automatico', despejoMode: 'automatico', caudalLmin: 5, sistemaId: 1 }],
        automatos: [{ id: 'AUT-01', name: 'Casa de rega', sistemaId: 1 }, { id: 'AUT-02', name: 'Pomares', sistemaId: 1 }, { id: 'AUT-03', name: 'Vinha e horta', sistemaId: 1 }],
        sensoresList: [
          { id: 1, nome: 'Caudal', local: 'filtro-1', unidade: 'm³/h', metric: 'caudal' }, { id: 2, nome: 'Pressão à entrada do filtro', local: 'filtro-1', posicao: 'entrada', unidade: 'bar', metric: 'generic' },
          { id: 3, nome: 'Pressão à saída do filtro', local: 'filtro-1', posicao: 'saida', unidade: 'bar', metric: 'pressao' }, 
          { id: 5, nome: 'Consumo elétrico da bomba', local: 'bomba-aux-1', unidade: 'Consumo', metric: 'generic' }, { id: 6, nome: 'pH na rede', local: 'injecao-depois', unidade: 'pH', metric: 'generic' },
          { id: 7, nome: 'CE na rede', local: 'injecao-depois', unidade: 'CE', metric: 'generic' }].map(function (s, i) { return Object.assign(s, { aut: 'AUT-01', porta: 'AI' + (i + 1), sistemaId: 1 }); }),
        pressostatos: [{ id: 1, nome: 'Pressóstato de alta pressão', aut: 'AUT-01', bombaRoles: ['bomba-aux-1'], sistemaId: 1, tagN: 1 }],
        agitadores: [{ sistemaId: 1, nome: 'Agitador', aut: 'AUT-01', contactoAtivo: true, modo: 'automatico', agitStart: 2, agitStartRef: 'antes', agitStopMin: 2, agitStopRef: 'depois' }],
        programs: programas, alarms: [], deteccaoConfig: { tempoValvula: 5, tempoSemAgua: 10, tempoEstabilizacao: 60 }, preRegaMin: 3, posRegaMin: 3,
        systemPassword: '1234', sessionMinutes: 120,
        monitorConfig: { ativo: true, estabilizacaoSeg: 60, confirmacaoSeg: 20, avisoPct: 5, bloqueioPct: 10, regasAprendizagem: 3, janelaAprendizagemSeg: 60, monitorizarCombinacoes: true, tendenciaAtiva: true, tendenciaPct: 3 }, monitorCombinacoes: {},
        filtroDpConfig: { seguidasAlarme: 2, intervaloMin: 10 }, fugaConfig: { ativo: true, limiar: 0.3, confirmacaoSeg: 60 },
        qualidadeConfig: { durante: 'rega', phRef: 6, phAcima: 0.5, phAbaixo: 0.5, phSeguranca: 4.5, difSondas: 0.5, ceMax: 3, ceMargem: 0.3, esperaSeg: 60, atrasoSeg: 300, acao: 'fertirrega', lembrarDias: 30, calibradoEm: agora - 12 * DIA, avisoCalibracaoEm: null, acido: { ativo: true, aut: 'AUT-01', boia: true, cicloSeg: 30, banda: 1, integralSeg: 300, maximo: 100, impulsoMinSeg: 2, alarme100Min: 10, caudalLh: 4 } },
        historicoRega: hist, historicoQualidade: qual, registoEventos: eventos, regasSetores: [], regasAbertas: {}, fertirregas: [], fertAbertas: {}, comandosAgroDR: [], execucoes: [], funcionamento: null,
        contadores: { nextAutIdNum: 4, nextBombaOrigemIdNum: 2, nextFiltroIdNum: 2, nextDepositoPrincipalIdNum: 2, nextBombaAuxIdNum: 2, nextBombaFertIdNum: 2, nextSensorIdNum: 8, nextTankId: 3, nextPressostatoIdNum: 2, nextSistemaIdNum: 2, nextInterligacaoIdNum: 2 }
      }
    };
  }

  /* ---------- a instalação: água, bombas, sondas ---------- */
  function Instalacao() {
    var i = this;
    i.cmd = {}; i.lido = {}; i.avarias = {}; i.seletor = 'automatico';
    i.nivel = 0.42; i.adubo = { 1: 0.8, 2: 0.65 }; i.filtroSujo = 0; i.ph = 6.1; i.ce = 0.8; i.temp = 52; i.pressostatoAte = 0; i.boia = { 1: {}, 2: {} };
    var ruido = function () { return 1 + (Math.random() - 0.5) * 0.012; };
    var CAP = 90; /* m³ do depósito */

    i.passo = function (dt, estado, t) {
      var c = function (x) { return !!i.cmd[x]; }, av = i.avarias, r = {};
      /* bomba do furo: enche o depósito, com a válvula do depósito aberta */
      var furo = c('BOMBA_ORIGEM_1_COMANDO') && !av.furoSeco, qFuro = furo && c('VALVULA_DEPOSITO_1_COMANDO') ? 26 : 0;
      i.nivel = Math.min(1, i.nivel + qFuro * dt / 3600 / CAP);
      if (av.depVazio) i.nivel = Math.max(0.03, i.nivel - dt * 0.012);
      if (i.nivel >= 0.92) i.cheio = true; else if (i.nivel <= 0.35) i.cheio = false; else if (i.cheio === undefined) i.cheio = true;
      r.DEPOSITO_ARM_1_RELE_NIVEL = i.cheio;
      r.BOMBA_ORIGEM_1_RELE_NIVEL = !av.furoSeco;
      r.BOMBA_ORIGEM_1_CONTACTOR = c('BOMBA_ORIGEM_1_COMANDO'); r.BOMBA_ORIGEM_1_AUTOMATICO = true;
      /* bomba de rega: o seletor do quadro manda mais do que o sistema */
      var rega = i.seletor === 'ligado' || (i.seletor === 'automatico' && c('BOMBA_AUX_1_COMANDO'));
      if (av.contactorColado) rega = true;
      if (av.bombaParada) rega = false;
      r.BOMBA_AUX_1_AUTOMATICO = i.seletor === 'automatico';
      r.BOMBA_AUX_1_CONTACTOR = i.seletor === 'ligado' || !!av.contactorColado || (i.seletor === 'automatico' && c('BOMBA_AUX_1_COMANDO'));
      r.BOMBA_AUX_1_RELE_NIVEL = i.nivel > 0.06;
      /* setores abertos com a válvula mestre aberta */
      var abertos = estado.setores.filter(function (s) { return c(s.tag) && s.mestres.every(c); });
      var q = 0, p = 0;
      abertos.forEach(function (s) { q += Q[s.n] || 12; p += P[s.n] || 3.1; });
      if (abertos.length) { p /= abertos.length; if (abertos.length > 1) { q *= 0.93; p *= 0.9; } } else p = 4.6;
      if (!rega) { q = 0; p = 0; }
      if (rega && i.nivel <= 0.02) { q = 0; p = 0.2; }
      if (av.fuga) { if (rega) { q = q * 1.24 + 1.5; p *= 0.76; } else q = 2.6; }
      if (av.valvulaParcial && rega && q) { q *= 0.8; p *= 1.14; }
      i.nivel = Math.max(0, i.nivel - q * dt / 3600 / CAP);
      /* filtro: a perda de carga cresce com o uso (muito depressa com a avaria) e cai com a limpeza */
      if (q > 0) i.filtroSujo += dt * (av.filtro ? 0.62 / 90 : 0.02 / 3600);
      if (av.filtro) i.filtroSujo = Math.min(0.66, i.filtroSujo);
      if (c('FILTRO_1_LIMPEZA_COMANDO')) { i.filtroSujo = Math.max(0, i.filtroSujo - dt * 0.05); if (i.filtroSujo < 0.05 && av.filtro) { delete av.filtro; if (i.aoMudarAvarias) i.aoMudarAvarias(); } }
      var dp = rega && q > 0 ? 0.14 + i.filtroSujo : 0;
      r.FILTRO_1_CAUDAL_SAIDA = arr(q * ruido(), 2); r.FILTRO_1_PRESSAO_SAIDA = arr(p * ruido(), 2);
      r.FILTRO_1_PRESSAO_ENTRADA = arr(r.FILTRO_1_PRESSAO_SAIDA + dp, 2);
      r.SENSOR_5_VALOR = rega ? arr(corrente(q) * ruido(), 2) : 0;
      /* fertirrega */
      var fert = c('BOMBA_FERT_1_COMANDO'), injeta = 0;
      if (av.fertParada) fert = false;
      r.BOMBA_FERT_1_CONTACTOR = fert; r.AGITADOR_1_CONTACTOR = c('AGITADOR_1_COMANDO') && !av.agitadorParado;
      [1, 2].forEach(function (n) {
        if (c('DEPOSITO_' + n + '_ENCHIMENTO_COMANDO')) i.adubo[n] = Math.min(1, i.adubo[n] + dt / 900);
        if (c('DEPOSITO_' + n + '_DESPEJO_COMANDO') && fert && i.adubo[n] > 0) { i.adubo[n] = Math.max(0, i.adubo[n] - dt / 2400); injeta = 1; }
        var b = i.boia[n];   /* uma boia só muda de posição depois de a água descer ou subir um pouco */
        b.cheia = i.adubo[n] >= (b.cheia ? 0.9 : 0.96); b.vazia = i.adubo[n] <= (b.vazia ? 0.1 : 0.05);
        r['DEPOSITO_' + n + '_BOIA_CHEIA'] = b.cheia; r['DEPOSITO_' + n + '_BOIA_VAZIA'] = b.vazia;
      });
      /* pH e condutividade: só mudam com água a passar */
      if (q > 0) {
        var acido = c('ACIDO_1_COMANDO') && !av.acidoVazio;
        i.ph += ((acido ? 3.6 : 7.5) - i.ph) * (1 - Math.exp(-dt / 110)); i.ce += ((injeta && rega ? 2 : 0.8) - i.ce) * (1 - Math.exp(-dt / 25));
      }
      r.SENSOR_6_VALOR = av.sondaPh ? 0 : arr(i.ph + (Math.random() - 0.5) * 0.03, 2); r.SENSOR_7_VALOR = arr(i.ce * ruido(), 2);
      r.ACIDO_1_BOIA_VAZIA = !!av.acidoVazio;
      r.PRESSOSTATO_1_CONTACTO = !av.pressostato;
      [1, 2, 3].forEach(function (n) { r['AUTOMATO_' + n + '_COMUNICACAO'] = av['aut' + n] ? 'falha' : 'ok'; });
      var alvo = av.calor ? 82 : 52; i.temp += (alvo - i.temp) * (1 - Math.exp(-dt / 20));
      i.ver = { q: q, p: p, nivel: i.nivel, rega: rega, furo: furo, enche: qFuro > 0 };
      return r;
    };
  }

  window.RegaSimNucleo = { Relogio: Relogio, Instalacao: Instalacao, configuracao: configuracao };
})();
