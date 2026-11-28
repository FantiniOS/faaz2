export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getSessao } from "@/lib/auth-session";
import { logOracleRouteError } from "@/lib/db/oracle-utils";
import { getHojeBR } from "@/lib/date-br";
import {
  isDiretoriaExportacaoAutorizada,
  resolverContextoOrganizacao,
} from "@/lib/exportacao-lgpd";
import { registrarAcessoNegado, registrarAuditoria } from "@/lib/audit-logger";
import { gerarCsvAuditoriaClinica } from "@/lib/audit-query";

/**
 * GET /api/clinica/auditoria/exportar
 * Exporta a trilha de auditoria filtrada em `.csv` pronto para Excel PT-BR
 * (UTF-8 BOM, separador `;`, proteção contra CSV / Formula Injection).
 *
 * • Acesso estrito: SOMENTE DONO_CLINICA / CLINIC_ADMIN (Diretoria Clínica).
 * • Registra a própria geração do relatório como `AUDIT_REPORT_EXPORTED` em `AUDIT_LOGS`.
 * • IMUTABILIDADE: somente leitura (GET; POST/PUT/PATCH/DELETE retornam 405).
 */
export async function GET(req: NextRequest) {
  try {
    const sessao = await getSessao(req);
    if (!sessao) {
      return NextResponse.json(
        { error: "Não autenticado. Faça login para continuar." },
        { status: 401 },
      );
    }

    if (!isDiretoriaExportacaoAutorizada(sessao)) {
      await registrarAcessoNegado({
        req,
        sessao,
        rota: "/api/clinica/auditoria/exportar",
        motivo: "Exportação de relatório de auditoria restrita à Diretoria Clínica",
      });
      return NextResponse.json(
        {
          error:
            "Acesso negado (LGPD/RBAC). A exportação do relatório de auditoria é exclusiva da Diretoria Clínica.",
          bloqueado: true,
        },
        { status: 403 },
      );
    }

    const clinica = await resolverContextoOrganizacao(sessao);
    if (!clinica) {
      return NextResponse.json(
        { error: "Organização não vinculada à sessão autenticada." },
        { status: 403 },
      );
    }

    const { searchParams } = new URL(req.url);
    const dataInicio = searchParams.get("dataInicio");
    const dataFim = searchParams.get("dataFim");
    const usuarioId = searchParams.get("usuarioId");
    const categoria = searchParams.get("categoria");
    const busca = searchParams.get("busca");

    const { csv, totalLinhas } = await gerarCsvAuditoriaClinica({
      organizationId: clinica.organizationId,
      dataInicio,
      dataFim,
      usuarioId,
      categoria,
      busca,
    });

    const hojeIso = getHojeBR();
    const filename = `Clinica_FAAZ_Auditoria_LGPD_${hojeIso}.csv`;

    const periodoTexto =
      dataInicio || dataFim
        ? ` (${dataInicio || "início"} até ${dataFim || hojeIso})`
        : "";

    await registrarAuditoria({
      action: "AUDIT_REPORT_EXPORTED",
      category: "PORTABILIDADE",
      resourceType: "AUDIT_REPORT",
      resourceId: clinica.organizationId,
      organizationId: clinica.organizationId,
      sessao,
      req,
      severity: "HIGH",
      summary: `Exportou relatório de auditoria LGPD (${filename} — ${totalLinhas} registro(s)${periodoTexto})`,
      metadata: {
        nomeArquivo: filename,
        totalLinhas,
        dataInicio: dataInicio || null,
        dataFim: dataFim || null,
        categoria: categoria || null,
        usuarioIdFiltro: usuarioId || null,
      },
    });

    const buffer = Buffer.from(csv, "utf-8");

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buffer.byteLength),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      },
    });
  } catch (error: unknown) {
    logOracleRouteError("GET /api/clinica/auditoria/exportar", error);
    return NextResponse.json(
      { error: "Erro interno ao exportar o relatório de auditoria." },
      { status: 500 },
    );
  }
}
