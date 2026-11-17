import "server-only";
import path from "node:path";
import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { formatarData, type DataISO } from "@/domain/datas";
import {
  GRAVIDADES,
  STATUS_OCORRENCIA,
  TIPOS_OCORRENCIA,
  contarAspectos,
  distribuicaoNotas,
  notaMediaPorItem,
  type Gravidade,
  type TipoOcorrencia,
} from "@/domain/ocorrencias";
import type { OcorrenciaLista } from "./ocorrencias-service";

const FONTES = path.join(process.cwd(), "node_modules", "@fontsource", "inter", "files");
Font.register({
  family: "Inter",
  fonts: [
    { src: path.join(FONTES, "inter-latin-400-normal.woff"), fontWeight: 400 },
    { src: path.join(FONTES, "inter-latin-600-normal.woff"), fontWeight: 600 },
  ],
});
// Sem hifenizacao automatica (quebra palavras em portugues de forma estranha).
Font.registerHyphenationCallback((palavra) => [palavra]);

const PRETO = "#111216";
const CINZA = "#5b5e66";
const LINHA = "#d9dbe0";
const AZUL = "#2f7bf6";

const s = StyleSheet.create({
  pagina: { fontFamily: "Inter", fontSize: 10, color: PRETO, padding: 40, paddingBottom: 56 },
  titulo: { fontSize: 20, fontWeight: 600, marginBottom: 4 },
  subtitulo: { fontSize: 11, color: CINZA },
  secao: { fontSize: 13, fontWeight: 600, marginTop: 18, marginBottom: 8 },
  linha: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: LINHA,
    paddingVertical: 4,
  },
  celula: { flexGrow: 1, flexBasis: 0, paddingRight: 6 },
  cinza: { color: CINZA },
  numeros: { flexDirection: "row", gap: 12, marginTop: 4 },
  numero: {
    flexGrow: 1,
    flexBasis: 0,
    borderWidth: 0.5,
    borderColor: LINHA,
    borderRadius: 6,
    padding: 8,
  },
  grande: { fontSize: 16, fontWeight: 600 },
  barraFundo: { height: 6, backgroundColor: "#eceef1", borderRadius: 3, flexGrow: 1 },
  barra: { height: 6, backgroundColor: AZUL, borderRadius: 3 },
  rodape: {
    position: "absolute",
    bottom: 24,
    left: 40,
    right: 40,
    fontSize: 8,
    color: CINZA,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  comentario: { marginBottom: 4 },
});

export interface DadosRelatorio {
  escola: string;
  de: DataISO;
  ate: DataISO;
  geradoEm: Date;
  geradoPor: string;
  avaliacoes: OcorrenciaLista[];
  equipe: OcorrenciaLista[];
  incluirComentarios: boolean;
  incluirEquipe: boolean;
  /** Prontuarios (ja mascarados) nos comentarios. Padrao: nao exibir. */
  incluirProntuarios?: boolean;
  fotos: Record<string, Buffer[]>;
}

function Barra({ valor, maximo }: { valor: number; maximo: number }) {
  return (
    <View style={s.barraFundo}>
      <View
        style={[s.barra, { width: `${maximo > 0 ? Math.max(2, (valor / maximo) * 100) : 0}%` }]}
      />
    </View>
  );
}

function Relatorio(d: DadosRelatorio) {
  const visiveis = d.avaliacoes.filter((a) => !a.oculta && a.nota !== null);
  const notas = visiveis.map((a) => a.nota!);
  const media = notas.length ? notas.reduce((x, y) => x + y, 0) / notas.length : null;
  const distribuicao = distribuicaoNotas(notas);
  const porItem = notaMediaPorItem(
    visiveis.map((a) => ({
      origem: "ALUNO",
      status: a.status,
      nota: a.nota,
      item: a.item,
      oculta: false,
    })),
  );
  const aspectos = contarAspectos(visiveis.map((a) => a.aspectos));
  const porTipo = new Map<string, number>();
  const porGravidade = new Map<string, number>();
  for (const o of d.equipe) {
    if (o.tipo) porTipo.set(o.tipo, (porTipo.get(o.tipo) ?? 0) + 1);
    if (o.gravidade) porGravidade.set(o.gravidade, (porGravidade.get(o.gravidade) ?? 0) + 1);
  }
  const comentarios = visiveis.filter((a) => a.texto.trim());
  const grupos = new Map<string, OcorrenciaLista[]>();
  for (const c of comentarios) {
    const chave = c.item ?? "Sem item";
    grupos.set(chave, [...(grupos.get(chave) ?? []), c]);
  }
  const fmtData = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });

  return (
    <Document title="Relatório de avaliações do lanche" author={d.escola} language="pt-BR">
      <Page size="A4" style={s.pagina}>
        <Text style={s.cinza}>{d.escola}</Text>
        <Text style={[s.titulo, { marginTop: 6 }]}>Relatório de avaliações do lanche</Text>
        <Text style={s.subtitulo}>
          {formatarData(d.de)} a {formatarData(d.ate)} · gerado em {fmtData.format(d.geradoEm)} por{" "}
          {d.geradoPor}
        </Text>

        <Text style={s.secao}>Resumo</Text>
        <View style={s.numeros}>
          <View style={s.numero}>
            <Text style={s.cinza}>Avaliações</Text>
            <Text style={s.grande}>{visiveis.length}</Text>
          </View>
          <View style={s.numero}>
            <Text style={s.cinza}>Nota média</Text>
            <Text style={s.grande}>
              {media === null ? "–" : media.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}
            </Text>
          </View>
          <View style={s.numero}>
            <Text style={s.cinza}>Ocorrências da equipe</Text>
            <Text style={s.grande}>{d.equipe.length}</Text>
          </View>
        </View>
        <Text style={[s.cinza, { marginTop: 10, marginBottom: 4 }]}>Distribuição das notas</Text>
        {distribuicao.map((n, i) => (
          <View
            key={i}
            style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 3 }}
          >
            <Text style={{ width: 40 }}>Nota {i + 1}</Text>
            <Barra valor={n} maximo={Math.max(...distribuicao)} />
            <Text style={{ width: 24, textAlign: "right" }}>{n}</Text>
          </View>
        ))}
        {d.equipe.length > 0 && (
          <View style={{ flexDirection: "row", gap: 24, marginTop: 8 }}>
            <View style={{ flexGrow: 1 }}>
              <Text style={s.cinza}>Ocorrências por tipo</Text>
              {[...porTipo.entries()].map(([t, n]) => (
                <Text key={t}>
                  {TIPOS_OCORRENCIA[t as TipoOcorrencia]}: {n}
                </Text>
              ))}
            </View>
            <View style={{ flexGrow: 1 }}>
              <Text style={s.cinza}>Por gravidade</Text>
              {[...porGravidade.entries()].map(([g, n]) => (
                <Text key={g}>
                  {GRAVIDADES[g as Gravidade]}: {n}
                </Text>
              ))}
            </View>
          </View>
        )}

        <Text style={s.secao}>Nota média por item</Text>
        {porItem.length === 0 ? (
          <Text style={s.cinza}>Sem avaliações no período.</Text>
        ) : (
          porItem.map((p) => (
            <View
              key={p.item}
              style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 3 }}
              wrap={false}
            >
              <Text style={{ width: 160 }}>{p.item}</Text>
              <Barra valor={p.media} maximo={5} />
              <Text style={{ width: 70, textAlign: "right" }}>
                {p.media.toLocaleString("pt-BR")} ({p.total})
              </Text>
            </View>
          ))
        )}

        <Text style={s.secao}>Pontos mais citados</Text>
        {aspectos.length === 0 ? (
          <Text style={s.cinza}>Nenhum ponto marcado.</Text>
        ) : (
          aspectos.map((a) => (
            <Text key={a.aspecto}>
              {a.aspecto}: {a.total}
            </Text>
          ))
        )}

        {d.incluirEquipe && (
          <>
            <Text style={s.secao} break={d.equipe.length > 8}>
              Ocorrências da equipe
            </Text>
            {d.equipe.length === 0 ? (
              <Text style={s.cinza}>Nenhuma ocorrência no período.</Text>
            ) : (
              <>
                <View style={[s.linha, { borderBottomWidth: 1 }]} fixed>
                  <Text style={[s.celula, { flexGrow: 0.7 }]}>Data</Text>
                  <Text style={s.celula}>Item</Text>
                  <Text style={s.celula}>Tipo</Text>
                  <Text style={[s.celula, { flexGrow: 0.6 }]}>Gravidade</Text>
                  <Text style={[s.celula, { flexGrow: 0.7 }]}>Status</Text>
                  <Text style={[s.celula, { flexGrow: 2.2 }]}>Descrição</Text>
                </View>
                {d.equipe.map((o) => (
                  <View key={o.id} wrap={false}>
                    <View style={s.linha}>
                      <Text style={[s.celula, { flexGrow: 0.7 }]}>{formatarData(o.data)}</Text>
                      <Text style={s.celula}>{o.item ?? "–"}</Text>
                      <Text style={s.celula}>
                        {o.tipo ? TIPOS_OCORRENCIA[o.tipo as TipoOcorrencia] : "–"}
                      </Text>
                      <Text style={[s.celula, { flexGrow: 0.6 }]}>
                        {o.gravidade ? GRAVIDADES[o.gravidade as Gravidade] : "–"}
                      </Text>
                      <Text style={[s.celula, { flexGrow: 0.7 }]}>
                        {STATUS_OCORRENCIA[o.status]}
                      </Text>
                      <Text style={[s.celula, { flexGrow: 2.2 }]}>
                        {o.texto.length > 220 ? `${o.texto.slice(0, 217)}...` : o.texto}
                      </Text>
                    </View>
                    {(d.fotos[o.id] ?? []).length > 0 && (
                      <View style={{ flexDirection: "row", gap: 6, paddingVertical: 4 }}>
                        {d.fotos[o.id].map((f, i) => (
                          // eslint-disable-next-line jsx-a11y/alt-text
                          <Image
                            key={i}
                            src={f}
                            style={{ width: 64, height: 64, borderRadius: 4 }}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                ))}
              </>
            )}
          </>
        )}

        {d.incluirComentarios && (
          <>
            <Text style={s.secao}>Comentários dos alunos</Text>
            {grupos.size === 0 ? (
              <Text style={s.cinza}>Nenhum comentário no período.</Text>
            ) : (
              [...grupos.entries()].map(([item, lista]) => (
                <View key={item} style={{ marginBottom: 8 }}>
                  <Text style={{ fontWeight: 600, marginBottom: 2 }}>{item}</Text>
                  {lista
                    .sort((a, b) => a.data.localeCompare(b.data))
                    .map((c) => (
                      <Text key={c.id} style={s.comentario}>
                        <Text style={s.cinza}>
                          {formatarData(c.data)} · nota {c.nota}
                          {d.incluirProntuarios && c.prontuario ? ` · ${c.prontuario}` : ""} ·{" "}
                        </Text>
                        {c.texto}
                      </Text>
                    ))}
                </View>
              ))
            )}
          </>
        )}

        <View style={s.rodape} fixed>
          <Text>Relatório de avaliações do lanche · {d.escola}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function gerarPdfAvaliacoes(dados: DadosRelatorio): Promise<Buffer> {
  return renderToBuffer(<Relatorio {...dados} />);
}
