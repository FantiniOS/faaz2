export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getRepository } from "@/lib/db/data-source";
import {
  EvolucaoClinicaEntity,
  PatientEntity,
  ProntuarioPacienteEntity,
} from "@/lib/db/entities";
import { getSessao } from "@/lib/auth-session";
import { podeAcessarDadosClinicos, podeExcluirPacientes } from "@/lib/auth-rbac";
import { registrarAcessoNegado, registrarAuditoria } from "@/lib/audit-logger";
import { criarDataBR } from "@/lib/date-br";

interface RouteParams {
  params: Promise<{ id: string; evolucaoId: string }>;
}

/**
 * PUT /api/pacientes/[id]/prontuario/evolucoes/[evolucaoId]
 * Atualiza um atendimento histórico específico.
 * Acesso: DONO_CLINICA, MEDICO, ADMINISTRADOR.
 */
export async function PUT(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, evolucaoId } = await params;
    const sessao = await getSessao(req);
    if (!sessao) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (
      !podeAcessarDadosClinicos(sessao.cargo) &&
      sessao.cargo !== "ADMINISTRADOR"
    ) {
      await registrarAcessoNegado({
        req,
        sessao,
        rota: `/api/pacientes/${id}/prontuario/evolucoes/${evolucaoId}`,
        motivo: "Edição de evolução clínica restrita ao corpo médico",
        patientId: id,
      });
      return NextResponse.json(
        { error: "Acesso negado para edição de registros clínicos." },
        { status: 403 },
      );
    }

    const evolucaoRepo = await getRepository(EvolucaoClinicaEntity);
    const prontuarioRepo = await getRepository(ProntuarioPacienteEntity);

    const evolucaoExistente = await evolucaoRepo.findOne({
      where: { id: evolucaoId },
    });

    if (!evolucaoExistente || evolucaoExistente.pacienteId !== id) {
      return NextResponse.json(
        { error: "Registro de atendimento não encontrado para este paciente." },
        { status: 404 },
      );
    }

    const body = await req.json();
    const {
      pesoAtual,
      alturaCm,
      queixaPrincipal,
      condutaEvolucao,
      dataAtendimento,
      medicoResponsavel,
    } = body;

    const pesoNum =
      pesoAtual !== undefined && pesoAtual !== null && pesoAtual !== ""
        ? parseFloat(String(pesoAtual).replace(",", "."))
        : null;

    const alturaNum =
      alturaCm !== undefined && alturaCm !== null && alturaCm !== ""
        ? parseFloat(String(alturaCm).replace(",", "."))
        : null;

    let imcCalculado: number | null = null;
    if (pesoNum && alturaNum && pesoNum > 0 && alturaNum > 0) {
      const alturaM = alturaNum > 3 ? alturaNum / 100 : alturaNum;
      imcCalculado = Math.round((pesoNum / (alturaM * alturaM)) * 100) / 100;
    }

    evolucaoExistente.pesoAtual = pesoNum;
    evolucaoExistente.alturaCm = alturaNum;
    evolucaoExistente.imc = imcCalculado;
    if (queixaPrincipal !== undefined) {
      evolucaoExistente.queixaPrincipal = queixaPrincipal
        ? String(queixaPrincipal).trim().toUpperCase()
        : null;
    }
    if (condutaEvolucao !== undefined) {
      evolucaoExistente.condutaEvolucao = String(condutaEvolucao)
        .trim()
        .toUpperCase();
    }
    if (dataAtendimento) {
      const rawDt = String(dataAtendimento).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(rawDt)) {
        evolucaoExistente.dataAtendimento = criarDataBR(rawDt, "12:00");
      } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(rawDt)) {
        const [dPart, hPart] = rawDt.split("T");
        evolucaoExistente.dataAtendimento = criarDataBR(dPart, hPart);
      } else {
        evolucaoExistente.dataAtendimento = new Date(rawDt);
      }
    }
    if (medicoResponsavel) {
      evolucaoExistente.medicoResponsavel = String(medicoResponsavel)
        .trim()
        .toUpperCase();
    }

    const dataAtualizada = await evolucaoRepo.save(evolucaoExistente);

    const historicoAtualizado = await evolucaoRepo.find({
      where: { pacienteId: id },
      order: { dataAtendimento: "DESC" },
    });

    if (
      historicoAtualizado.length > 0 &&
      historicoAtualizado[0].id === evolucaoId
    ) {
      await prontuarioRepo.update(
        { pacienteId: id },
        {
          pesoAtualKg: pesoNum,
          ...(alturaNum ? { alturaCm: alturaNum } : {}),
          imc: imcCalculado,
        },
      );
    }

    const patientRepo = await getRepository(PatientEntity);
    const pacRow = await patientRepo.findOne({
      where: { id },
      select: { id: true, fullName: true, organizationId: true },
    });

    await registrarAuditoria({
      action: "EVOLUCAO_UPDATED",
      category: "PRONTUARIO",
      resourceType: "EVOLUCAO",
      resourceId: evolucaoId,
      patientId: id,
      organizationId: pacRow?.organizationId ?? sessao.organizationId ?? null,
      sessao,
      req,
      summary: `Atualizou evolução clínica de ${pacRow?.fullName || "paciente"}`,
    });

    return NextResponse.json({
      success: true,
      message: "Atendimento histórico atualizado com sucesso!",
      evolucao: dataAtualizada,
      historico: historicoAtualizado,
    });
  } catch (error: unknown) {
    console.error("[EVOLUCAO/[ID]/PUT] Erro:", error);
    const details = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Erro ao atualizar atendimento histórico.", details },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/pacientes/[id]/prontuario/evolucoes/[evolucaoId]
 * Exclui um atendimento histórico específico.
 * Acesso Restrito: DONO_CLINICA e ADMINISTRADOR.
 */
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, evolucaoId } = await params;
    const sessao = await getSessao(req);
    if (!sessao) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!podeExcluirPacientes(sessao.cargo)) {
      await registrarAcessoNegado({
        req,
        sessao,
        rota: `/api/pacientes/${id}/prontuario/evolucoes/${evolucaoId}`,
        motivo: "Exclusão de evolução clínica restrita à Diretoria Clínica/Administrador",
        patientId: id,
      });
      return NextResponse.json(
        {
          error:
            "Apenas o Dono da Clínica e o Administrador possuem permissão para excluir registros históricos.",
        },
        { status: 403 },
      );
    }

    const evolucaoRepo = await getRepository(EvolucaoClinicaEntity);
    const evolucaoExistente = await evolucaoRepo.findOne({
      where: { id: evolucaoId },
    });

    if (!evolucaoExistente || evolucaoExistente.pacienteId !== id) {
      return NextResponse.json(
        { error: "Registro de atendimento não encontrado." },
        { status: 404 },
      );
    }

    await evolucaoRepo.delete({ id: evolucaoId });

    const patientRepo = await getRepository(PatientEntity);
    const pacRow = await patientRepo.findOne({
      where: { id },
      select: { id: true, fullName: true, organizationId: true },
    });

    await registrarAuditoria({
      action: "EVOLUCAO_DELETED",
      category: "PRONTUARIO",
      resourceType: "EVOLUCAO",
      resourceId: evolucaoId,
      patientId: id,
      organizationId: pacRow?.organizationId ?? sessao.organizationId ?? null,
      sessao,
      req,
      summary: `Excluiu evolução clínica de ${pacRow?.fullName || "paciente"}`,
    });

    const historicoAtualizado = await evolucaoRepo.find({
      where: { pacienteId: id },
      order: { dataAtendimento: "DESC" },
    });

    return NextResponse.json({
      success: true,
      message: "Atendimento histórico excluído com sucesso!",
      historico: historicoAtualizado,
    });
  } catch (error: unknown) {
    console.error("[EVOLUCAO/[ID]/DELETE] Erro:", error);
    const details = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Erro ao excluir atendimento histórico.", details },
      { status: 500 },
    );
  }
}
