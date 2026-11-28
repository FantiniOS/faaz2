export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getSessao } from "@/lib/auth-session";
import { logOracleRouteError } from "@/lib/db/oracle-utils";
import {
  isDiretoriaExportacaoAutorizada,
  resolverContextoOrganizacao,
} from "@/lib/exportacao-lgpd";
import { registrarAcessoNegado } from "@/lib/audit-logger";
import { consultarAuditoriaClinica } from "@/lib/audit-query";

/**
 * GET /api/clinica/auditoria
 * Consulta paginada, filtrada e estritamente SOMENTE LEITURA da trilha imutável `AUDIT_LOGS`.
 *
 * • Acesso estrito: SOMENTE DONO_CLINICA / CLINIC_ADMIN (Diretoria Clínica).
 * • MEDICO, DOCTOR, SECRETARIA, RECEPTIONIST, ADMINISTRADOR e tokens de paciente -> HTTP 403.
 * • Isolamento anti-IDOR rigoroso pelo `ORGANIZATION_ID` da sessão autenticada.
 * • IMUTABILIDADE: nenhuma rota POST, PUT, PATCH ou DELETE é exposta (HTTP 405).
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
        rota: "/api/clinica/auditoria",
        motivo: "Acesso à Auditoria LGPD restrito à Diretoria Clínica",
      });
      return NextResponse.json(
        {
          error:
            "Acesso negado (LGPD/RBAC). A trilha de Auditoria de Acessos é exclusiva da Diretoria Clínica.",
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

    const rawPage = Number(searchParams.get("page") || "1");
    const rawPageSize = Number(searchParams.get("pageSize") || "25");
    const page =
      Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
    const pageSize =
      Number.isFinite(rawPageSize) && rawPageSize >= 1
        ? Math.min(100, Math.floor(rawPageSize))
        : 25;

    const resultado = await consultarAuditoriaClinica(
      {
        organizationId: clinica.organizationId,
        dataInicio,
        dataFim,
        usuarioId,
        categoria,
        busca,
        page,
        pageSize,
      },
      clinica.clinicaNome,
    );

    return NextResponse.json(resultado, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      },
    });
  } catch (error: unknown) {
    logOracleRouteError("GET /api/clinica/auditoria", error);
    return NextResponse.json(
      { error: "Erro interno ao consultar a trilha de auditoria da clínica." },
      { status: 500 },
    );
  }
}
