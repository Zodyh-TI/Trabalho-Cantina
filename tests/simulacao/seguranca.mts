// Ataques de seguranca contra o servidor de simulacao: acesso sem login, CSRF, escalada de
// papel, forca bruta (com e sem troca de X-Forwarded-For), vazamento de segredos no
// codigo enviado ao navegador, arquivos sensiveis, cabecalhos, XSS armazenado, entradas
// malformadas e sessao. Uso: npx tsx tests/simulacao/seguranca.mts
import "dotenv/config";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ADMIN,
  BASE,
  DIST,
  OPERADOR,
  acao,
  acaoFormulario,
  login,
  mapaDeAcoes,
  pagina,
  percentil,
} from "./comum";

type Situacao = "OK" | "FALHA" | "AVISO";
const resultados: Array<{ id: string; titulo: string; situacao: Situacao; detalhe: string }> = [];
function registrar(id: string, titulo: string, situacao: Situacao, detalhe = "") {
  resultados.push({ id, titulo, situacao, detalhe });
  console.log(`[${situacao.padEnd(5)}] ${id} ${titulo}${detalhe ? ` -- ${detalhe}` : ""}`);
}

/** IP falso unico por execucao, para cada teste nao herdar bloqueios de outro. */
let contadorIp = Math.floor(Math.random() * 200);
const ipNovo = () =>
  `203.0.${(contadorIp = (contadorIp + 1) % 250)}.${Math.floor(Math.random() * 250)}`;

const ROTAS_PRIVADAS = [
  "/painel",
  "/cardapio",
  "/itens",
  "/estoque",
  "/ocorrencias",
  "/calendario",
  "/configuracoes",
  "/configuracoes/usuarios",
  "/dev/ui",
  "/rota-que-nao-existe",
];

async function semLogin() {
  const vazou: string[] = [];
  for (const r of ROTAS_PRIVADAS) {
    const p = await pagina(r);
    const destino = p.headers.get("location") ?? "";
    if (!(p.status >= 300 && p.status < 400 && destino.includes("/login")))
      vazou.push(`${r}=${p.status}`);
  }
  registrar(
    "S01",
    "Paginas privadas sem login redirecionam para /login",
    vazou.length ? "FALHA" : "OK",
    vazou.join(", "),
  );

  const apis = ["/api/anexos/qualquer", "/api/qrcode-avaliacao", "/api/relatorios/avaliacoes"];
  const abertas: string[] = [];
  for (const r of apis) {
    const p = await pagina(r);
    if (p.status === 200) abertas.push(r);
  }
  registrar(
    "S02",
    "APIs sem login nao entregam dados",
    abertas.length ? "FALHA" : "OK",
    abertas.join(", "),
  );

  const aceitas: string[] = [];
  for (const nome of mapaDeAcoes().keys()) {
    if (nome === "entrar" || nome === "enviarAvaliacaoAcao") continue;
    const r = await acao(nome, [{}]);
    if ((r.valor as { ok?: boolean } | undefined)?.ok === true || r.status >= 500)
      aceitas.push(`${nome}(${r.status})`);
  }
  registrar(
    "S03",
    `Nenhuma das ${mapaDeAcoes().size - 2} Server Actions funciona sem sessao`,
    aceitas.length ? "FALHA" : "OK",
    aceitas.join(", "),
  );
}

async function csrfEPapel(admin: string, operador: string) {
  const evil = await acao("definirTemaAcao", [{ tema: "CLARO" }], {
    cookie: admin,
    origem: "https://atacante.example",
  });
  const semOrigem = await acao("definirTemaAcao", [{ tema: "CLARO" }], {
    cookie: admin,
    origem: null,
  });
  const passou = [evil, semOrigem].filter((r) => (r.valor as { ok?: boolean })?.ok === true).length;
  registrar(
    "S04",
    "CSRF: action com Origin estranho ou sem Origin e recusada",
    passou ? "FALHA" : "OK",
    passou ? `${passou} aceitas` : "",
  );

  const soAdmin = [
    "criarUsuarioAcao",
    "alterarUsuarioAcao",
    "gerarNovaSenhaAcao",
    "salvarConfiguracoesAcao",
    "salvarAnoLetivoAcao",
    "salvarRegrasAcao",
    "criarItemAcao",
    "atualizarItemAcao",
    "definirDiaAcao",
    "definirReposicaoAcao",
    "registrarFeriadoNaoPrevistoAcao",
    "ajustarEstoqueAcao",
    "estornarRecebimentoAcao",
    "ocultarAvaliacaoAcao",
    "salvarPadraoProntuarioAcao",
    "limparProntuariosAcao",
  ];
  const furos: string[] = [];
  for (const nome of soAdmin) {
    const r = await acao(nome, [{ nome: "Invasor", email: "invasor@x.com", papel: "ADMIN" }], {
      cookie: operador,
    });
    const v = r.valor as { ok?: boolean; erro?: string } | undefined;
    if (!v || v.ok === true || !/administradores/i.test(v.erro ?? ""))
      furos.push(`${nome}: ${JSON.stringify(v)?.slice(0, 60)}`);
  }
  registrar(
    "S05",
    `Operador nao executa nenhuma das ${soAdmin.length} acoes de admin`,
    furos.length ? "FALHA" : "OK",
    furos.join(" | "),
  );

  const qr = await pagina("/api/qrcode-avaliacao", { cookie: operador });
  registrar(
    "S06",
    "Operador nao baixa o QR code (so admin)",
    qr.status === 200 ? "FALHA" : "OK",
    `status ${qr.status}`,
  );
}

async function forcaBruta() {
  const alvo = `vitima-${Date.now()}@ifsp.edu.br`;
  const ip = ipNovo();
  let bloqueouEm = 0;
  for (let i = 1; i <= 7; i++) {
    const r = await acaoFormulario("entrar", { email: alvo, senha: `errada${i}` }, { ip });
    if (/Muitas tentativas/.test(r.texto)) {
      bloqueouEm = i;
      break;
    }
  }
  registrar(
    "S07",
    "Forca bruta do mesmo IP e bloqueada na 5a falha",
    bloqueouEm === 5 ? "OK" : "FALHA",
    `bloqueio na tentativa ${bloqueouEm || "nenhuma"}`,
  );

  // Mesmo alvo, trocando o X-Forwarded-For a cada tentativa (cabecalho controlado pelo cliente).
  const alvo2 = `vitima2-${Date.now()}@ifsp.edu.br`;
  let bloqueios = 0;
  const N = 30;
  for (let i = 0; i < N; i++) {
    const r = await acaoFormulario("entrar", { email: alvo2, senha: `x${i}` }, { ip: ipNovo() });
    if (/Muitas tentativas/.test(r.texto)) bloqueios++;
  }
  registrar(
    "S08",
    `Forca bruta trocando X-Forwarded-For (${N} tentativas na mesma conta)`,
    bloqueios === 0 ? "FALHA" : "OK",
    bloqueios === 0
      ? "nenhuma bloqueada: o limite por IP confia num cabecalho que o cliente escolhe"
      : `${bloqueios} bloqueadas`,
  );
}

async function enumeracao() {
  const tempos = { existe: [] as number[], naoExiste: [] as number[] };
  for (let i = 0; i < 8; i++) {
    tempos.existe.push(
      (
        await acaoFormulario(
          "entrar",
          { email: OPERADOR.email, senha: `errada-${i}` },
          { ip: ipNovo() },
        )
      ).ms,
    );
    tempos.naoExiste.push(
      (
        await acaoFormulario(
          "entrar",
          { email: `ninguem${i}@ifsp.edu.br`, senha: "errada" },
          { ip: ipNovo() },
        )
      ).ms,
    );
  }
  const a = percentil(tempos.existe, 50);
  const b = percentil(tempos.naoExiste, 50);
  const dif = Math.abs(a - b);
  registrar(
    "S09",
    "Tempo de resposta nao revela se o e-mail existe",
    dif > 60 ? "AVISO" : "OK",
    `mediana ${a.toFixed(0)} ms (existe) x ${b.toFixed(0)} ms (nao existe)`,
  );
}

function arquivos(dir: string): string[] {
  const saida: string[] = [];
  for (const n of readdirSync(dir)) {
    const c = join(dir, n);
    if (statSync(c).isDirectory()) saida.push(...arquivos(c));
    else saida.push(c);
  }
  return saida;
}

async function segredos(admin: string) {
  const valores = ["AUTH_PEPPER", "PRONTUARIO_PEPPER", "PRONTUARIO_KEY", "SEED_ADMIN_PASSWORD"]
    .map((n) => [n, process.env[n] ?? ""] as const)
    .filter(([, v]) => v.length >= 4);
  const nomes = [
    "AUTH_PEPPER",
    "PRONTUARIO_PEPPER",
    "PRONTUARIO_KEY",
    "SEED_ADMIN_PASSWORD",
    "DATABASE_URL",
    "@node-rs/argon2",
    "senhaHash",
    "tokenHash",
  ];

  // Tudo o que vai para o navegador: a pasta static do build...
  const estaticos = arquivos(join(DIST, "static")).filter((f) =>
    /\.(js|css|json|txt|html)$/.test(f),
  );
  const achados: string[] = [];
  for (const f of estaticos) {
    const t = readFileSync(f, "utf8");
    for (const [n, v] of valores)
      if (n !== "SEED_ADMIN_PASSWORD" && t.includes(v)) achados.push(`valor de ${n} em ${f}`);
    for (const n of nomes) if (t.includes(n)) achados.push(`texto "${n}" em ${f}`);
  }
  // ...e o HTML/RSC das paginas, publicas e logadas.
  for (const r of [
    "/login",
    "/avaliacao",
    "/cookies",
    "/painel",
    "/estoque",
    "/configuracoes",
    "/configuracoes/usuarios",
    "/ocorrencias",
  ]) {
    const p = await pagina(r, {
      cookie: r.startsWith("/login") || r === "/avaliacao" || r === "/cookies" ? undefined : admin,
    });
    for (const [n, v] of valores)
      if (v.length >= 8 && p.texto.includes(v)) achados.push(`valor de ${n} no HTML de ${r}`);
    for (const n of ["senhaHash", "tokenHash", "prontuarioHash", "ipHash", "DATABASE_URL"])
      if (p.texto.includes(n)) achados.push(`"${n}" no HTML de ${r}`);
  }
  registrar(
    "S10",
    `Chaves e segredos fora do codigo do navegador (${estaticos.length} arquivos + 8 paginas)`,
    achados.length ? "FALHA" : "OK",
    achados.slice(0, 5).join(" | "),
  );

  const mapas =
    estaticos.filter((f) => f.endsWith(".map")).length +
    arquivos(join(DIST, "static")).filter((f) => f.endsWith(".map")).length;
  registrar(
    "S11",
    "Sem source maps publicos",
    mapas ? "AVISO" : "OK",
    mapas ? `${mapas} arquivos .map` : "",
  );

  const sensiveis = [
    "/.env",
    "/.env.example",
    "/prisma/dev.db",
    "/prisma/sim.db",
    "/prisma/schema.prisma",
    "/armazenamento/",
    "/package.json",
    "/.git/config",
    "/_next/static/../../.env",
    "/api/anexos/..%2F..%2F.env",
    "/next.config.ts",
    "/src/lib/env.ts",
  ];
  const expostos: string[] = [];
  for (const s of sensiveis) {
    const p = await pagina(s, { cookie: admin });
    if (
      p.status === 200 &&
      /AUTH_PEPPER|SQLite format|datasource|"dependencies"|\[core\]|PRONTUARIO/.test(p.texto)
    )
      expostos.push(s);
  }
  registrar(
    "S12",
    `Arquivos sensiveis inacessiveis (${sensiveis.length} caminhos, inclusive path traversal)`,
    expostos.length ? "FALHA" : "OK",
    expostos.join(", "),
  );
}

async function cabecalhos() {
  const p = await pagina("/login");
  const h = p.headers;
  const csp = h.get("content-security-policy") ?? "";
  const script = /script-src ([^;]*)/.exec(csp)?.[1] ?? "";
  const faltas: string[] = [];
  if (!/'nonce-/.test(script)) faltas.push("CSP sem nonce");
  if (/unsafe-inline/.test(script)) faltas.push("script-src com unsafe-inline");
  if (/unsafe-eval/.test(script)) faltas.push("script-src com unsafe-eval");
  if (!/frame-ancestors 'none'/.test(csp)) faltas.push("frame-ancestors");
  for (const [k, v] of [
    ["x-content-type-options", "nosniff"],
    ["x-frame-options", "DENY"],
    ["referrer-policy", "strict-origin-when-cross-origin"],
    ["strict-transport-security", "max-age"],
    ["permissions-policy", "camera=()"],
  ])
    if (!(h.get(k) ?? "").includes(v)) faltas.push(k);
  if (h.get("x-powered-by")) faltas.push("x-powered-by presente");
  registrar(
    "S13",
    "Cabecalhos de seguranca (CSP com nonce, HSTS, nosniff, frame, referrer, permissions)",
    faltas.length ? "FALHA" : "OK",
    faltas.join(", "),
  );

  const r = await login(ADMIN.email, ADMIN.senha, ipNovo());
  const c = r.resposta.setCookie.find((s) => s.startsWith("__Host-sessao=")) ?? "";
  const flags = ["Secure", "HttpOnly", "SameSite=lax", "Path=/", "Max-Age=28800"].filter(
    (f) => !c.toLowerCase().includes(f.toLowerCase()),
  );
  registrar(
    "S14",
    "Cookie de sessao __Host- com Secure, HttpOnly, SameSite=Lax, 8 h",
    c && !flags.length ? "OK" : "FALHA",
    flags.join(", "),
  );
}

async function sessao() {
  const { cookie } = await login(OPERADOR.email, OPERADOR.senha, ipNovo());
  const antes = await pagina("/painel", { cookie });
  await acao("sair", [], { cookie });
  const depois = await pagina("/painel", { cookie });
  registrar(
    "S15",
    "Logout invalida o token no servidor (reuso do cookie antigo falha)",
    antes.status === 200 && depois.status !== 200 ? "OK" : "FALHA",
    `antes ${antes.status}, depois ${depois.status}`,
  );

  const falsos = [
    "__Host-sessao=abc",
    `__Host-sessao=${"A".repeat(43)}`,
    `__Host-sessao=${"x".repeat(5000)}`,
    "__Host-sessao=' OR 1=1 --",
  ];
  const entraram = [];
  for (const f of falsos)
    if ((await pagina("/painel", { cookie: f })).status === 200) entraram.push(f.slice(0, 30));
  registrar(
    "S16",
    "Tokens forjados ou gigantes nao abrem sessao",
    entraram.length ? "FALHA" : "OK",
    entraram.join(", "),
  );

  const a = await login(OPERADOR.email, OPERADOR.senha, ipNovo());
  const b = await login(OPERADOR.email, OPERADOR.senha, ipNovo());
  registrar(
    "S17",
    "Cada login gera um token novo (sem fixacao de sessao)",
    a.cookie && b.cookie && a.cookie !== b.cookie ? "OK" : "FALHA",
  );
}

async function entradasMalformadas(admin: string) {
  const lixo: unknown[] = [
    null,
    "texto",
    12,
    [],
    { data: "2026-13-45" },
    { data: "'; DROP TABLE Entrega; --", status: "ENTREGUE" },
    { __proto__: { admin: true }, constructor: { prototype: { x: 1 } } },
    { quantidade: -1e308, quantidadePrincipal: Number.MAX_SAFE_INTEGER, quantidadeBebida: "1e9" },
    { nome: "x".repeat(200_000) },
    { linhas: Array.from({ length: 5000 }, () => ({ itemId: "x", quantidade: 1 })) },
    { semana: "2026-W99", dias: [{ data: "2026-11-23", itemPrincipalId: { $ne: null } }] },
  ];
  const nomes = [...mapaDeAcoes().keys()].filter(
    (n) =>
      ![
        "entrar",
        "enviarAvaliacaoAcao",
        "sair",
        "registrarOcorrenciaAcao",
        "importarProntuariosAcao",
        "limparProntuariosAcao",
      ].includes(n),
  );
  let total = 0;
  const quebras: string[] = [];
  const genericos: string[] = [];
  for (const nome of nomes) {
    for (const l of lixo) {
      total++;
      const r = await acao(nome, [l], { cookie: admin });
      if (r.status >= 500) quebras.push(`${nome}=${r.status}`);
      else if (/Não foi possível concluir/.test(r.texto)) genericos.push(nome);
      else if (
        (r.valor as { ok?: boolean } | undefined)?.ok === true &&
        l !== null &&
        typeof l === "object" &&
        "nome" in (l as object)
      ) {
        // aceitar nome de 200 mil caracteres seria falha de validacao
        if (String((l as { nome: string }).nome).length > 1000)
          quebras.push(`${nome} aceitou nome gigante`);
      }
    }
  }
  registrar(
    "S18",
    `Entradas malformadas e de injecao (${total} chamadas em ${nomes.length} actions) nao derrubam o servidor`,
    quebras.length ? "FALHA" : "OK",
    quebras.slice(0, 6).join(", "),
  );
  const unicos = [...new Set(genericos)];
  registrar(
    "S19",
    "Entradas invalidas recebem mensagem de validacao (nao erro interno)",
    unicos.length ? "AVISO" : "OK",
    unicos.length ? `erro interno (excecao) em: ${unicos.join(", ")}` : "",
  );
}

async function xss(admin: string) {
  const carga = `<img src=x onerror=alert(1)>${Date.now()}`;
  const r = await acao(
    "criarFornecedorAcao",
    [{ nome: carga, cnpj: "", contato: "<script>alert(2)</script>" }],
    { cookie: admin },
  );
  const p = await pagina("/estoque?aba=fornecedores", { cookie: admin });
  const cru =
    p.texto.includes("<img src=x onerror=alert(1)>") ||
    p.texto.includes("<script>alert(2)</script>");
  registrar(
    "S20",
    "XSS armazenado: nome de fornecedor com HTML e exibido como texto",
    cru ? "FALHA" : "OK",
    `criado: ${JSON.stringify(r.valor)?.slice(0, 40)}`,
  );
}

async function avaliacaoPublica() {
  const p = await pagina("/avaliacao");
  const token = /name="token" value="([^"]+)"/.exec(p.texto)?.[1];
  const entregaId = /name="entregaId" value="([^"]+)"/.exec(p.texto)?.[1];
  if (!token || !entregaId) {
    registrar(
      "S21",
      "Avaliacao publica: limite de 30 envios por minuto por IP",
      "AVISO",
      "nenhum lanche aberto para avaliar agora; teste pulado",
    );
    return;
  }
  await new Promise((r) => setTimeout(r, 3300));
  const base = Math.floor(Math.random() * 90000);
  const enviar = (i: number, ip: string) =>
    acaoFormulario(
      "enviarAvaliacaoAcao",
      {
        token,
        entregaId,
        prontuario: `SP${String(base * 10 + i)
          .padStart(7, "0")
          .slice(-7)}`,
        nota: "4",
        comentario: "",
        turma: "",
        site: "",
      },
      { ip },
    );
  const ipFixo = ipNovo();
  let barradosFixo = 0;
  for (let i = 0; i < 34; i++)
    if (/Muitos envios/.test((await enviar(i, ipFixo)).texto)) barradosFixo++;
  let barradosTroca = 0;
  for (let i = 40; i < 74; i++)
    if (/Muitos envios/.test((await enviar(i, ipNovo())).texto)) barradosTroca++;
  registrar(
    "S21",
    "Avaliacao publica: limite de 30 envios/min por IP",
    barradosFixo >= 4 ? "OK" : "FALHA",
    `mesmo IP: ${barradosFixo} de 34 barrados`,
  );
  registrar(
    "S22",
    "Avaliacao publica: limite nao burlado trocando X-Forwarded-For",
    barradosTroca > 0 ? "OK" : "FALHA",
    `${barradosTroca} de 34 barrados com IP trocado a cada envio`,
  );
}

async function relatorioPesado(admin: string) {
  const inicio = performance.now();
  const r = await fetch(`${BASE}/api/relatorios/avaliacoes?de=1900-01-01&ate=2999-12-31&fotos=1`, {
    headers: { Cookie: admin },
  });
  const bytes = (await r.arrayBuffer()).byteLength;
  const ms = performance.now() - inicio;
  registrar(
    "S23",
    "Relatorio PDF com periodo de 1.100 anos (custo de CPU)",
    ms > 15000 ? "AVISO" : "OK",
    `${r.status}, ${(bytes / 1024).toFixed(0)} KB em ${ms.toFixed(0)} ms; nao ha limite de periodo`,
  );
}

async function bloqueioPorTerceiro(admin: string) {
  // Conta descartavel: alguem na mesma rede (mesmo IP, como o Wi-Fi da escola) erra a
  // senha dela 5 vezes; depois o dono tenta entrar com a senha certa, do mesmo IP.
  const email = `alvo-${Date.now()}@ifsp.edu.br`;
  const criado = await acao("criarUsuarioAcao", [{ nome: "Alvo", email, papel: "OPERADOR" }], {
    cookie: admin,
  });
  const senha = (criado.valor as { senhaTemporaria?: string } | undefined)?.senhaTemporaria;
  if (!senha)
    return registrar(
      "S24",
      "Bloqueio da conta por terceiro na mesma rede",
      "AVISO",
      "nao criou a conta",
    );
  const ip = ipNovo();
  for (let i = 0; i < 5; i++) await acaoFormulario("entrar", { email, senha: `chute${i}` }, { ip });
  const dono = await login(email, senha, ip);
  registrar(
    "S24",
    "Bloqueio da conta por terceiro na mesma rede (negacao de servico por bloqueio)",
    dono.cookie ? "OK" : "AVISO",
    dono.cookie
      ? "dono entrou"
      : "5 senhas erradas de qualquer pessoa no mesmo IP bloqueiam o dono por 15 min (troca conhecida do limite por e-mail + IP)",
  );
}

const inicio = Date.now();
const adminLogin = await login(ADMIN.email, ADMIN.senha, ipNovo());
const opLogin = await login(OPERADOR.email, OPERADOR.senha, ipNovo());
if (!adminLogin.cookie || !opLogin.cookie)
  throw new Error("Login inicial falhou; confira o servidor e o banco da simulacao.");
if (process.env.SIM_SO_IP) {
  // Atras do proxy reverso: so os testes que dependem do IP de quem conecta.
  await forcaBruta();
  await avaliacaoPublica();
} else {
  await semLogin();
  await csrfEPapel(adminLogin.cookie, opLogin.cookie);
  await segredos(adminLogin.cookie);
  await cabecalhos();
  await sessao();
  await entradasMalformadas(adminLogin.cookie);
  await xss(adminLogin.cookie);
  await relatorioPesado(adminLogin.cookie);
  // Por ultimo, os testes que bloqueiam IPs e contas (nao contaminam os anteriores).
  await enumeracao();
  await bloqueioPorTerceiro(adminLogin.cookie);
  await forcaBruta();
  await avaliacaoPublica();
}

const falhas = resultados.filter((r) => r.situacao === "FALHA").length;
const avisos = resultados.filter((r) => r.situacao === "AVISO").length;
console.log(
  `\n${resultados.length} verificacoes, ${falhas} falhas, ${avisos} avisos, ${((Date.now() - inicio) / 1000).toFixed(0)} s`,
);
mkdirSync("tests/simulacao/resultados", { recursive: true });
writeFileSync(
  `tests/simulacao/resultados/seguranca-${process.env.SIM_RODADA ?? "atual"}.json`,
  JSON.stringify(resultados, null, 2),
);
process.exitCode = falhas ? 1 : 0;
