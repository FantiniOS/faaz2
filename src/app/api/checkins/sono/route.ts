export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { Between, IsNull, Raw } from "typeorm";
import { getRepository } from "@/lib/db/data-source";
import {
  CheckInSonoEntity,
  GoalCheckinEntity,
  PatientEntity,
  PatientGoalEntity,
} from "@/lib/db/entities";
import { getDataDiaBR, getIntervaloDiaBR, toIsoUtc } from "@/lib/date-br";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      pacienteId,
      horas,
      horasDormidas,
      qualidade = "BOM",
      observacao,
    } = body;

    const rawHoras = parseFloat(
      String(horas !== undefined ? horas : horasDormidas).replace(",", "."),
    );
    const horasValor =
      Number.isFinite(rawHoras) && rawHoras >= 0.5 && rawHoras <= 24
        ? Math.round(rawHoras * 10) / 10
        : 8.0;
    const qualidadeStr = String(qualidade || "BOM").trim().toUpperCase();
    const observacaoStr = observacao
      ? String(observacao).trim().toUpperCase()
      : null;

    const patientRepo = await getRepository(PatientEntity);
    const sonoRepo = await getRepository(CheckInSonoEntity);

    let targetPatientId = pacienteId;
    if (!targetPatientId) {
      const primeiro = await patientRepo.findOne({
        where: { deletedAt: IsNull() },
        select: { id: true, organizationId: true },
      });
      if (primeiro) {
        targetPatientId = primeiro.id;
      }
    }

    if (!targetPatientId) {
      return NextResponse.json(
        { error: "Paciente não identificado para o registro." },
        { status: 400 },
      );
    }

    const paciente = await patientRepo.findOne({
      where: { id: targetPatientId },
      select: { id: true, organizationId: true, fullName: true },
    });

    if (!paciente) {
      return NextResponse.json(
        { error: "Paciente não encontrado no sistema." },
        { status: 404 },
      );
    }

    const agora = new Date();
    const {
      dataDia: hojeBR,
      inicioUtc,
      fimUtc,
    } = getIntervaloDiaBR(agora);

    // Upsert diário (America/Sao_Paulo): atualiza registro do mesmo dia sem duplicar
    const existenteHoje = await sonoRepo.findOne({
      where: {
        pacienteId: paciente.id,
        data: Between(inicioUtc, fimUtc),
      },
      order: { data: "DESC" },
    });

    let checkin;
    let atualizadoHoje = false;

    if (existenteHoje) {
      existenteHoje.horas = horasValor;
      existenteHoje.qualidade = qualidadeStr;
      existenteHoje.observacao = observacaoStr;
      existenteHoje.data = agora;
      checkin = await sonoRepo.save(existenteHoje);
      atualizadoHoje = true;
    } else {
      checkin = await sonoRepo.save(
        sonoRepo.create({
          pacienteId: paciente.id,
          horas: horasValor,
          qualidade: qualidadeStr,
          observacao: observacaoStr,
          data: agora,
        }),
      );
    }

    try {
      const goalRepo = await getRepository(PatientGoalEntity);
      const goalCheckinRepo = await getRepository(GoalCheckinEntity);

      let sleepGoal = await goalRepo.findOne({
        where: {
          patientId: paciente.id,
          category: "SYMPTOM_DIARY",
          title: Raw((alias) => `LOWER(${alias}) LIKE :t`, { t: "%sono%" }),
        },
      });

      if (!sleepGoal) {
        sleepGoal = await goalRepo.save(
          goalRepo.create({
            organizationId: paciente.organizationId,
            patientId: paciente.id,
            category: "SYMPTOM_DIARY",
            title: "QUALIDADE DO SONO",
            targetValue: 8.0,
            unit: "h",
            frequency: "DAILY",
            isEnabledInApp: true,
            status: "ACTIVE",
          }),
        );
      }

      const existingGoalCheckin = await goalCheckinRepo.findOne({
        where: {
          patientId: paciente.id,
          patientGoalId: sleepGoal.id,
          referenceDate: Between(inicioUtc, fimUtc),
        },
        order: { createdAt: "DESC" },
      });

      const symptomPayload = {
        qualidade: qualidadeStr,
        observacao: observacaoStr,
        origem: "App Mobile do Paciente",
      };

      if (existingGoalCheckin) {
        existingGoalCheckin.recordedValue = horasValor;
        existingGoalCheckin.symptomPayload = symptomPayload;
        await goalCheckinRepo.save(existingGoalCheckin);
      } else {
        await goalCheckinRepo.save(
          goalCheckinRepo.create({
            patientId: paciente.id,
            patientGoalId: sleepGoal.id,
            referenceDate: inicioUtc,
            recordedValue: horasValor,
            symptomPayload,
            origin: "PATIENT_ANDROID_APP",
          }),
        );
      }
    } catch (metricError) {
      console.warn(
        "[CHECKIN/SONO] Aviso ao sincronizar GoalCheckin:",
        metricError,
      );
    }

    try {
      revalidatePath(`/pacientes/${paciente.id}`);
      revalidatePath("/pacientes/[id]");
      revalidatePath("/dashboard/pacientes");
      revalidatePath(`/api/pacientes/${paciente.id}/metas`);
    } catch (revalidateError) {
      console.warn(
        "[CHECKIN/SONO] Aviso ao revalidar caminhos de cache:",
        revalidateError,
      );
    }

    return NextResponse.json({
      sucesso: true,
      success: true,
      atualizadoHoje,
      dataReferencia: hojeBR,
      message: atualizadoHoje
        ? "Check-in de sono de hoje atualizado com sucesso!"
        : "Check-in de sono registrado com sucesso!",
      checkin: {
        id: checkin.id,
        pacienteId: paciente.id,
        paciente: paciente.fullName,
        horas: Number(checkin.horas),
        horasDormidas: Number(checkin.horas),
        qualidade: checkin.qualidade,
        observacao: checkin.observacao,
        data: toIsoUtc(checkin.data) ?? checkin.data,
      },
    });
  } catch (error: unknown) {
    console.error("[CHECKIN/SONO] Erro ao registrar sono:", error);
    const details = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Erro interno ao processar check-in de sono.", details },
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const pacienteId = searchParams.get("pacienteId");
    const { dataDia: hojeBR } = getIntervaloDiaBR();

    const sonoRepo = await getRepository(CheckInSonoEntity);
    const checkins = await sonoRepo.find({
      where: pacienteId ? { pacienteId } : {},
      order: { data: "DESC" },
      take: 20,
      relations: { paciente: true },
      select: {
        id: true,
        pacienteId: true,
        horas: true,
        qualidade: true,
        observacao: true,
        data: true,
        createdAt: true,
        updatedAt: true,
        paciente: {
          id: true,
          fullName: true,
        },
      },
    });

    const formatados = checkins.map((c) => ({
      ...c,
      horas: Number(c.horas),
      data: toIsoUtc(c.data) ?? new Date(c.data).toISOString(),
      createdAt: toIsoUtc(c.createdAt) ?? c.createdAt,
      updatedAt: toIsoUtc(c.updatedAt) ?? c.updatedAt,
    }));

    const registroHoje =
      formatados.find((c) => getDataDiaBR(c.data) === hojeBR) ?? null;

    return NextResponse.json(
      {
        sucesso: true,
        success: true,
        dataReferencia: hojeBR,
        temRegistroHoje: Boolean(registroHoje),
        registroHoje,
        total: formatados.length,
        checkins: formatados,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
        },
      },
    );
  } catch (error: unknown) {
    const details = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Erro ao buscar histórico de sono.", details },
      { status: 500 },
    );
  }
}
