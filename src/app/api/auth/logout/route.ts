import { NextResponse } from "next/server";
import { destruirSessao, getSessao } from "@/lib/auth-session";
import { registrarAuditoria } from "@/lib/audit-logger";

export async function POST(request: Request) {
  try {
    const sessao = await getSessao(request);
    await destruirSessao();
    if (sessao) {
      await registrarAuditoria({
        action: "LOGOUT",
        category: "AUTENTICACAO",
        resourceType: "AUTH",
        resourceId: sessao.userId || null,
        sessao,
        req: request,
        summary: `Sessão encerrada (logout) por ${sessao.nome}`,
      });
    }
    return NextResponse.json({ sucesso: true, mensagem: "Sessão encerrada com sucesso." });
  } catch (error: unknown) {
    console.error("[AUTH/LOGOUT] Erro:", error);
    return NextResponse.json(
      { error: "Erro ao encerrar sessão." },
      { status: 500 }
    );
  }
}
