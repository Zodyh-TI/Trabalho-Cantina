"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useEhAdmin } from "@/components/features/shell/papel";

const linkBotao =
  "pressable focus-ring inline-flex h-10 items-center rounded-pill px-4 text-base font-medium";

/**
 * "Estoque insuficiente de Suco de laranja: 120 disponiveis, 300 necessarios." com os
 * atalhos para registrar recebimento ou (admin) ajustar o estoque.
 */
export function AvisoSemEstoque({ erro, onFechar }: { erro: string | null; onFechar: () => void }) {
  const admin = useEhAdmin();
  return (
    <Modal
      aberto={erro !== null}
      onFechar={onFechar}
      titulo="Estoque insuficiente"
      descricao={erro ?? undefined}
      largura="sm"
      rodape={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            Fechar
          </Button>
          {admin && (
            <Link
              href="/estoque?aba=lotes"
              className={`${linkBotao} glass glass-interativo text-primary`}
            >
              Ajustar estoque
            </Link>
          )}
          <Link
            href="/estoque?receber=1"
            className={`${linkBotao} glass glass-tint-accent glass-interativo text-white`}
          >
            Registrar recebimento
          </Link>
        </>
      }
    >
      <p className="text-base text-secondary">
        A entrega não foi marcada. O saldo do estoque nunca fica negativo.
      </p>
    </Modal>
  );
}
