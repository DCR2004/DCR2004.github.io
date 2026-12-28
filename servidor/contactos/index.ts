// RegaDR · recebe os pedidos do formulário do site: guarda-os na base de dados e avisa por e-mail.
// O mesmo ficheiro corre no Supabase (Edge Function "regadr-contacto") e num servidor próprio (Deno).
// As senhas vêm de variáveis de ambiente e nunca ficam neste ficheiro. Ver LEIA-ME.md.
import postgres from "npm:postgres@3.4.5";
import nodemailer from "npm:nodemailer@6.9.16";
import { type Instalacao, limparInstalacao, type Material, resumirInstalacao, type Seccao } from "./orcamento.ts";

const env = (k: string, omissao = "") => Deno.env.get(k) ?? omissao;
const ORIGENS = env("REGADR_ORIGENS", "https://dcr2004.github.io").split(",").map((x) => x.trim());
const CONTA = env("SMTP_UTILIZADOR");
const PARA = env("REGADR_EMAIL_PARA") || CONTA; // sem mais nada, o aviso vai para a própria conta que envia
const SERVIDOR = env("SMTP_SERVIDOR") || (/@(gmail|googlemail)\.com$/i.test(CONTA) ? "smtp.gmail.com" : "");
const MESES = Number(env("REGADR_MESES", "24"));
const LIGACAO = env("REGADR_BD") || env("SUPABASE_DB_URL");
const sql = postgres(LIGACAO, { max: 2, prepare: false, idle_timeout: 20 });

const porta = Number(env("SMTP_PORTA", "465"));
const correio = PARA && SERVIDOR && (!CONTA || env("SMTP_SENHA"))
  ? nodemailer.createTransport({
    host: SERVIDOR, port: porta, secure: porta === 465,
    auth: CONTA ? { user: CONTA, pass: env("SMTP_SENHA").replace(/\s+/g, "") } : undefined, // o Gmail mostra a palavra-passe de aplicação com espaços
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  })
  : null;

const LIMITES: Record<string, number> = { assunto: 60, nome: 120, email: 200, telefone: 30, localidade: 120, setores: 4, mensagem: 4000 };
const linha = (v: unknown, k: string) => {
  const t = typeof v === "string" ? v.normalize("NFC") : "";
  // deno-lint-ignore no-control-regex
  const limpo = k === "mensagem" ? t.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ") : t.replace(/[\u0000-\u001f\u007f]/g, " ");
  return limpo.trim().slice(0, LIMITES[k]);
};

async function resumo(req: Request, info?: Deno.ServeHandlerInfo) {
  const rede = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() ||
    (info?.remoteAddr as Deno.NetAddr | undefined)?.hostname || "?";
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode((env("REGADR_SAL") || LIGACAO) + rede));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
}

// O e-mail: em texto simples e, com os mesmos dados, em HTML com tabelas.
const html = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function escrever(p: Record<string, unknown>, material: Material[]) {
  const t = (k: string) => String(p[k] ?? ""), inst = p.instalacao as Instalacao | null;
  const partes: Seccao[] = [{ titulo: "Cliente", linhas: [["Nome", t("nome")], ["E-mail", t("email")], ["Telefone", t("telefone") || "não indicou"], ["Concelho", t("localidade") || "não indicou"]] }];
  if (!inst && t("setores")) partes[0].linhas!.push(["Setores de rega", t("setores")]);
  if (t("mensagem")) partes.push({ titulo: "Mensagem", nota: t("mensagem") });
  if (inst) partes.push(...resumirInstalacao(inst, material));
  const fim = `Pedido n.º ${p.id}. Para responder ao cliente, basta responder a este e-mail.`;
  const text = partes.map((s) => [s.titulo.toUpperCase(), ...(s.linhas ?? []).map(([a, b]) => `${a}: ${b}`), ...(s.pontos ?? []).map((x) => `- ${x}`), ...(s.nota ? [s.nota] : [])].join("\n")).concat(fim).join("\n\n");
  const cel = "padding:7px 14px 7px 0;border-top:1px solid #cfdcdc;vertical-align:top;text-align:left";
  const corpo = partes.map((s) => `<h2 style="font-size:18px;margin:28px 0 6px">${html(s.titulo)}</h2>` +
    (s.linhas?.length ? `<table style="border-collapse:collapse;width:100%">${s.linhas.map(([a, b]) => `<tr><th style="${cel};width:34%;font-weight:600">${html(a)}</th><td style="${cel}">${html(b)}</td></tr>`).join("")}</table>` : "") +
    (s.pontos?.length ? `<ul style="margin:6px 0;padding-left:20px">${s.pontos.map((x) => `<li style="margin:5px 0">${html(x)}</li>`).join("")}</ul>` : "") +
    (s.nota ? `<p style="margin:8px 0;white-space:pre-line">${html(s.nota)}</p>` : "")).join("");
  return { text, html: `<!DOCTYPE html><html lang="pt"><body style="font:16px/1.5 Arial,sans-serif;margin:0;padding:16px"><div style="max-width:720px">${corpo}<p style="margin-top:28px">${html(fim)}</p></div></body></html>` };
}

// Envia os avisos por enviar (o de agora e os que tenham falhado nos últimos 7 dias).
async function avisar() {
  if (!correio) return;
  const ps = await sql`select * from regadr.contactos where estado = 'novo' and avisado_em is null
    and criado_em > now() - interval '7 days' order by id desc limit 5`;
  // sem a tabela dos preços, o e-mail segue na mesma, sem o custo
  const material = ps.some((p) => p.instalacao)
    ? await sql<Material[]>`select nome, loja, por, quantidade, preco, to_char(visto_em, 'YYYY-MM-DD') as visto_em from regadr.material order by ordem, id`.catch((e) => { console.error("material:", (e as Error).message); return []; })
    : [];
  for (const p of ps) {
    // marca antes de enviar, para dois pedidos ao mesmo tempo não mandarem o mesmo aviso
    const meu = await sql`update regadr.contactos set avisado_em = now() where id = ${p.id} and avisado_em is null returning id`;
    if (!meu.length) continue;
    try {
      await correio.sendMail({
        from: { name: "Site RegaDR", address: env("SMTP_DE") || CONTA },
        to: PARA, replyTo: { name: p.nome, address: p.email },
        subject: `RegaDR: ${p.assunto} (${p.nome})`,
        ...escrever(p, material),
      });
      await sql`update regadr.contactos set aviso_erro = null where id = ${p.id}`;
    } catch (e) {
      const t = String((e as Error).message ?? e).slice(0, 300);
      console.error("aviso por e-mail falhou:", t);
      await sql`update regadr.contactos set avisado_em = null, aviso_erro = ${t} where id = ${p.id}`;
    }
  }
}

export async function tratar(req: Request, info?: Deno.ServeHandlerInfo): Promise<Response> {
  const origem = req.headers.get("origin") ?? "", permitida = ORIGENS.includes(origem);
  const cab = {
    "Content-Type": "application/json; charset=utf-8", "Vary": "Origin", "Cache-Control": "no-store",
    ...(permitida ? { "Access-Control-Allow-Origin": origem, "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } : {}),
  };
  const sair = (estado: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status: estado, headers: cab });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cab });
  if (req.method !== "POST" && req.method !== "GET") return sair(405, { ok: false });
  if (!permitida) return sair(403, { ok: false, erro: "Pedido recusado." });
  // o site pergunta se a base de dados está a responder, antes de o visitante escrever
  if (req.method === "GET") {
    try { await sql`select 1 from regadr.contactos limit 1`; return sair(200, { ok: true, correio: !!correio }); }
    catch (e) { console.error("base de dados:", (e as Error).message); return sair(503, { ok: false }); }
  }
  if (Number(req.headers.get("content-length") ?? 0) > 20000) return sair(413, { ok: false, erro: "A mensagem é demasiado longa." });

  let d: Record<string, unknown>;
  try {
    const t = await req.text();
    if (t.length > 20000) return sair(413, { ok: false, erro: "A mensagem é demasiado longa." });
    d = JSON.parse(t); if (!d || typeof d !== "object") throw 0;
  } catch { return sair(400, { ok: false, erro: "Pedido inválido." }); }

  // robôs: preencheram o campo escondido ou foram depressa demais. Recebem "ok" e nada é guardado.
  if (d.pagina || Number(d.demora) < 2500) return sair(200, { ok: true });

  const v = Object.fromEntries(Object.keys(LIMITES).map((k) => [k, linha(d[k], k)]));
  if (!v.nome) return sair(400, { ok: false, erro: "Falta o nome." });
  if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/.test(v.email)) return sair(400, { ok: false, erro: "O e-mail não está completo." });
  // no pedido de orçamento, os dados da instalação chegam: a mensagem é opcional
  const inst = v.assunto === "Orçamento" ? limparInstalacao(d.instalacao) : null;
  if (inst && !inst.setores) return sair(400, { ok: false, erro: "Diga quantos setores de rega tem ou quer ter." });
  if (inst) v.setores = String(inst.setores);
  if (!inst && v.mensagem.length < 10) return sair(400, { ok: false, erro: "Escreva uma mensagem um pouco maior." });

  try {
    const quem = await resumo(req, info);
    const [n] = await sql`select count(*) filter (where origem = ${quem})::int as meus, count(*)::int as todos
      from regadr.contactos where criado_em > now() - interval '1 hour'`;
    if (n.meus >= 5 || n.todos >= 60) return sair(429, { ok: false, erro: "Recebemos muitos pedidos seguidos. Tente de novo daqui a uma hora." });
    const suspeito = (v.mensagem.match(/https?:\/\//gi) ?? []).length > 3;
    await sql`insert into regadr.contactos (estado, assunto, nome, email, telefone, localidade, setores, mensagem, instalacao, origem)
      values (${suspeito ? "suspeito" : "novo"}, ${v.assunto || "Informações"}, ${v.nome}, ${v.email}, ${v.telefone}, ${v.localidade}, ${v.setores}, ${v.mensagem}, ${inst ? sql.json(inst as unknown as postgres.JSONValue) : null}, ${quem})`;
    // limpeza: resumos de rede com mais de 1 dia e pedidos fora do prazo
    await sql`update regadr.contactos set origem = null where origem is not null and criado_em < now() - interval '1 day'`;
    await sql`delete from regadr.contactos where criado_em < now() - make_interval(months => ${MESES})`;
  } catch (e) {
    console.error("base de dados:", (e as Error).message);
    return sair(500, { ok: false, erro: "Não foi possível guardar o pedido. Tente de novo daqui a pouco." });
  }
  // o pedido já está guardado: se o e-mail falhar, o cliente não perde nada e o aviso é repetido
  await avisar().catch((e) => console.error("aviso:", (e as Error).message));
  return sair(200, { ok: true });
}

// No Supabase a porta é dada pelo serviço; num servidor próprio, PORTA e ENDERECO escolhem onde escuta.
const p = env("PORTA");
if (p) Deno.serve({ port: Number(p), hostname: env("ENDERECO", "127.0.0.1") }, tratar);
else Deno.serve(tratar);
