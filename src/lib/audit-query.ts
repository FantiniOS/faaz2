// ============================================================================
// CONSULTA SOMENTE LEITURA E EXPORTAÇÃO CSV — AUDITORIA DE ACESSOS (LGPD & CFM)
// Clínica FAAZ • Dialeto: Oracle Autonomous Database (oracledb Thin Mode)
// ============================================================================
// • Rigorosamente isolado por ORGANIZATION_ID da sessão (anti-IDOR)
// • 100% retrocompatível com registros anteriores à migração 012
// • Concorrência limitada (poolMax = 2 no Oracle ADB Always Free)
// • Exportação CSV Excel PT-BR (UTF-8 BOM, separador `;`, anti-Formula Injection)
// ============================================================================

import {
  getDataSource,
  runWithConcurrency,
  withOracleRetry,
} from "@/lib/db/data-source";
import { safeClobString, safeJsonParse } from "@/lib/db/oracle-utils";
import { ensureAuditLogsSchema } from "@/lib/db/audit-bootstrap";
import { OFFSET_BR, formatarDataBR, getHoraBR } from "@/lib/date-br";
import {
  AUDIT_ACTION_CATALOG,
  AUDIT_CATEGORY_LABELS,
  AUDIT_DOMAIN_CATEGORIES,
  CLINICAL_DOMAIN_CATEGORIES,
  PORTABILITY_ACTIONS,
  SECURITY_ALERT_ACTIONS,
  formatRoleAuditLabel,
  type AuditActionCode,
  type AuditDomainCategory,
  type AuditListResponseDTO,
  type AuditLogContadoresDTO,
  type AuditLogItemDTO,
  type AuditUsuarioFiltroDTO,
  type AuditVisualLevel,
} from "@/lib/audit-types";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuditFilterParams {
  organizationId: string;
  dataInicio?: string | null;
  dataFim?: string | null;
  usuarioId?: string | null;
  categoria?: string | null;
  busca?: string | null;
  page?: number;
  pageSize?: number;
}

interface NormalizedAuditRow {
  id: string;
  organization_id: string;
  actor_user_id: string | null;
  actor_role: string;
  user_role: string | null;
  actor_name: string | null;
  actor_username: string | null;
  action_type: string;
  category: string;
  domain_category: string | null;
  target_entity: string;
  target_entity_id: string | null;
  resource_type: string | null;
  resource_id: string | null;
  patient_id: string | null;
  severity: string;
  summary: string | null;
  metadata_sanitized: Record<string, unknown>;
  ip_address: string | null;
  ip_hash: string | null;
  user_agent: string | null;
  created_at: Date | string;
  joined_full_name: string | null;
  joined_username: string | null;
  joined_cargo: string | null;
  joined_patient_name: string | null;
}

function getCol(row: Record<string, unknown>, upper: string): unknown {
  return row[upper] !== undefined ? row[upper] : row[upper.toLowerCase()];
}

function getStr(row: Record<string, unknown>, upper: string): string | null {
  const val = getCol(row, upper);
  if (val === null || val === undefined) return null;
  const str = safeClobString(val).trim();
  return str || null;
}

function normalizeRawAuditRow(raw: Record<string, unknown>): NormalizedAuditRow {
  const metaRaw = getCol(raw, "METADATA_SANITIZED");
  const parsedMeta = safeJsonParse<Record<string, unknown>>(metaRaw, {});
  const metaObj =
    parsedMeta && typeof parsedMeta === "object" && !Array.isArray(parsedMeta)
      ? parsedMeta
      : {};

  const createdRaw = getCol(raw, "CREATED_AT");
  const createdAt: Date | string =
    createdRaw instanceof Date
      ? createdRaw
      : typeof createdRaw === "string"
        ? createdRaw
        : new Date();

  return {
    id: getStr(raw, "ID") || "",
    organization_id: getStr(raw, "ORGANIZATION_ID") || "",
    actor_user_id: getStr(raw, "ACTOR_USER_ID"),
    actor_role: getStr(raw, "ACTOR_ROLE") || "DESCONHECIDO",
    user_role: getStr(raw, "USER_ROLE"),
    actor_name: getStr(raw, "ACTOR_NAME"),
    actor_username: getStr(raw, "ACTOR_USERNAME"),
    action_type: getStr(raw, "ACTION_TYPE") || "SYSTEM",
    category: getStr(raw, "CATEGORY") || "SYSTEM",
    domain_category: getStr(raw, "DOMAIN_CATEGORY"),
    target_entity: getStr(raw, "TARGET_ENTITY") || "SYSTEM",
    target_entity_id: getStr(raw, "TARGET_ENTITY_ID"),
    resource_type: getStr(raw, "RESOURCE_TYPE"),
    resource_id: getStr(raw, "RESOURCE_ID"),
    patient_id: getStr(raw, "PATIENT_ID"),
    severity: getStr(raw, "SEVERITY") || "NORMAL",
    summary: getStr(raw, "SUMMARY"),
    metadata_sanitized: metaObj,
    ip_address: getStr(raw, "IP_ADDRESS"),
    ip_hash: getStr(raw, "IP_HASH"),
    user_agent: getStr(raw, "USER_AGENT"),
    created_at: createdAt,
    joined_full_name: getStr(raw, "JOINED_FULL_NAME"),
    joined_username: getStr(raw, "JOINED_USERNAME"),
    joined_cargo: getStr(raw, "JOINED_CARGO"),
    joined_patient_name: getStr(raw, "JOINED_PATIENT_NAME"),
  };
}

function inferDomainCategory(
  row: NormalizedAuditRow,
  meta: Record<string, unknown>,
): AuditDomainCategory {
  const fromCol = (row.domain_category || "").trim().toUpperCase();
  if (AUDIT_DOMAIN_CATEGORIES.includes(fromCol as AuditDomainCategory)) {
    return fromCol as AuditDomainCategory;
  }

  const fromMeta =
    typeof meta.domainCategory === "string"
      ? meta.domainCategory.trim().toUpperCase()
      : "";
  if (AUDIT_DOMAIN_CATEGORIES.includes(fromMeta as AuditDomainCategory)) {
    return fromMeta as AuditDomainCategory;
  }

  const actionMeta = AUDIT_ACTION_CATALOG[row.action_type as AuditActionCode];
  if (actionMeta) {
    return actionMeta.domainCategory;
  }

  if (row.category === "SECURITY_AND_AUTH") return "SEGURANCA";
  if (row.category === "CLINICAL_ACCESS") return "PRONTUARIO";
  if (row.category === "MEDICAL_RECORD") return "PRONTUARIO";
  return "SEGURANCA";
}

function buildFallbackSummary(
  row: NormalizedAuditRow,
  meta: Record<string, unknown>,
): string {
  if (row.summary && row.summary.trim()) {
    return row.summary.trim();
  }
  if (typeof meta.summary === "string" && meta.summary.trim()) {
    return meta.summary.trim();
  }

  const action = row.action_type;
  const nomeArquivo =
    typeof meta.nomeArquivo === "string" ? meta.nomeArquivo : null;
  const pacienteNome = row.joined_patient_name?.trim() || null;

  if (action === "PATIENT_LGPD_EXPORT") {
    const alvo = pacienteNome ? ` de ${pacienteNome}` : "";
    return nomeArquivo
      ? `Exportou pacote LGPD individual${alvo} (${nomeArquivo})`
      : `Exportou pacote LGPD individual${alvo}`;
  }

  if (action === "CLINIC_DATA_EXPORT") {
    const cont =
      meta.contagens && typeof meta.contagens === "object"
        ? (meta.contagens as Record<string, number>)
        : null;
    const pacs = cont?.pacientes ?? null;
    const pronts = cont?.prontuarios ?? null;
    const detalheCont =
      pacs !== null
        ? ` — ${pacs} paciente(s)${pronts !== null ? `, ${pronts} evolução(ões)` : ""}`
        : "";
    return nomeArquivo
      ? `Exportou pacote completo da clínica (${nomeArquivo}${detalheCont})`
      : `Exportou pacote completo de dados da clínica (LGPD)${detalheCont}`;
  }

  if (action === "ICLINIC_DATA_IMPORT") {
    const totais =
      meta.totais && typeof meta.totais === "object"
        ? (meta.totais as Record<string, number>)
        : null;
    if (totais) {
      const pCriados = Number(totais.pacientesCriados || 0);
      const pReap = Number(totais.pacientesReaproveitados || 0);
      const cCriadas = Number(totais.consultasCriadas || 0);
      const aCriados = Number(totais.agendamentosCriados || 0);
      return `Importou dados do iClinic (${pCriados} paciente(s) criado(s), ${pReap} reaproveitado(s), ${cCriadas} evolução(ões), ${aCriados} agendamento(s))`;
    }
    return "Executou importação de dados do iClinic";
  }

  const catalog = AUDIT_ACTION_CATALOG[action as AuditActionCode];
  if (catalog) {
    return pacienteNome
      ? `${catalog.label} — ${pacienteNome}`
      : catalog.label;
  }

  return `${action} (${row.target_entity})`;
}

function resolveVisualLevel(
  action: string,
  severity: string,
): AuditVisualLevel {
  const catalog = AUDIT_ACTION_CATALOG[action as AuditActionCode];
  if (catalog) return catalog.level;
  if (severity === "CRITICAL") return "critical";
  if (severity === "HIGH") return "warning";
  return "info";
}

function formatDataHoraBrasiliaSegundos(input: Date | string): string {
  const data = formatarDataBR(input);
  const hora = getHoraBR(input, true);
  return `${data} ${hora}`;
}

function enrichAuditRow(raw: Record<string, unknown>): AuditLogItemDTO {
  const row = normalizeRawAuditRow(raw);
  const meta = row.metadata_sanitized;
  const domainCategory = inferDomainCategory(row, meta);
  const actionMeta = AUDIT_ACTION_CATALOG[row.action_type as AuditActionCode];
  const createdAtIso =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : new Date(row.created_at).toISOString();

  const usuarioNome =
    (row.joined_full_name || "").trim() ||
    (row.actor_name || "").trim() ||
    (typeof meta.actorNome === "string" ? meta.actorNome.trim() : "") ||
    (row.actor_username ? `@${row.actor_username}` : "") ||
    "Sistema / Não autenticado";

  const usuarioUsername =
    (row.joined_username || "").trim() ||
    (row.actor_username || "").trim() ||
    (typeof meta.actorUsername === "string" ? meta.actorUsername.trim() : "") ||
    null;

  const cargo = (
    row.user_role ||
    row.actor_role ||
    row.joined_cargo ||
    "DESCONHECIDO"
  )
    .trim()
    .toUpperCase();

  const ipFromRow =
    (row.ip_address || "").trim() ||
    (typeof meta.ipAddress === "string" ? meta.ipAddress.trim() : "") ||
    null;

  return {
    id: row.id,
    createdAt: createdAtIso,
    dataHoraBrasilia: formatDataHoraBrasiliaSegundos(createdAtIso),
    usuarioId: row.actor_user_id || null,
    usuarioNome,
    usuarioUsername,
    cargo,
    cargoLabel: formatRoleAuditLabel(cargo),
    categoria: domainCategory,
    categoriaLabel: AUDIT_CATEGORY_LABELS[domainCategory] || domainCategory,
    acao: row.action_type,
    acaoLabel: actionMeta?.label || row.action_type,
    nivel: resolveVisualLevel(row.action_type, row.severity),
    recursoTipo: (row.resource_type || row.target_entity || "SYSTEM").trim(),
    recursoId: row.resource_id || row.target_entity_id || null,
    detalhes: buildFallbackSummary(row, meta),
    ip: ipFromRow || (row.ip_hash ? "Registrado" : "—"),
    userAgent: row.user_agent || null,
  };
}

const CLINICAL_CATEGORIES_IN_SQL = CLINICAL_DOMAIN_CATEGORIES.map(
  (c) => `'${c}'`,
).join(", ");
const PORTABILITY_ACTIONS_IN_SQL = PORTABILITY_ACTIONS.map(
  (a) => `'${a}'`,
).join(", ");
const SECURITY_ALERT_ACTIONS_IN_SQL = SECURITY_ALERT_ACTIONS.map(
  (a) => `'${a}'`,
).join(", ");

// Expressão Oracle SQL que resolve a categoria de domínio efetiva mesmo para linhas legadas
const EFFECTIVE_DOMAIN_CATEGORY_SQL = `
  COALESCE(
    UPPER(TRIM(a.DOMAIN_CATEGORY)),
    UPPER(TRIM(JSON_VALUE(a.METADATA_SANITIZED, '$.domainCategory' RETURNING VARCHAR2(30) NULL ON ERROR))),
    CASE
      WHEN a.ACTION_TYPE IN ('LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT', 'PASSWORD_CHANGED') THEN 'AUTENTICACAO'
      WHEN a.ACTION_TYPE IN ('TEAM_MEMBER_CREATED', 'TEAM_MEMBER_UPDATED', 'TEAM_MEMBER_DEACTIVATED', 'TEAM_ROLE_CHANGED') THEN 'EQUIPE'
      WHEN a.ACTION_TYPE IN ('PRONTUARIO_VIEWED', 'EVOLUCAO_CREATED', 'EVOLUCAO_UPDATED', 'EVOLUCAO_DELETED', 'GLICEMIA_CREATED', 'PROTOCOLO_GLICEMICO_UPDATED') THEN 'PRONTUARIO'
      WHEN a.ACTION_TYPE IN ('EXAME_CREATED', 'EXAME_UPDATED', 'EXAME_DELETED') THEN 'EXAMES'
      WHEN a.ACTION_TYPE IN ('DIETA_CREATED', 'DIETA_UPDATED', 'DIETA_DELETED') THEN 'DIETA'
      WHEN a.ACTION_TYPE IN ('PACIENTE_CREATED', 'PACIENTE_UPDATED', 'PACIENTE_DELETED') THEN 'PACIENTE'
      WHEN a.ACTION_TYPE IN ('CLINIC_DATA_EXPORT', 'PATIENT_LGPD_EXPORT', 'ICLINIC_DATA_IMPORT', 'AUDIT_REPORT_EXPORTED') THEN 'PORTABILIDADE'
      WHEN a.ACTION_TYPE IN ('ACCESS_DENIED') THEN 'SEGURANCA'
      WHEN a.CATEGORY = 'SECURITY_AND_AUTH' THEN 'SEGURANCA'
      ELSE 'PRONTUARIO'
    END
  )
`;

function buildBaseWhereClause(params: AuditFilterParams): {
  baseWhereSql: string;
  baseValues: unknown[];
  categoryConditionSql: string | null;
  categoryValues: unknown[];
} {
  const values: unknown[] = [];
  const bind = (val: unknown): string => {
    values.push(val);
    return `:${values.length}`;
  };

  const conditions: string[] = [
    `a.ORGANIZATION_ID = ${bind(params.organizationId)}`,
    "a.DELETED_AT IS NULL",
  ];

  if (params.dataInicio && ISO_DATE_RE.test(params.dataInicio.trim())) {
    const startUtc = new Date(
      `${params.dataInicio.trim()}T00:00:00.000${OFFSET_BR}`,
    );
    if (!Number.isNaN(startUtc.getTime())) {
      conditions.push(`a.CREATED_AT >= ${bind(startUtc)}`);
    }
  }

  if (params.dataFim && ISO_DATE_RE.test(params.dataFim.trim())) {
    const endUtc = new Date(
      `${params.dataFim.trim()}T23:59:59.999${OFFSET_BR}`,
    );
    if (!Number.isNaN(endUtc.getTime())) {
      conditions.push(`a.CREATED_AT <= ${bind(endUtc)}`);
    }
  }

  if (params.usuarioId && UUID_RE.test(params.usuarioId.trim())) {
    conditions.push(`a.ACTOR_USER_ID = ${bind(params.usuarioId.trim())}`);
  }

  if (params.busca && params.busca.trim()) {
    const likeTerm = `%${params.busca.trim().toLowerCase().slice(0, 120)}%`;
    conditions.push(`(
      LOWER(a.SUMMARY) LIKE ${bind(likeTerm)}
      OR LOWER(a.ACTOR_NAME) LIKE ${bind(likeTerm)}
      OR LOWER(a.ACTOR_USERNAME) LIKE ${bind(likeTerm)}
      OR LOWER(a.IP_ADDRESS) LIKE ${bind(likeTerm)}
      OR LOWER(a.ACTION_TYPE) LIKE ${bind(likeTerm)}
      OR LOWER(u.FULL_NAME) LIKE ${bind(likeTerm)}
      OR LOWER(u.USERNAME) LIKE ${bind(likeTerm)}
      OR LOWER(p.FULL_NAME) LIKE ${bind(likeTerm)}
      OR LOWER(JSON_VALUE(a.METADATA_SANITIZED, '$.actorNome' RETURNING VARCHAR2(200) NULL ON ERROR)) LIKE ${bind(likeTerm)}
      OR LOWER(JSON_VALUE(a.METADATA_SANITIZED, '$.nomeArquivo' RETURNING VARCHAR2(200) NULL ON ERROR)) LIKE ${bind(likeTerm)}
      OR LOWER(JSON_VALUE(a.METADATA_SANITIZED, '$.summary' RETURNING VARCHAR2(500) NULL ON ERROR)) LIKE ${bind(likeTerm)}
    )`);
  }

  let categoryConditionSql: string | null = null;
  const categoryValues: unknown[] = [];

  const rawCat = (params.categoria || "").trim().toUpperCase();
  if (rawCat && rawCat !== "TODAS" && rawCat !== "ALL") {
    if (rawCat === "CLINICAS") {
      categoryConditionSql = `(${EFFECTIVE_DOMAIN_CATEGORY_SQL}) IN (${CLINICAL_CATEGORIES_IN_SQL})`;
    } else if (rawCat === "ALERTAS_SEGURANCA") {
      categoryConditionSql = `a.ACTION_TYPE IN (${SECURITY_ALERT_ACTIONS_IN_SQL})`;
    } else if (
      AUDIT_DOMAIN_CATEGORIES.includes(rawCat as AuditDomainCategory)
    ) {
      const nextIdx = values.length + 1;
      categoryValues.push(rawCat);
      categoryConditionSql = `(${EFFECTIVE_DOMAIN_CATEGORY_SQL}) = :${nextIdx}`;
    }
  }

  return {
    baseWhereSql: conditions.join(" AND "),
    baseValues: values,
    categoryConditionSql,
    categoryValues,
  };
}

export async function consultarAuditoriaClinica(
  params: AuditFilterParams,
  clinicaNome: string,
): Promise<AuditListResponseDTO> {
  const page = Math.max(1, Math.floor(params.page || 1));
  const pageSize = Math.min(
    100,
    Math.max(1, Math.floor(params.pageSize || 25)),
  );
  const offset = (page - 1) * pageSize;

  await ensureAuditLogsSchema();

  return withOracleRetry(
    async () => {
      const ds = await getDataSource();
      const { baseWhereSql, baseValues, categoryConditionSql, categoryValues } =
        buildBaseWhereClause(params);

      const fullWhereSql = categoryConditionSql
        ? `${baseWhereSql} AND ${categoryConditionSql}`
        : baseWhereSql;
      const fullValues = [...baseValues, ...categoryValues];

      const offsetBindIdx = fullValues.length + 1;
      const limitBindIdx = fullValues.length + 2;

      const selectColumnsSql = `
        SELECT
          a.ID,
          a.ORGANIZATION_ID,
          a.ACTOR_USER_ID,
          a.ACTOR_ROLE,
          a.USER_ROLE,
          a.ACTOR_NAME,
          a.ACTOR_USERNAME,
          a.ACTION_TYPE,
          a.CATEGORY,
          a.DOMAIN_CATEGORY,
          a.TARGET_ENTITY,
          a.TARGET_ENTITY_ID,
          a.RESOURCE_TYPE,
          a.RESOURCE_ID,
          a.PATIENT_ID,
          a.SEVERITY,
          a.SUMMARY,
          a.METADATA_SANITIZED,
          a.IP_ADDRESS,
          a.IP_HASH,
          a.USER_AGENT,
          a.CREATED_AT,
          u.FULL_NAME AS JOINED_FULL_NAME,
          u.USERNAME AS JOINED_USERNAME,
          u.CARGO AS JOINED_CARGO,
          p.FULL_NAME AS JOINED_PATIENT_NAME
        FROM AUDIT_LOGS a
        LEFT JOIN USERS u ON u.ID = a.ACTOR_USER_ID
        LEFT JOIN PATIENTS p ON p.ID = a.PATIENT_ID
        WHERE ${fullWhereSql}
        ORDER BY a.CREATED_AT DESC
        OFFSET :${offsetBindIdx} ROWS FETCH NEXT :${limitBindIdx} ROWS ONLY
      `;

      const countFilteredSql = `
        SELECT COUNT(*) AS TOTAL
        FROM AUDIT_LOGS a
        LEFT JOIN USERS u ON u.ID = a.ACTOR_USER_ID
        LEFT JOIN PATIENTS p ON p.ID = a.PATIENT_ID
        WHERE ${fullWhereSql}
      `;

      const countersSql = `
        SELECT
          COUNT(*) AS TOTAL_EVENTOS,
          NVL(SUM(CASE WHEN (${EFFECTIVE_DOMAIN_CATEGORY_SQL}) IN (${CLINICAL_CATEGORIES_IN_SQL}) THEN 1 ELSE 0 END), 0) AS ACOES_CLINICAS,
          NVL(SUM(CASE WHEN (${EFFECTIVE_DOMAIN_CATEGORY_SQL}) = 'PORTABILIDADE' OR a.ACTION_TYPE IN (${PORTABILITY_ACTIONS_IN_SQL}) THEN 1 ELSE 0 END), 0) AS PORTABILIDADE,
          NVL(SUM(CASE WHEN a.ACTION_TYPE IN (${SECURITY_ALERT_ACTIONS_IN_SQL}) THEN 1 ELSE 0 END), 0) AS ALERTAS_SEGURANCA
        FROM AUDIT_LOGS a
        LEFT JOIN USERS u ON u.ID = a.ACTOR_USER_ID
        LEFT JOIN PATIENTS p ON p.ID = a.PATIENT_ID
        WHERE ${baseWhereSql}
      `;

      const usersSql = `
        SELECT ID, FULL_NAME, USERNAME, CARGO, ROLE
        FROM USERS
        WHERE ORGANIZATION_ID = :1
          AND DELETED_AT IS NULL
          AND ROLE <> 'PATIENT'
        ORDER BY FULL_NAME ASC
      `;

      // Concorrência limitada a 2 para respeitar o poolMax=2 do Oracle ADB Always Free
      const [rows, countRows, counterRows, userRows] = await runWithConcurrency(
        [
          () =>
            ds.query(selectColumnsSql, [...fullValues, offset, pageSize]) as Promise<
              Array<Record<string, unknown>>
            >,
          () =>
            ds.query(countFilteredSql, fullValues) as Promise<
              Array<Record<string, unknown>>
            >,
          () =>
            ds.query(countersSql, baseValues) as Promise<
              Array<Record<string, unknown>>
            >,
          () =>
            ds.query(usersSql, [params.organizationId]) as Promise<
              Array<Record<string, unknown>>
            >,
        ],
        2,
      );

      const countRow = (countRows as Array<Record<string, unknown>>)[0] || {};
      const total = Number(getCol(countRow, "TOTAL") ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pageSize));

      const c = (counterRows as Array<Record<string, unknown>>)[0] || {};
      const contadores: AuditLogContadoresDTO = {
        totalEventos: Number(getCol(c, "TOTAL_EVENTOS") ?? 0),
        acoesClinicas: Number(getCol(c, "ACOES_CLINICAS") ?? 0),
        portabilidade: Number(getCol(c, "PORTABILIDADE") ?? 0),
        alertasSeguranca: Number(getCol(c, "ALERTAS_SEGURANCA") ?? 0),
      };

      const usuarios: AuditUsuarioFiltroDTO[] = (
        userRows as Array<Record<string, unknown>>
      ).map((u) => {
        const cargo = (
          getStr(u, "CARGO") ||
          getStr(u, "ROLE") ||
          "MEDICO"
        ).toUpperCase();
        const username = getStr(u, "USERNAME") || "";
        return {
          id: getStr(u, "ID") || "",
          nome: getStr(u, "FULL_NAME") || username,
          username,
          cargo,
          cargoLabel: formatRoleAuditLabel(cargo),
        };
      });

      return {
        sucesso: true,
        clinicaNome,
        paginacao: {
          page,
          pageSize,
          total,
          totalPages,
        },
        contadores,
        usuarios,
        registros: (rows as Array<Record<string, unknown>>).map(enrichAuditRow),
      };
    },
    { label: "auditoria:list" },
  );
}

// ============================================================================
// EXPORTAÇÃO CSV (EXCEL PT-BR + PROTEÇÃO CONTRA FORMULA INJECTION)
// ============================================================================

const FORMULA_INJECTION_START_RE = /^[=+\-@\t\r]/;

export function escapeCsvCellPtBr(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  let str = String(raw).replace(/\r\n/g, " ").replace(/[\r\n]/g, " ");

  // Proteção rigorosa contra CSV / Formula Injection (=, +, -, @, \t, \r)
  if (FORMULA_INJECTION_START_RE.test(str)) {
    str = `'${str}`;
  }

  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function gerarCsvAuditoriaClinica(
  params: AuditFilterParams,
): Promise<{ csv: string; totalLinhas: number }> {
  const MAX_EXPORT_ROWS = 50_000;

  await ensureAuditLogsSchema();

  return withOracleRetry(
    async () => {
      const ds = await getDataSource();
      const { baseWhereSql, baseValues, categoryConditionSql, categoryValues } =
        buildBaseWhereClause(params);

      const fullWhereSql = categoryConditionSql
        ? `${baseWhereSql} AND ${categoryConditionSql}`
        : baseWhereSql;
      const fullValues = [...baseValues, ...categoryValues];
      const limitBindIdx = fullValues.length + 1;

      const rows = (await ds.query(
        `
        SELECT
          a.ID,
          a.ORGANIZATION_ID,
          a.ACTOR_USER_ID,
          a.ACTOR_ROLE,
          a.USER_ROLE,
          a.ACTOR_NAME,
          a.ACTOR_USERNAME,
          a.ACTION_TYPE,
          a.CATEGORY,
          a.DOMAIN_CATEGORY,
          a.TARGET_ENTITY,
          a.TARGET_ENTITY_ID,
          a.RESOURCE_TYPE,
          a.RESOURCE_ID,
          a.PATIENT_ID,
          a.SEVERITY,
          a.SUMMARY,
          a.METADATA_SANITIZED,
          a.IP_ADDRESS,
          a.IP_HASH,
          a.USER_AGENT,
          a.CREATED_AT,
          u.FULL_NAME AS JOINED_FULL_NAME,
          u.USERNAME AS JOINED_USERNAME,
          u.CARGO AS JOINED_CARGO,
          p.FULL_NAME AS JOINED_PATIENT_NAME
        FROM AUDIT_LOGS a
        LEFT JOIN USERS u ON u.ID = a.ACTOR_USER_ID
        LEFT JOIN PATIENTS p ON p.ID = a.PATIENT_ID
        WHERE ${fullWhereSql}
        ORDER BY a.CREATED_AT DESC
        FETCH FIRST :${limitBindIdx} ROWS ONLY
        `,
        [...fullValues, MAX_EXPORT_ROWS],
      )) as Array<Record<string, unknown>>;

      const enriched = rows.map(enrichAuditRow);
      const header = [
        "Data/Hora (Brasília)",
        "Usuário",
        "Cargo",
        "Categoria",
        "Ação",
        "Detalhes",
        "IP",
      ]
        .map(escapeCsvCellPtBr)
        .join(";");

      const lines = [header];
      for (const item of enriched) {
        const usuarioCol = item.usuarioUsername
          ? `${item.usuarioNome} (@${item.usuarioUsername})`
          : item.usuarioNome;
        lines.push(
          [
            item.dataHoraBrasilia,
            usuarioCol,
            item.cargoLabel,
            item.categoriaLabel,
            item.acaoLabel,
            item.detalhes,
            item.ip,
          ]
            .map(escapeCsvCellPtBr)
            .join(";"),
        );
      }

      // UTF-8 BOM (\uFEFF) para reconhecimento automático de acentuação no Excel PT-BR
      return {
        csv: `\uFEFF${lines.join("\r\n")}\r\n`,
        totalLinhas: enriched.length,
      };
    },
    { label: "auditoria:export-csv" },
  );
}
