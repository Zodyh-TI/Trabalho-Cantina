// Proxy reverso minimo, como o nginx com `proxy_add_x_forwarded_for`: repassa tudo para o
// app e ACRESCENTA ao X-Forwarded-For o IP real de quem conectou. E a topologia de
// producao (o HTTPS fica no proxy). Uso: npx tsx tests/simulacao/proxy-reverso.mts
//   SIM_PROXY_PORTA (padrao 3201) -> SIM_APP (padrao http://localhost:3200)
import http from "node:http";

const PORTA = Number(process.env.SIM_PROXY_PORTA ?? 3201);
const APP = new URL(process.env.SIM_APP ?? "http://localhost:3200");

http
  .createServer((req, res) => {
    const real = req.socket.remoteAddress ?? "desconhecido";
    const anterior = req.headers["x-forwarded-for"];
    const headers = {
      ...req.headers,
      "x-forwarded-for": anterior ? `${anterior}, ${real}` : real,
    };
    const ida = http.request(
      { hostname: APP.hostname, port: APP.port, path: req.url, method: req.method, headers },
      (volta) => {
        res.writeHead(volta.statusCode ?? 502, volta.headers);
        volta.pipe(res);
      },
    );
    ida.on("error", () => {
      res.writeHead(502);
      res.end("proxy: app fora do ar");
    });
    req.pipe(ida);
  })
  .listen(PORTA, () => console.log(`proxy-reverso :${PORTA} -> ${APP.origin}`));
