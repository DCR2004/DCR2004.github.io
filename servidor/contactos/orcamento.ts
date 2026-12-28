// RegaDR · dados da instalação num pedido de orçamento: valida o que o cliente escreveu
// e calcula as saídas, as entradas e os autómatos, por local. Só o responsável vê a conta.

// ---------- módulos usados (mudar aqui se passar a usar outros) ----------
export const MODULOS = {
  misto: { nome: "Waveshare 26244 (8 entradas + 8 saídas)", entradas: 8, saidas: 8 }, // cada saída aciona um relé; cada entrada recebe o contacto por um relé
  reles: { nome: "Módulo de 8 relés RS485 (7–36 V)", saidas: 8 },
  analogico: { nome: "Waveshare Analog Input 8CH (8 entradas analógicas)", canais: 8 },
};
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
  const bombas = n(i.origem) + n(i.rega), valvulas = n(i.setores) + n(i.mestres), fert = n(i.adubos) > 0 ? 1 : 0, avisos: string[] = [];

  // sensores: os que o cliente pediu ou, se quer conselho (ou não respondeu), os que o sistema aproveita nesta instalação
  const sugerido = i.sensores !== "sim" && i.sensores !== "nao";
  const s = sugerido
    ? { caudal: 1, pressao: Math.max(1, n(i.filtros) * 2), nivel: n(i.origem) + n(i.depositos), consumo: bombas, ph: fert, ce: fert, pressostato: n(i.pressostato) }
    : i.sensores === "nao"
    ? { caudal: 0, pressao: 0, nivel: 0, consumo: 0, ph: 0, ce: 0, pressostato: 0 }
    : { caudal: n(i.caudal), pressao: n(i.pressao), nivel: n(i.nivel), consumo: n(i.consumo), ph: n(i.ph), ce: n(i.ce), pressostato: n(i.pressostato) };
  if (i.acido && !s.ph) { s.ph = 1; avisos.push("Quer corrigir o pH com ácido, mas não pediu sonda de pH. Juntei uma, porque sem ela o sistema não doseia."); }

  const limpezas = i.limpeza ? n(i.filtros) : 0, agitador = i.agitador && fert ? 1 : 0, acido = i.acido ? 1 : 0;
  const saidas = somar([[n(i.setores), "válvula de setor", "válvulas de setor"], [n(i.mestres), "válvula mestre", "válvulas mestre"], [bombas, "bomba de água", "bombas de água"], [fert, "bomba de fertirrega", ""],
    [limpezas, "limpeza de filtro", "limpezas de filtro"], [n(i.adubos) * 2, "", "válvulas dos depósitos de adubo"], [agitador, "agitador", ""], [acido, "bomba doseadora de ácido", ""]]);
  const entradas = somar([[bombas + fert, "contacto de contactor", "contactos dos contactores"], [bombas + fert, "seletor em Automático", "seletores em Automático"], [s.nivel, "relé de nível", "relés de nível"],
    [n(i.adubos) * 2, "", "boias dos depósitos de adubo"], [agitador, "contactor do agitador", ""], [acido, "boia do ácido", ""], [s.pressostato, "pressóstato", "pressóstatos"]]);
  const medidas = somar([[s.caudal, "caudalímetro", "caudalímetros"], [s.pressao, "sensor de pressão", "sensores de pressão"], [s.consumo, "medidor do consumo elétrico", "medidores do consumo elétrico"], [s.ph, "sonda de pH", "sondas de pH"], [s.ce, "sonda de condutividade", "sondas de condutividade"]]);

  // ---------- por local: o principal é o que tem mais bombas; leva tudo o que o cliente não pôs noutro lado ----------
  const ls = i.locais.length ? i.locais : [{ nome: "Tudo no mesmo local", bombas: null, valvulas: null, distancia: null, luz: "" } as Local];
  const p = ls.reduce((m, l, k) => (n(l.bombas) > n(ls[m].bombas) ? k : m), 0);
  const nome = (k: number) => ls[k].nome || `Local ${k + 1}`;
  const bl = ls.map((l) => n(l.bombas)), vl = ls.map((l) => n(l.valvulas));
  const difere = (a: number, b: number, que: string) => { if (i.locais.length && ls.some((l) => (que === "bombas" ? l.bombas : l.valvulas) !== null) && a !== b) avisos.push(`As ${que} por local somam ${a}, mas o total indicado é ${b}. Confirme a distribuição.`); };
  difere(bl.reduce((a, b) => a + b, 0), bombas, "bombas"); difere(vl.reduce((a, b) => a + b, 0), valvulas, "válvulas");
  bl[p] += Math.max(0, bombas - bl.reduce((a, b) => a + b, 0)); vl[p] += Math.max(0, valvulas - vl.reduce((a, b) => a + b, 0));

  // o medidor e o relé de nível de uma bomba ficam junto dela; o resto fica no local principal
  const repartir = (total: number, primeiro: boolean) => {
    const r = ls.map(() => 0); let falta = total;
    const ordem = ls.map((_, k) => k).filter((k) => k !== p); if (primeiro) ordem.unshift(p);
    for (const k of ordem) { r[k] = Math.min(falta, bl[k]); falta -= r[k]; }
    r[p] += falta; return r;
  };
  const niveis = repartir(s.nivel, false), consumos = repartir(s.consumo, false);
  const total = { misto: 0, reles: 0, analogico: 0 };
  const locais = ls.map((l, k) => {
    const eu = k === p;
    const sa = vl[k] + bl[k] + (eu ? fert + limpezas + n(i.adubos) * 2 + agitador + acido : 0);
    const en = bl[k] * 2 + niveis[k] + (eu ? fert * 2 + n(i.adubos) * 2 + agitador + acido + s.pressostato : 0);
    const an = consumos[k] + (eu ? s.caudal + s.pressao + s.ph + s.ce : 0);
    const misto = Math.ceil(en / MODULOS.misto.entradas), reles = Math.ceil(Math.max(0, sa - misto * MODULOS.misto.saidas) / MODULOS.reles.saidas), analogico = Math.ceil(an / MODULOS.analogico.canais);
    total.misto += misto; total.reles += reles; total.analogico += analogico;
    if (l.luz === "nao" && sa + en + an) avisos.push(`${nome(k)}: não tem eletricidade. O autómato e as válvulas precisam de alimentação própria ou de cabo.`);
    if (n(l.distancia) > MAX_RS485) avisos.push(`${nome(k)}: está a ${l.distancia} m. O cabo RS485 vai, no máximo, até cerca de ${MAX_RS485} m.`);
    return { nome: nome(k), principal: eu, saidas: sa, entradas: en, analogicas: an, modulos: { misto, reles, analogico } };
  });
  const auxiliares = locais.reduce((t, l) => t + Math.min(l.saidas, l.modulos.misto * MODULOS.misto.saidas) + l.entradas, 0);

  // ---------- o que convém confirmar ----------
  if (!i.locais.length) avisos.push("Não disse onde ficam as válvulas e as bombas. A conta é para tudo no mesmo local: cada local a mais precisa de, pelo menos, um autómato.");
  if (i.valvulas_tipo === "impulso") avisos.push("Válvulas de impulso: o RegaDR mantém o relé ligado enquanto o setor rega. Estas válvulas não servem com um relé simples nem com o transformador de 24 V.");
  if (i.valvulas_tipo === "outra") avisos.push("As válvulas não são de 24 V: o transformador habitual pode não servir.");
  if (i.quadro === "nao") avisos.push("Não há quadro com contactores para as bombas: incluir no orçamento.");
  if (n(i.filtros) && s.pressao && s.pressao < n(i.filtros) * 2) avisos.push(`Para ver a obstrução em ${n(i.filtros) === 1 ? "1 filtro" : "cada um dos " + i.filtros + " filtros"} são precisos 2 sensores de pressão por filtro (entrada e saída). Pediu ${s.pressao}.`);
  if (i.sensores_outros) avisos.push(`Pediu outro sensor: “${i.sensores_outros}”. Não entrou na conta: o painel só lê pressão, caudal, consumo elétrico, pH e condutividade.`);
  const falta: [boolean, string][] = [[i.origem === null && i.rega === null, "quantas bombas tem"], [i.setores === null, "quantos setores tem"], [i.filtros === null, "se tem filtros"], [!i.bombas_tipo && bombas > 0, "se as bombas são monofásicas ou trifásicas"],
    [!i.bombas_potencia && bombas > 0, "a potência das bombas"], [!i.quadro && bombas > 0, "se já há quadro elétrico"], [!i.valvulas_tipo, "o tipo de válvulas"], [!i.sensores, "se pretende sensores"], [i.locais.some((l) => l.distancia === null), "a distância de algum local"], [i.locais.some((l) => !l.luz), "se há eletricidade em todos os locais"]];
  const faltam = falta.filter((x) => x[0]).map((x) => x[1]);
  return { saidas, entradas, medidas, sugerido, sensores: s, locais, total, auxiliares, avisos, faltam };
}

// ---------- texto do e-mail ----------
export type Seccao = { titulo: string; linhas?: [string, string][]; pontos?: string[]; nota?: string };
export function resumirInstalacao(i: Instalacao): Seccao[] {
  const c = calcular(i), q = (v: Num) => (v === null ? "não indicou" : String(v)), e = (k: string, v: string) => ESCOLHAS[k][v] ?? "não indicou", sn = (v: boolean) => (v ? "sim" : "não");
  const mods = (m: { misto: number; reles: number; analogico: number }) => (["misto", "reles", "analogico"] as const).filter((k) => m[k]).map((k) => `${m[k]} × ${MODULOS[k].nome}`).join(" + ") || "nenhum";
  const qtd: [string, Num][] = [["Caudal", i.caudal], ["Pressão", i.pressao], ["Nível da água", i.nivel], ["Consumo elétrico das bombas", i.consumo], ["pH", i.ph], ["Condutividade", i.ce], ["Proteção contra pressão alta", i.pressostato]];
  const detalhes: Seccao[] = [
    { titulo: "Água e bombas", linhas: [["Bombas de furo, poço ou rio", q(i.origem)], ["Depósitos de água", q(i.depositos)], ["Bombas de rega", q(i.rega)], ["Tipo de bombas", e("bombas_tipo", i.bombas_tipo)], ["Potência", i.bombas_potencia || "não indicou"], ["Quadro elétrico", e("quadro", i.quadro)]] },
    { titulo: "Rega e fertirrega", linhas: [["Setores de rega", q(i.setores)], ["Válvulas mestre", q(i.mestres)], ["Tipo de válvulas", e("valvulas_tipo", i.valvulas_tipo)], ["Filtros", q(i.filtros)], ["Limpeza automática dos filtros", sn(i.limpeza)], ["Depósitos de adubo", q(i.adubos)], ["Agitador", sn(i.agitador)], ["Corrigir o pH com ácido", sn(i.acido)], ["Programador que usa agora", i.programador || "não indicou"]] },
    { titulo: "Sensores", linhas: [["Pretende sensores", e("sensores", i.sensores)], ...(i.sensores === "sim" ? qtd.filter((x) => n(x[1])).map((x): [string, string] => [x[0], String(x[1])]) : []), ...(i.sensores_outros ? [["Outro", i.sensores_outros] as [string, string]] : []), ...(i.sensores_tem ? [["Já tem", i.sensores_tem] as [string, string]] : [])] },
  ];
  if (i.locais.length) detalhes.push({ titulo: "Locais", linhas: i.locais.map((l, k) => [l.nome || `Local ${k + 1}`, [`bombas: ${q(l.bombas)}`, `válvulas: ${q(l.valvulas)}`, l.distancia === null ? "distância: não indicou" : l.distancia ? `a ${l.distancia} m da casa de rega` : "", ESCOLHAS.luz[l.luz] ?? "eletricidade: não indicou"].filter(Boolean).join(", ")]) });
  const r: Seccao[] = [{
    titulo: "Para escolher os autómatos",
    linhas: [["Saídas", `${c.saidas.total} (${c.saidas.texto})`], ["Entradas digitais", `${c.entradas.total} (${c.entradas.texto})`], ["Entradas analógicas", `${c.medidas.total} (${c.medidas.texto})`],
      ...(c.locais.length > 1 ? c.locais.map((l): [string, string] => [l.nome + (l.principal ? " (principal)" : ""), `${pl(l.saidas, "saída", "saídas")}, ${pl(l.entradas, "entrada digital", "entradas digitais")}, ${pl(l.analogicas, "analógica", "analógicas")}: ${mods(l.modulos)}`]) : []),
      ["Total de módulos", mods(c.total)], ...(c.total.misto ? [["Relés auxiliares do 26244", `${c.auxiliares} (um por cada saída e entrada usada)`] as [string, string]] : [])],
    nota: "Estimativa a partir do que o cliente escreveu, sem folga para o futuro. " + (c.sugerido ? "Os sensores são uma sugestão, porque o cliente não os escolheu. " : "") + "Conta com um seletor Ligado/Automático/Desligado por bomba e com sensores de 4–20 mA, ligados no local principal. Os medidores do consumo elétrico e os relés de nível ficam junto das bombas.",
  }];
  if (c.avisos.length) r.push({ titulo: "A ter em conta", pontos: c.avisos });
  if (c.faltam.length) r.push({ titulo: "Falta perguntar ao cliente", pontos: c.faltam });
  return [...r, ...detalhes]; // primeiro a conclusão, depois o que o cliente escreveu
}
