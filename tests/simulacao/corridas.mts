// Condicoes de corrida: o que acontece quando dois usuarios (ou um clique duplo, ou duas
// abas) disparam a mesma acao no mesmo instante. Confere o banco depois de cada rajada.
// Uso: npx tsx tests/simulacao/corridas.mts
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@libsql/client";
import { hojeNaEscola } from "../../src/domain/datas";
import { ADMIN, OPERADOR, OPERADOR2, acao, acaoFormulario, login, pagina } from "./comum";

const db = createClient({ url: process.env.SIM_DATABASE_URL ?? "file:./prisma/sim.db" });
const HOJE = hojeNaEscola();
type Situacao = "OK" | "FALHA" | "AVISO";
const resultados: Array<{ id: string; titulo: string; situacao: Situacao; detalhe: string }> = [];
function registrar(id: string, titulo: string, situacao: Situacao, detalhe = "") {
  resultados.push({ id, titulo, situacao, detalhe });
  console.log(`[${situacao.padEnd(5)}] ${id} ${titulo}${detalhe ? ` -- ${detalhe}` : ""}`);
}
const ok = (v: unknown) => (v as { ok?: boolean } | undefined)?.ok === true;
const ip = () => `198.51.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

async function um<T = Record<string, unknown>>(sql: string, args: unknown[] = []): Promise<T> {
  return (await db.execute({ sql, args: args as never })).rows[0] as T;
}

async function liquidoDaEntrega(data: string) {
  const r = await um<{ s: number | null }>(
    `SELECT SUM(m.quantidade) s FROM MovimentacaoEstoque m JOIN Entrega e ON e.id = m.entregaId
     WHERE e.data = ? AND m.tipo IN ('SAIDA_ENTREGA','ESTORNO')`,
    [data],
  );
  return Number(r.s ?? 0);
}

async function saldoDoLote(id: string) {
  const r = await um<{ s: number | null }>(
    `SELECT SUM(quantidade) s FROM MovimentacaoEstoque WHERE loteId = ?`,
    [id],
  );
  return Number(r.s ?? 0);
}

/** Volta a entrega de hoje para PLANEJADA (estornando), para a proxima rajada. */
async function reiniciarHoje(admin: string) {
  await acao("alterarStatusAcao", [{ data: HOJE, status: "PLANEJADA" }], { cookie: admin });
}

async function registroSimultaneo(cookies: string[], admin: string) {
  const e = await um<{ status: string } | undefined>(`SELECT status FROM Entrega WHERE data = ?`, [
    HOJE,
  ]);
  if (!e) {
    registrar(
      "C01",
      "Registrar entrega de hoje em 6 abas ao mesmo tempo",
      "AVISO",
      "sem entrega hoje; pulado",
    );
    return;
  }
  await reiniciarHoje(admin);
  const antes = await liquidoDaEntrega(HOJE);
  const q = 250;
  const rs = await Promise.all(
    cookies.map((cookie) =>
      acao("registrarEntregaAcao", [{ data: HOJE, quantidadePrincipal: q, quantidadeBebida: q }], {
        cookie,
      }),
    ),
  );
  const depois = await liquidoDaEntrega(HOJE);
  const baixado = antes - depois;
  const aceitas = rs.filter((r) => ok(r.valor)).length;
  registrar(
    "C01",
    "Registrar entrega de hoje em 6 abas/usuarios ao mesmo tempo baixa o estoque uma vez so",
    baixado === 2 * q ? "OK" : "FALHA",
    `esperado ${2 * q} unidades, baixado ${baixado}; ${aceitas} de ${rs.length} respostas de sucesso`,
  );

  // Clique duplo em "Marcar como entregue" pelo painel (alterarStatus).
  await reiniciarHoje(admin);
  const a2 = await liquidoDaEntrega(HOJE);
  const config = await um<{ n: number }>(`SELECT alunosAtendidosPorDia n FROM Configuracao`);
  const rs2 = await Promise.all(
    cookies.map((cookie) =>
      acao("alterarStatusAcao", [{ data: HOJE, status: "ENTREGUE" }], { cookie }),
    ),
  );
  const baixado2 = a2 - (await liquidoDaEntrega(HOJE));
  registrar(
    "C02",
    "Clique duplo/simultaneo em 'Entregue' baixa o estoque uma vez so",
    baixado2 === 2 * Number(config.n) ? "OK" : "FALHA",
    `esperado ${2 * Number(config.n)}, baixado ${baixado2}; ${rs2.filter((r) => ok(r.valor)).length} sucessos`,
  );

  // Marcar e desmarcar ao mesmo tempo, varias vezes: o estoque tem que bater com o status.
  for (let i = 0; i < 4; i++) {
    await Promise.all([
      acao("alterarStatusAcao", [{ data: HOJE, status: "ENTREGUE" }], { cookie: cookies[0] }),
      acao("alterarStatusAcao", [{ data: HOJE, status: "PLANEJADA" }], { cookie: cookies[1] }),
      acao("alterarStatusAcao", [{ data: HOJE, status: "ENTREGUE" }], { cookie: cookies[2] }),
    ]);
  }
  const fim = await um<{ status: string; qp: number | null; qb: number | null }>(
    `SELECT status, quantidadePrincipal qp, quantidadeBebida qb FROM Entrega WHERE data = ?`,
    [HOJE],
  );
  const liq = -(await liquidoDaEntrega(HOJE));
  const esperado = fim.status === "ENTREGUE" ? Number(fim.qp ?? 0) + Number(fim.qb ?? 0) : 0;
  registrar(
    "C03",
    "Marcar/desmarcar 'Entregue' em paralelo deixa estoque coerente com o status",
    liq === esperado ? "OK" : "FALHA",
    `status ${fim.status}, baixa liquida ${liq}, esperada ${esperado}`,
  );
  await reiniciarHoje(admin);
}

async function loteComSaldo(minimo: number, pular: string[] = []) {
  const r = await db.execute(
    `SELECT l.id, i.nome, (SELECT SUM(quantidade) FROM MovimentacaoEstoque m WHERE m.loteId = l.id) saldo
     FROM Lote l JOIN Item i ON i.id = l.itemId ORDER BY saldo DESC`,
  );
  return r.rows.find((x) => Number(x.saldo) >= minimo && !pular.includes(String(x.id))) as
    { id: string; nome: string; saldo: number } | undefined;
}

async function descarteSimultaneo(admin: string, op: string) {
  const lote = await loteComSaldo(50);
  if (!lote) return registrar("C04", "Descarte simultaneo", "AVISO", "sem lote com saldo");
  const saldo = await saldoDoLote(lote.id);
  const rs = await Promise.all(
    [admin, op, admin, op, admin].map((cookie) =>
      acao(
        "descartarLoteAcao",
        [{ loteId: lote.id, quantidade: saldo, motivo: "AVARIADO", observacao: "simulacao" }],
        { cookie },
      ),
    ),
  );
  const fim = await saldoDoLote(lote.id);
  registrar(
    "C04",
    "Descartar todo o saldo de um lote em 5 abas ao mesmo tempo nao deixa saldo negativo",
    fim >= 0 ? "OK" : "FALHA",
    `saldo ${saldo} -> ${fim}; ${rs.filter((r) => ok(r.valor)).length} descartes aceitos`,
  );

  const lote2 = await loteComSaldo(50, [lote.id]);
  if (!lote2) return;
  const s2 = await saldoDoLote(lote2.id);
  const rs2 = await Promise.all(
    Array.from({ length: 5 }, () =>
      acao(
        "ajustarEstoqueAcao",
        [{ loteId: lote2.id, quantidade: -s2, motivo: "Contagem fisica" }],
        { cookie: admin },
      ),
    ),
  );
  const f2 = await saldoDoLote(lote2.id);
  registrar(
    "C05",
    "Ajuste negativo do saldo inteiro em 5 abas nao deixa saldo negativo",
    f2 >= 0 ? "OK" : "FALHA",
    `saldo ${s2} -> ${f2}; ${rs2.filter((r) => ok(r.valor)).length} ajustes aceitos`,
  );
}

async function avaliacaoDupla() {
  const p = await pagina("/avaliacao");
  const token = /name="token" value="([^"]+)"/.exec(p.texto)?.[1];
  const entregaId = /name="entregaId" value="([^"]+)"/.exec(p.texto)?.[1];
  if (!token || !entregaId)
    return registrar("C06", "Avaliacao dupla", "AVISO", "nenhum lanche aberto");
  await new Promise((r) => setTimeout(r, 3300));
  const prontuario = `CJ${String(Date.now()).slice(-7)}`;
  const antes = await um<{ n: number }>(`SELECT COUNT(*) n FROM Ocorrencia WHERE origem = 'ALUNO'`);
  const rs = await Promise.all(
    Array.from({ length: 8 }, () =>
      acaoFormulario(
        "enviarAvaliacaoAcao",
        { token, entregaId, prontuario, nota: "5", comentario: "", turma: "", site: "" },
        { ip: ip() },
      ),
    ),
  );
  const depois = await um<{ n: number }>(
    `SELECT COUNT(*) n FROM Ocorrencia WHERE origem = 'ALUNO'`,
  );
  const criadas = Number(depois.n) - Number(antes.n);
  const internos = rs.filter((r) => /Não foi possível enviar/.test(r.texto)).length;
  registrar(
    "C07",
    "Mesmo prontuario enviado 8 vezes ao mesmo tempo grava uma avaliacao so",
    criadas === 1 ? "OK" : "FALHA",
    `${criadas} gravadas; ${internos} respostas de erro interno`,
  );
}

async function cadastrosDuplicados(admin: string) {
  const email = `duplo-${Date.now()}@ifsp.edu.br`;
  const rs = await Promise.all(
    Array.from({ length: 5 }, () =>
      acao("criarUsuarioAcao", [{ nome: "Usuario Duplo", email, papel: "OPERADOR" }], {
        cookie: admin,
      }),
    ),
  );
  const n = await um<{ n: number }>(`SELECT COUNT(*) n FROM Usuario WHERE email = ?`, [email]);
  const genericos = rs.filter((r) => /Não foi possível concluir/.test(r.texto)).length;
  registrar(
    "C08",
    "Criar o mesmo usuario em 5 abas cria um so",
    Number(n.n) === 1 ? "OK" : "FALHA",
    `${n.n} criados`,
  );
  registrar(
    "C09",
    "As abas perdedoras recebem mensagem clara (nao erro interno)",
    genericos ? "AVISO" : "OK",
    genericos
      ? `${genericos} de 5 receberam "Não foi possível concluir" (excecao de indice unico)`
      : "",
  );

  const nome = `Fornecedor Duplo ${Date.now()}`;
  const rf = await Promise.all(
    Array.from({ length: 5 }, () =>
      acao("criarFornecedorAcao", [{ nome, cnpj: "", contato: "" }], { cookie: admin }),
    ),
  );
  const nf = await um<{ n: number }>(`SELECT COUNT(*) n FROM Fornecedor WHERE nome = ?`, [nome]);
  const gf = rf.filter((r) => /Não foi possível concluir/.test(r.texto)).length;
  registrar(
    "C10",
    "Criar o mesmo fornecedor em 5 abas cria um so, com mensagem clara",
    Number(nf.n) === 1 && !gf ? "OK" : Number(nf.n) === 1 ? "AVISO" : "FALHA",
    `${nf.n} criados, ${gf} erros internos`,
  );
}

async function invariantes() {
  const negativos = await db.execute(
    `SELECT l.id, SUM(m.quantidade) s FROM Lote l JOIN MovimentacaoEstoque m ON m.loteId = l.id GROUP BY l.id HAVING s < 0`,
  );
  registrar(
    "C11",
    "Invariante: nenhum lote com saldo negativo no banco",
    negativos.rows.length ? "FALHA" : "OK",
    `${negativos.rows.length} lotes negativos`,
  );
  const incoerentes = await db.execute(
    `SELECT e.data, e.status, e.quantidadePrincipal qp, e.quantidadeBebida qb,
            -COALESCE((SELECT SUM(m.quantidade) FROM MovimentacaoEstoque m WHERE m.entregaId = e.id AND m.tipo IN ('SAIDA_ENTREGA','ESTORNO')),0) liq
     FROM Entrega e`,
  );
  const ruins = incoerentes.rows.filter((r) => {
    const liq = Number(r.liq);
    if (r.status !== "ENTREGUE") return liq !== 0;
    return liq > Number(r.qp ?? 0) + Number(r.qb ?? 0);
  });
  registrar(
    "C12",
    "Invariante: baixa de cada entrega nunca passa do entregue (e e zero se nao entregue)",
    ruins.length ? "FALHA" : "OK",
    ruins
      .slice(0, 4)
      .map((r) => `${r.data} ${r.status} liq ${r.liq}`)
      .join(", "),
  );
}

const admin = (await login(ADMIN.email, ADMIN.senha, ip())).cookie!;
const admin2 = (await login(ADMIN.email, ADMIN.senha, ip())).cookie!;
const op = (await login(OPERADOR.email, OPERADOR.senha, ip())).cookie!;
const op2 = (await login(OPERADOR2.email, OPERADOR2.senha, ip())).cookie!;
if (!admin || !op || !op2) throw new Error("Login falhou");
await registroSimultaneo([admin, op, op2, admin2, op, op2], admin);
await descarteSimultaneo(admin, op);
await avaliacaoDupla();
await cadastrosDuplicados(admin);
await invariantes();

const falhas = resultados.filter((r) => r.situacao === "FALHA").length;
console.log(
  `\n${resultados.length} verificacoes, ${falhas} falhas, ${resultados.filter((r) => r.situacao === "AVISO").length} avisos`,
);
mkdirSync("tests/simulacao/resultados", { recursive: true });
writeFileSync(
  `tests/simulacao/resultados/corridas-${process.env.SIM_RODADA ?? "atual"}.json`,
  JSON.stringify(resultados, null, 2),
);
process.exitCode = falhas ? 1 : 0;
