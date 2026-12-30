// RegaDR · dados da instalação num pedido de orçamento: valida o que o cliente escreveu
// e calcula as saídas, as entradas, os autómatos e as fontes, por local. Só o responsável vê a conta.

// ---------- equipamento usado (mudar aqui se passar a usar outro) ----------
export const EQUIPAMENTO = {
  automato: { nome: "Waveshare ESP32-S3-ETH-8DI-8RO", entradas: 8, saidas: 8 }, // sem entradas analógicas: os sensores são RS485. A versão "-C" tem CAN em vez de RS485 e não serve
  fonteDC: { nome: "Mean Well EDR-150-24 (24 V DC, 6,5 A)" }, // uma por local com autómatos ou sensores
  fonteAC: { nome: "Mauser 035-2478 (24 V AC, 2 A)", amperes: 2 }, // uma por local com válvulas de 24 V
  bobina: { arranque: 0.45, manutencao: 0.25 }, // amperes por válvula: o valor mais alto das fichas Rain Bird DV e HV. Acertar com a válvula usada
};
// válvulas abertas ao mesmo tempo que uma fonte aguenta, com a última ainda a arrancar
export const ABERTAS = Math.floor((EQUIPAMENTO.fonteAC.amperes - EQUIPAMENTO.bobina.arranque) / EQUIPAMENTO.bobina.manutencao) + 1;
const MAX = 50, MAX_LOCAIS = 12, MAX_RS485 = 1200; // metros de cabo RS485 (TI, SLLA272)

type Num = number | null;
export type Local = { nome: string; bombas: Num; valvulas: Num; distancia: Num; luz: string };
export type Instalacao = {
  origem: Num; depositos: Num; rega: Num; setores: Num; mestres: Num; filtros: Num; adubos: Num;
  limpeza: boolean; agitador: boolean; acido: boolean;
  bombas_tipo: string; bombas_potencia: string; quadro: string; valvulas_tipo: string; programador: string;
  sensores: string; caudal: Num; pressao: Num; nivel: Num; consumo: Num; ph: Num; ce: Num; pressostato: Num;
  sensores_outros: string; sensores_tem: string; locais: Local[];
};

const ESCOLHAS: Record<string, Record<string, string>> = {
  bombas_tipo: { mono: "Monofásicas (230 V)", tri: "Trifásicas (400 V)", ambas: "Há dos dois tipos" },
  quadro: { sim: "Já existe quadro com contactores", nao: "Não existe" },
  valvulas_tipo: { ac24: "24 V, ligadas à corrente", impulso: "De impulso, 9 ou 12 V (programador a pilhas)", outra: "Outra tensão", nenhuma: "Ainda não tem válvulas" },
  sensores: { sim: "Sim, indicou quais", aconselhar: "Quer que o aconselhem", nao: "Não pretende" },
  luz: { sim: "com eletricidade", nao: "sem eletricidade" },
};
const NUMEROS = ["origem", "depositos", "rega", "setores", "mestres", "filtros", "adubos", "caudal", "pressao", "nivel", "consumo", "ph", "ce", "pressostato"] as const;
const TEXTOS: Record<string, number> = { bombas_potencia: 160, programador: 120, sensores_outros: 200, sensores_tem: 300 };

const inteiro = (v: unknown, max = MAX): Num => {
  const t = String(v ?? "").trim();
  return /^\d{1,6}$/.test(t) ? Math.min(Number(t), max) : null;
};
// deno-lint-ignore no-control-regex
const frase = (v: unknown, max: number) => (typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "");
const opcao = (k: string, v: unknown) => (typeof v === "string" && Object.hasOwn(ESCOLHAS[k], v) ? v : "");

export function limparInstalacao(d: unknown): Instalacao | null {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const x = d as Record<string, unknown>, r: Record<string, unknown> = {};
  for (const k of NUMEROS) r[k] = inteiro(x[k]);
  for (const k of ["limpeza", "agitador", "acido"]) r[k] = x[k] === true;
  for (const k of ["bombas_tipo", "quadro", "valvulas_tipo", "sensores"]) r[k] = opcao(k, x[k]);
  for (const k in TEXTOS) r[k] = frase(x[k], TEXTOS[k]);
  r.locais = (Array.isArray(x.locais) ? x.locais : []).slice(0, MAX_LOCAIS).filter((l) => l && typeof l === "object")
    .map((l): Local => ({ nome: frase(l.nome, 60), bombas: inteiro(l.bombas), valvulas: inteiro(l.valvulas), distancia: inteiro(l.distancia, 100000), luz: opcao("luz", l.luz) }))
    .filter((l) => l.nome || l.bombas !== null || l.valvulas !== null || l.distancia !== null);
  return r as Instalacao;
}

const n = (v: Num) => v ?? 0;
const pl = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
const somar = (ps: [number, string, string][]) => ({ total: ps.reduce((t, p) => t + p[0], 0), texto: ps.filter((p) => p[0]).map((p) => pl(...p)).join(", ") || "nenhuma" });

export function calcular(i: Instalacao) {
  const bombas = n(i.origem) + n(i.rega), depositos = n(i.depositos), valvulas = n(i.setores) + n(i.mestres), fert = n(i.adubos) > 0 ? 1 : 0, avisos: string[] = [];

  // sensores: os que o cliente pediu ou, se quer conselho (ou não respondeu), os que o sistema aproveita nesta instalação
  const sugerido = i.sensores !== "sim" && i.sensores !== "nao";
  const nivel = bombas + depositos; // regra do sistema: um relé de nível por bomba e um por depósito de água, seja qual for a escolha do cliente
  const s = sugerido
    ? { caudal: 1, pressao: Math.max(1, n(i.filtros) * 2), nivel, consumo: bombas, ph: fert, ce: fert, pressostato: n(i.pressostato) }
    : i.sensores === "nao"
    ? { caudal: 0, pressao: 0, nivel, consumo: 0, ph: 0, ce: 0, pressostato: 0 }
    : { caudal: n(i.caudal), pressao: n(i.pressao), nivel, consumo: n(i.consumo), ph: n(i.ph), ce: n(i.ce), pressostato: n(i.pressostato) };
  if (i.sensores === "nao" && nivel) avisos.push(`Não quer sensores, mas contei ${pl(nivel, "relé de nível", "relés de nível")}: um por bomba e um por depósito de água, para as bombas não trabalharem sem água.`);
  if (i.sensores === "sim" && i.nivel !== null && i.nivel !== nivel) avisos.push(`Pediu ${i.nivel} de nível da água. Contei ${nivel}: um por bomba e um por depósito de água.`);
  if (i.acido && !s.ph) { s.ph = 1; avisos.push("Quer corrigir o pH com ácido, mas não pediu sonda de pH. Juntei uma, porque sem ela o sistema não doseia."); }

  const limpezas = i.limpeza ? n(i.filtros) : 0, agitador = i.agitador && fert ? 1 : 0, acido = i.acido ? 1 : 0;
  const saidas = somar([[n(i.setores), "válvula de setor", "válvulas de setor"], [n(i.mestres), "válvula mestre", "válvulas mestre"], [bombas, "bomba de água", "bombas de água"], [fert, "bomba de fertirrega", ""],
    [limpezas, "limpeza de filtro", "limpezas de filtro"], [n(i.adubos) * 2, "", "válvulas dos depósitos de adubo"], [agitador, "agitador", ""], [acido, "bomba doseadora de ácido", ""]]);
  const entradas = somar([[bombas + fert, "contacto de contactor", "contactos dos contactores"], [bombas + fert, "seletor em Automático", "seletores em Automático"], [bombas, "relé de nível de bomba", "relés de nível de bombas"], [depositos, "relé de nível de depósito", "relés de nível de depósitos"],
    [n(i.adubos) * 2, "", "sinais das boias de adubo (vazio e cheio)"], [agitador, "contactor do agitador", ""], [acido, "boia do ácido", ""], [s.pressostato, "pressóstato", "pressóstatos"]]);
  const medidas = somar([[s.caudal, "caudalímetro", "caudalímetros"], [s.pressao, "sensor de pressão", "sensores de pressão"], [s.consumo, "medidor do consumo elétrico", "medidores do consumo elétrico"], [s.ph, "sonda de pH", "sondas de pH"], [s.ce, "sonda de condutividade", "sondas de condutividade"]]);

  // ---------- por local: o principal é o primeiro, a casa de rega; leva tudo o que o cliente não pôs noutro lado ----------
  const ls = i.locais.length ? i.locais : [{ nome: "Tudo no mesmo local", bombas: null, valvulas: null, distancia: null, luz: "" } as Local];
  const p = 0;
  const nome = (k: number) => ls[k].nome || `Local ${k + 1}`;
  const bl = ls.map((l) => n(l.bombas)), vl = ls.map((l) => n(l.valvulas));
  const difere = (a: number, b: number, que: string) => { if (i.locais.length && ls.some((l) => (que === "bombas" ? l.bombas : l.valvulas) !== null) && a !== b) avisos.push(`As ${que} por local somam ${a}, mas o total indicado é ${b}. Confirme a distribuição.`); };
  difere(bl.reduce((a, b) => a + b, 0), bombas, "bombas"); difere(vl.reduce((a, b) => a + b, 0), valvulas, "válvulas");
  bl[p] += Math.max(0, bombas - bl.reduce((a, b) => a + b, 0)); vl[p] += Math.max(0, valvulas - vl.reduce((a, b) => a + b, 0));

  // o medidor do consumo de uma bomba fica junto dela, como o relé de nível; o resto fica no local principal
  const consumos = ls.map(() => 0); let porDistribuir = s.consumo;
  for (let k = 0; k < ls.length; k++) if (k !== p) { consumos[k] = Math.min(porDistribuir, bl[k]); porDistribuir -= consumos[k]; }
  consumos[p] += porDistribuir;
  const de24 = i.valvulas_tipo !== "impulso" && i.valvulas_tipo !== "outra"; // sem resposta, conta com 24 V, que são as mais comuns
  const total = { automatos: 0, fonteDC: 0, fonteAC: 0 };
  const locais = ls.map((l, k) => {
    const eu = k === p;
    const sa = vl[k] + bl[k] + (eu ? fert + limpezas + n(i.adubos) * 2 + agitador + acido : 0);
    // por bomba: contactor, seletor e relé de nível
    const en = bl[k] * 3 + (eu ? depositos + fert * 2 + n(i.adubos) * 2 + agitador + acido + s.pressostato : 0);
    const se = consumos[k] + (eu ? s.caudal + s.pressao + s.ph + s.ce : 0);
    const a = EQUIPAMENTO.automato, automatos = Math.max(Math.ceil(sa / a.saidas), Math.ceil(en / a.entradas));
    const v24 = (de24 ? vl[k] : 0) + (eu ? limpezas + n(i.adubos) * 2 : 0);
    const fonteDC = automatos || se ? 1 : 0, fonteAC = v24 ? 1 : 0;
    total.automatos += automatos; total.fonteDC += fonteDC; total.fonteAC += fonteAC;
    if (l.luz === "nao" && fonteDC + fonteAC) avisos.push(`${nome(k)}: não tem eletricidade. As fontes de 24 V precisam de 230 V: é preciso levar cabo até lá ou comandar as válvulas a partir de outro local.`);
    if (v24 > ABERTAS) avisos.push(`${nome(k)}: tem ${v24} válvulas de 24 V. Uma fonte chega se não abrirem mais de ${ABERTAS} ao mesmo tempo.`);
    if (n(l.distancia) > MAX_RS485) avisos.push(`${nome(k)}: está a ${l.distancia} m. O cabo RS485 vai, no máximo, até cerca de ${MAX_RS485} m.`);
    return { nome: nome(k), principal: eu, saidas: sa, entradas: en, sensores: se, automatos, fonteDC, fonteAC, livres: { saidas: automatos * a.saidas - sa, entradas: automatos * a.entradas - en } };
  });

  // ---------- o que convém confirmar ----------
  if (!i.locais.length) avisos.push("Não disse onde ficam as válvulas e as bombas. A conta é para tudo no mesmo local: cada local a mais precisa de, pelo menos, um autómato.");
  if (i.valvulas_tipo === "impulso") avisos.push("Válvulas de impulso: o RegaDR mantém o relé ligado enquanto o setor rega. Estas válvulas não servem com um relé simples nem com a fonte de 24 V AC, por isso não contei fonte para elas.");
  if (i.valvulas_tipo === "outra") avisos.push("As válvulas não são de 24 V: a fonte de 24 V AC não serve e não a contei para elas.");
  if (i.quadro === "nao") avisos.push("Não há quadro com contactores para as bombas: incluir no orçamento.");
  if (n(i.filtros) && s.pressao && s.pressao < n(i.filtros) * 2) avisos.push(`Para ver a obstrução em ${n(i.filtros) === 1 ? "1 filtro" : "cada um dos " + i.filtros + " filtros"} são precisos 2 sensores de pressão por filtro (entrada e saída). Pediu ${s.pressao}.`);
  if (i.sensores_tem) avisos.push(`O cliente já tem sensores: “${i.sensores_tem}”. Confirme se são RS485 (Modbus RTU). O autómato não tem entradas analógicas, por isso os de 4–20 mA ou 0–10 V não ligam diretamente.`);
  if (i.sensores_outros) avisos.push(`Pediu outro sensor: “${i.sensores_outros}”. Não entrou na conta: o painel só lê pressão, caudal, consumo elétrico, pH e condutividade.`);
  const falta: [boolean, string][] = [[i.origem === null && i.rega === null, "quantas bombas tem"], [i.setores === null, "quantos setores tem"], [i.filtros === null, "se tem filtros"], [!i.bombas_tipo && bombas > 0, "se as bombas são monofásicas ou trifásicas"],
    [!i.bombas_potencia && bombas > 0, "a potência das bombas"], [!i.quadro && bombas > 0, "se já há quadro elétrico"], [!i.valvulas_tipo, "o tipo de válvulas"], [!i.sensores, "se pretende sensores"], [i.locais.some((l) => l.distancia === null), "a distância de algum local"], [i.locais.some((l) => !l.luz), "se há eletricidade em todos os locais"]];
  const faltam = falta.filter((x) => x[0]).map((x) => x[1]);
  return { saidas, entradas, medidas, sugerido, sensores: s, locais, total, avisos, faltam };
}

// ---------- texto do e-mail ----------
export type Seccao = { titulo: string; linhas?: [string, string][]; pontos?: string[]; nota?: string };

// ---------- custo do material: as linhas vêm da tabela regadr.material ----------
export type Material = { nome: string; loja: string; por: string; quantidade: number; preco: string | number | null; visto_em: string | null };
const IVA = 1.23;
const euros = (centimos: number) => (centimos / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+,)/g, " ") + " €";
export function custear(i: Instalacao, material: Material[]) {
  const c = calcular(i), s = c.sensores, bombas = n(i.origem) + n(i.rega);
  const vezes: Record<string, number> = {
    instalacao: 1, local: c.total.fonteDC, automato: c.total.automatos, fonte_dc: c.total.fonteDC, fonte_ac: c.total.fonteAC, bomba: bombas, valvula: n(i.setores) + n(i.mestres),
    caudal: s.caudal, pressao: s.pressao, consumo: s.consumo, consumo_mono: i.bombas_tipo === "mono" ? s.consumo : 0, consumo_tri: i.bombas_tipo === "tri" ? s.consumo : 0, ph: s.ph, ce: s.ce, pressostato: s.pressostato,
    nivel: s.nivel, nivel_bomba: bombas, nivel_deposito: n(i.depositos), adubo: n(i.adubos), acido: i.acido ? 1 : 0, // "nivel": o que é igual nos dois relés
  };
  let total = 0; const linhas: [string, string][] = [], semPreco: string[] = [], datas: string[] = [];
  for (const m of material) {
    const q = (vezes[m.por] ?? 0) * m.quantidade; if (!q) continue;
    if (m.preco === null) { semPreco.push(`${q} × ${m.nome}`); continue; }
    const um = Math.round(Number(m.preco) * 100); total += um * q; if (m.visto_em) datas.push(m.visto_em);
    linhas.push([m.nome, `${q} × ${euros(um)} = ${euros(um * q)}${m.loja ? ` (${m.loja})` : ""}`]);
  }
  const tem = (k: string) => material.some((m) => m.por === k);
  const sensores: [string, string, string][] = [["caudal", "caudalímetro", "caudalímetros"], ["pressao", "sensor de pressão", "sensores de pressão"], ["ph", "sonda de pH", "sondas de pH"], ["ce", "sonda de condutividade", "sondas de condutividade"], ["pressostato", "pressóstato", "pressóstatos"],
    ["nivel_bomba", "relé de nível de bomba", "relés de nível de bombas"], ["nivel_deposito", "relé de nível de depósito", "relés de nível de depósitos"], ["adubo", "boia de depósito de adubo", "boias de depósitos de adubo"], ["acido", "boia do depósito de ácido", ""]];
  for (const [k, um, varios] of sensores) if (vezes[k] && !tem(k)) semPreco.push(pl(vezes[k], um, varios));
  // o medidor é diferente em bombas monofásicas e trifásicas
  if (s.consumo && !tem("consumo") && !(vezes.consumo_mono && tem("consumo_mono")) && !(vezes.consumo_tri && tem("consumo_tri")))
    semPreco.push(pl(s.consumo, "medidor do consumo elétrico", "medidores do consumo elétrico") + (tem("consumo_mono") || tem("consumo_tri") ? " (depende de as bombas serem monofásicas ou trifásicas)" : ""));
  return { total, semIva: Math.round(total / IVA), linhas, semPreco, datas: [...new Set(datas.sort())] };
}

export function resumirInstalacao(i: Instalacao, material: Material[] = []): Seccao[] {
  const c = calcular(i), q = (v: Num) => (v === null ? "não indicou" : String(v)), e = (k: string, v: string) => ESCOLHAS[k][v] ?? "não indicou", sn = (v: boolean) => (v ? "sim" : "não");
  const E = EQUIPAMENTO, vezes = (k: number, nome: string) => (k ? `${k} × ${nome}` : "nenhuma");
  const aInstalar = (l: typeof c.locais[number]) => [l.automatos ? `${pl(l.automatos, "autómato", "autómatos")} (livres: ${pl(l.livres.saidas, "saída", "saídas")} e ${pl(l.livres.entradas, "entrada", "entradas")})` : "", l.fonteDC ? "1 fonte de 24 V DC" : "", l.fonteAC ? "1 fonte de 24 V AC" : ""].filter(Boolean).join(", ") || "nada a instalar";
  const qtd: [string, Num][] = [["Caudal", i.caudal], ["Pressão", i.pressao], ["Nível da água", i.nivel], ["Consumo elétrico das bombas", i.consumo], ["pH", i.ph], ["Condutividade", i.ce], ["Proteção contra pressão alta", i.pressostato]];
  const detalhes: Seccao[] = [
    { titulo: "Água e bombas", linhas: [["Bombas de furo, poço ou rio", q(i.origem)], ["Depósitos de água", q(i.depositos)], ["Bombas de rega", q(i.rega)], ["Tipo de bombas", e("bombas_tipo", i.bombas_tipo)], ["Potência", i.bombas_potencia || "não indicou"], ["Quadro elétrico", e("quadro", i.quadro)]] },
    { titulo: "Rega e fertirrega", linhas: [["Setores de rega", q(i.setores)], ["Válvulas mestre", q(i.mestres)], ["Tipo de válvulas", e("valvulas_tipo", i.valvulas_tipo)], ["Filtros", q(i.filtros)], ["Limpeza automática dos filtros", sn(i.limpeza)], ["Depósitos de adubo", q(i.adubos)], ["Agitador", sn(i.agitador)], ["Corrigir o pH com ácido", sn(i.acido)], ["Programador que usa agora", i.programador || "não indicou"]] },
    { titulo: "Sensores", linhas: [["Pretende sensores", e("sensores", i.sensores)], ...(i.sensores === "sim" ? qtd.filter((x) => n(x[1])).map((x): [string, string] => [x[0], String(x[1])]) : []), ...(i.sensores_outros ? [["Outro", i.sensores_outros] as [string, string]] : []), ...(i.sensores_tem ? [["Já tem", i.sensores_tem] as [string, string]] : [])] },
  ];
  if (i.locais.length) detalhes.push({ titulo: "Locais", linhas: i.locais.map((l, k) => [l.nome || `Local ${k + 1}`, [`bombas: ${q(l.bombas)}`, `válvulas: ${q(l.valvulas)}`, l.distancia === null ? "distância: não indicou" : l.distancia ? `a ${l.distancia} m da casa de rega` : "", ESCOLHAS.luz[l.luz] ?? "eletricidade: não indicou"].filter(Boolean).join(", ")]) });
  const r: Seccao[] = [{
    titulo: "Autómatos e fontes",
    linhas: [["Autómatos", c.total.automatos ? vezes(c.total.automatos, E.automato.nome) : "nenhum"], ["Fontes dos autómatos", vezes(c.total.fonteDC, E.fonteDC.nome)], ["Fontes das válvulas", vezes(c.total.fonteAC, E.fonteAC.nome)],
      ["Saídas", `${c.saidas.total} (${c.saidas.texto})`], ["Entradas digitais", `${c.entradas.total} (${c.entradas.texto})`], ["Sensores RS485", `${c.medidas.total} (${c.medidas.texto})`],
      ...c.locais.map((l): [string, string] => [l.nome + (l.principal && c.locais.length > 1 ? " (principal)" : ""), `${pl(l.saidas, "saída", "saídas")}, ${pl(l.entradas, "entrada digital", "entradas digitais")}, ${pl(l.sensores, "sensor RS485", "sensores RS485")}: ${aInstalar(l)}`])],
    nota: "Estimativa a partir do que o cliente escreveu, sem folga para o futuro. " + (c.sugerido ? "Os sensores são uma sugestão, porque o cliente não os escolheu. " : "") + "Conta com um seletor Ligado/Automático/Desligado por bomba e com sensores RS485 (Modbus RTU), que ligam ao cabo de comunicação e não ocupam entradas do autómato. Contei uma fonte de 24 V DC por local e uma de 24 V AC por local com válvulas. Os sensores, a fertirrega e os filtros ficam no primeiro local. Junto de cada bomba ficam o medidor do consumo elétrico e o relé de nível dela. Cada depósito de água leva também um relé de nível, no primeiro local. Cada depósito de adubo leva uma boia, que dá o sinal de vazio e o de cheio.",
  }];
  const k = custear(i, material), dia = (d: string) => d.split("-").reverse().join("/");
  const visto = !k.datas.length ? "" : k.datas.length === 1 ? `, vistos em ${dia(k.datas[0])}` : `, vistos entre ${dia(k.datas[0])} e ${dia(k.datas.at(-1)!)}`;
  if (k.linhas.length) r.push({
    titulo: "Custo do material",
    linhas: [...k.linhas, ["Total com IVA", euros(k.total)], ["Total sem IVA", euros(k.semIva)], ...(k.semPreco.length ? [["Ainda sem preço", k.semPreco.join(", ")] as [string, string]] : [])],
    nota: `Preços de custo por unidade, com IVA${visto}. Confirme-os antes de responder ao cliente. Só conta o que está na tabela de material: cabo, quadro, contactores e montagem são à parte. Os portes também, salvo indicação.`,
  });
  if (c.avisos.length) r.push({ titulo: "A ter em conta", pontos: c.avisos });
  if (c.faltam.length) r.push({ titulo: "Falta perguntar ao cliente", pontos: c.faltam });
  return [...r, ...detalhes]; // primeiro a conclusão, depois o que o cliente escreveu
}
