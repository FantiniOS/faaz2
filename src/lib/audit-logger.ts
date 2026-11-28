// ============================================================================
// SERVIÇO CENTRALIZADO DE AUDITORIA IMUTÁVEL (LGPD & CFM) — CLÍNICA FAAZ
// Dialeto: Oracle Autonomous Database (TypeORM + node-oracledb Thin Mode)
// ============================================================================
// • Append-only na tabela `AUDIT_LOGS` (nunca altera nem apaga registros)
// • Fail-safe: nunca derruba uma operação clínica ou de login se o log falhar
// • Sanitização estrita: jamais grava senhas, password_hash, tokens JWT,
//   cookies, segredos MFA ou texto integral de evoluções/prescrições médicas
// • Deduplicação de janela curta (2 min) para PRONTUARIO_VIEWED
// ============================================================================

import crypto from "crypto";
import { getDataSource } from "@/lib/db/data-source";
import { extractOracleErrorInfo } from "@/lib/db/oracle-utils";
import { ensureAuditLogsSchema } from "@/lib/db/audit-bootstrap";
import type { UserSessionPayload } from "@/lib/auth-rbac";
import {
  AUDIT_ACTION_CATALOG,
  type AuditActionCode,
  type AuditDbCategory,
  type AuditDbSeverity,
  type AuditDomainCategory,
} from "@/lib/audit-types";

// ============================================================================
// 1. SANITIZAÇÃO ESTRITA DE METADADOS (ZERO DADOS PROIBIDOS)
// ============================================================================

const FORBIDDEN_METADATA_KEY_RE =
  /(pass|senha|secret|token|jwt|cookie|authorization|mfa|hash|evolucao|conduta|prescricao|queixa|anamnese|diagnostico|observac|laudo|medicac|alergia|comorbidade)/i;

const FORBIDDEN_VALUE_PATTERNS = [
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, // JWT
  /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{20,}/g, // bcrypt hash
  /(?:endoc_session|frdoc_session)\s*=\s*[^;\s]+/gi, // session cookie
  /Bearer\s+[A-Za-z0-9._-]+/gi, // Bearer token
];

function sanitizeScalarString(raw: string, maxLen: number = 220): string {
  let clean = raw.replace(/[\r\n\t]+/g, " ").trim();
  for (const pattern of FORBIDDEN_VALUE_PATTERNS) {
    clean = clean.replace(pattern, "[REDACTED]");
  }
  return clean.slice(0, maxLen);
}

export function sanitizeAuditMetadata(
  input: Record<string, unknown> | undefined | null,
  depth: number = 0,
): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input) || depth > 3) {
    return {};
  }

  const out: Record<string, unknown> = {};
  const entries = Object.entries(input).slice(0, 30);

  for (const [key, val] of entries) {
    if (!key || FORBIDDEN_METADATA_KEY_RE.test(key)) {
      continue;
    }
    if (val === undefined) continue;
    if (val === null || typeof val === "boolean") {
      out[key] = val;
    } else if (typeof val === "number") {
      out[key] = Number.isFinite(val) ? val : null;
    } else if (typeof val === "string") {
      out[key] = sanitizeScalarString(val, 220);
    } else if (Array.isArray(val)) {
      out[key] = val
        .slice(0, 20)
        .map((item) => {
          if (item === null || typeof item === "boolean") return item;
          if (typeof item === "number") return Number.isFinite(item) ? item : null;
          if (typeof item === "string") return sanitizeScalarString(item, 100);
          return undefined;
        })
        .filter((item) => item !== undefined);
    } else if (typeof val === "object") {
      const nested = sanitizeAuditMetadata(
        val as Record<string, unknown>,
        depth + 1,
      );
      if (Object.keys(nested).length > 0) {
        out[key] = nested;
      }
    }
  }

  return out;
}

// ============================================================================
// 2. EXTRAÇÃO DE IP E USER-AGENT RESUMIDO
// ============================================================================

type HeaderCarrier =
  | Request
  | { headers?: Headers | Record<string, string | string[] | undefined> }
  | null
  | undefined;

function readHeader(req: HeaderCarrier, name: string): string | null {
  if (!req || !("headers" in req) || !req.headers) return null;
  if (typeof (req.headers as Headers).get === "function") {
    return (req.headers as Headers).get(name);
  }
  const obj = req.headers as Record<string, string | string[] | undefined>;
  const val = obj[name] ?? obj[name.toLowerCase()] ?? obj[name.toUpperCase()];
  if (Array.isArray(val)) return val[0] ?? null;
  return typeof val === "string" ? val : null;
}

export function extrairIpAuditoria(
  req?: HeaderCarrier,
  explicitIp?: string | null,
): string {
  const candidate = explicitIp?.trim();
  if (candidate) {
    return candidate.split(",")[0].trim().slice(0, 64) || "127.0.0.1";
  }

  const xForwardedFor = readHeader(req, "x-forwarded-for");
  if (xForwardedFor) {
    const firstIp = xForwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp.slice(0, 64);
  }

  const xRealIp = readHeader(req, "x-real-ip");
  if (xRealIp?.trim()) {
    return xRealIp.trim().slice(0, 64);
  }

  return "127.0.0.1";
}

export function resumirUserAgent(rawUa?: string | null): string | null {
  if (!rawUa || typeof rawUa !== "string") return null;
  const ua = rawUa.trim();
  if (!ua) return null;

  const lower = ua.toLowerCase();
  let browser = "";
  if (lower.includes("edg/")) browser = "Edge";
  else if (lower.includes("opr/") || lower.includes("opera")) browser = "Opera";
  else if (lower.includes("chrome/") && !lower.includes("chromium")) browser = "Chrome";
  else if (lower.includes("firefox/")) browser = "Firefox";
  else if (lower.includes("safari/") && !lower.includes("chrome/")) browser = "Safari";
  else if (lower.includes("expo") || lower.includes("okhttp") || lower.includes("cfnetwork"))
    browser = "App Mobile";
  else if (lower.includes("curl/")) browser = "cURL";
  else if (lower.includes("node") || lower.includes("undici")) browser = "Node/API";

  let os = "";
  if (lower.includes("windows")) os = "Windows";
  else if (lower.includes("iphone") || lower.includes("ipad") || lower.includes("ios")) os = "iOS";
  else if (lower.includes("android")) os = "Android";
  else if (lower.includes("mac os") || lower.includes("macintosh")) os = "macOS";
  else if (lower.includes("linux")) os = "Linux";

  if (browser && os) return `${browser} / ${os}`.slice(0, 120);
  if (browser) return browser.slice(0, 120);
  return sanitizeScalarString(ua, 120);
}

// ============================================================================
// 3. DEDUPLICAÇÃO LEVE (PRONTUARIO_VIEWED — JANELA DE 2 MINUTOS) + CACHE LEVE
// ============================================================================

const PRONTUARIO_DEDUPE_WINDOW_MS = 2 * 60 * 1000;
const ACTOR_CACHE_TTL_MS = 60 * 1000;
const DEFAULT_ORG_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedActorInfo {
  fullName: string;
  username: string;
  cargo: string;
  role: string;
  organizationId: string;
  expiresAt: number;
}

const globalAuditState = globalThis as unknown as {
  __faazProntuarioViewDedupe?: Map<string, number>;
  __faazAuditActorCache?: Map<string, CachedActorInfo>;
  __faazAuditDefaultOrg?: { id: string; expiresAt: number };
  __faazAuditHasExtendedCols?: boolean | null;
};

function getProntuarioDedupeMap(): Map<string, number> {
  if (!globalAuditState.__faazProntuarioViewDedupe) {
    globalAuditState.__faazProntuarioViewDedupe = new Map<string, number>();
  }
  return globalAuditState.__faazProntuarioViewDedupe;
}

function getActorCacheMap(): Map<string, CachedActorInfo> {
  if (!globalAuditState.__faazAuditActorCache) {
    globalAuditState.__faazAuditActorCache = new Map<string, CachedActorInfo>();
  }
  return globalAuditState.__faazAuditActorCache;
}

function shouldDedupeProntuarioView(
  organizationId: string,
  userId: string | null,
  patientId: string | null,
): boolean {
  if (!userId || !patientId) return false;
  const map = getProntuarioDedupeMap();
  const now = Date.now();

  if (map.size > 500) {
    for (const [k, ts] of map.entries()) {
      if (now - ts >= PRONTUARIO_DEDUPE_WINDOW_MS) {
        map.delete(k);
      }
    }
  }

  const key = `${organizationId}:${userId}:${patientId}`;
  const lastTs = map.get(key);
  if (lastTs !== undefined && now - lastTs < PRONTUARIO_DEDUPE_WINDOW_MS) {
    return true;
  }

  map.set(key, now);
  return false;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pickRowField(
  row: Record<string, unknown> | undefined,
  upperKey: string,
): string | null {
  if (!row) return null;
  const val = row[upperKey] ?? row[upperKey.toLowerCase()];
  if (typeof val === "string") return val.trim() || null;
  return null;
}

async function resolveActorInfo(
  userId: string | null,
): Promise<CachedActorInfo | null> {
  if (!userId || !UUID_RE.test(userId)) return null;

  const cache = getActorCacheMap();
  const now = Date.now();
  const hit = cache.get(userId);
  if (hit && hit.expiresAt > now) {
    return hit;
  }

  try {
    const ds = await getDataSource();
    const rows = (await ds.query(
      `SELECT ID, ORGANIZATION_ID, FULL_NAME, USERNAME, CARGO, ROLE
       FROM USERS
       WHERE ID = :1
       FETCH FIRST 1 ROWS ONLY`,
      [userId],
    )) as Array<Record<string, unknown>>;

    const row = rows[0];
    const orgId = pickRowField(row, "ORGANIZATION_ID");
    if (!row || !orgId) return null;

    const cargo = pickRowField(row, "CARGO") || pickRowField(row, "ROLE") || "DESCONHECIDO";
    const role = pickRowField(row, "ROLE") || cargo;

    const info: CachedActorInfo = {
      fullName: pickRowField(row, "FULL_NAME") || "",
      username: pickRowField(row, "USERNAME") || "",
      cargo,
      role,
      organizationId: orgId,
      expiresAt: now + ACTOR_CACHE_TTL_MS,
    };

    if (cache.size > 200) cache.clear();
    cache.set(userId, info);
    return info;
  } catch {
    return null;
  }
}

async function resolveDefaultOrganizationId(): Promise<string | null> {
  const now = Date.now();
  if (
    globalAuditState.__faazAuditDefaultOrg &&
    globalAuditState.__faazAuditDefaultOrg.expiresAt > now
  ) {
    return globalAuditState.__faazAuditDefaultOrg.id;
  }

  try {
    const ds = await getDataSource();
    const rows = (await ds.query(
      `SELECT ID FROM ORGANIZATIONS ORDER BY CREATED_AT ASC FETCH FIRST 1 ROWS ONLY`,
    )) as Array<Record<string, unknown>>;
    const id = pickRowField(rows[0], "ID");
    if (id) {
      globalAuditState.__faazAuditDefaultOrg = {
        id,
        expiresAt: now + DEFAULT_ORG_CACHE_TTL_MS,
      };
    }
    return id;
  } catch {
    return null;
  }
}

async function resolveOrganizationFromPatient(
  patientId: string | null,
): Promise<string | null> {
  if (!patientId || !UUID_RE.test(patientId)) return null;
  try {
    const ds = await getDataSource();
    const rows = (await ds.query(
      `SELECT ORGANIZATION_ID FROM PATIENTS WHERE ID = :1 FETCH FIRST 1 ROWS ONLY`,
      [patientId],
    )) as Array<Record<string, unknown>>;
    return pickRowField(rows[0], "ORGANIZATION_ID");
  } catch {
    return null;
  }
}

// ============================================================================
// 4. API PRINCIPAL: registrarAuditoria() e registrarAcessoNegado()
// ============================================================================

export type AuditSessionLike = Partial<UserSessionPayload> & {
  sub?: string;
  role?: string;
};

export interface RegistrarAuditoriaParams {
  action: AuditActionCode;
  category?: AuditDomainCategory;
  summary: string;
  resourceType?: string;
  resourceId?: string | null;
  patientId?: string | null;
  organizationId?: string | null;
  sessao?: AuditSessionLike | null;
  actorUserId?: string | null;
  actorName?: string | null;
  actorUsername?: string | null;
  actorRole?: string | null;
  req?: HeaderCarrier;
  clientIp?: string | null;
  userAgent?: string | null;
  severity?: AuditDbSeverity;
  metadata?: Record<string, unknown>;
}

/**
 * Grava um evento imutável (append-only) na trilha `AUDIT_LOGS` no Oracle ADB.
 * Seguro contra falhas: nunca lança exceção nem interrompe o fluxo clínico.
 */
export async function registrarAuditoria(
  params: RegistrarAuditoriaParams,
): Promise<boolean> {
  try {
    // Garante aditivamente as colunas estendidas uma única vez por processo
    await ensureAuditLogsSchema().catch(() => {});

    const metaDef = AUDIT_ACTION_CATALOG[params.action];
    const domainCategory: AuditDomainCategory =
      params.category || metaDef?.domainCategory || "SEGURANCA";
    const dbCategory: AuditDbCategory = metaDef?.dbCategory || "SYSTEM";
    const dbSeverity: AuditDbSeverity =
      params.severity || metaDef?.dbSeverity || "NORMAL";

    const rawCandidateUserId =
      params.actorUserId !== undefined
        ? params.actorUserId
        : params.sessao?.userId || params.sessao?.sub || null;

    const isPacienteSession =
      (params.actorRole || params.sessao?.cargo || params.sessao?.role || "")
        .trim()
        .toUpperCase() === "PACIENTE";

    // `ACTOR_USER_ID` possui FK para `USERS(ID)` — tokens de paciente guardam patient.id,
    // portanto somente gravamos `ACTOR_USER_ID` quando o ator realmente existe na tabela `USERS`.
    const actorInfo =
      !isPacienteSession && rawCandidateUserId
        ? await resolveActorInfo(rawCandidateUserId)
        : null;

    const actorUserIdForFk = actorInfo ? rawCandidateUserId : null;

    const patientIdSafe =
      params.patientId && UUID_RE.test(params.patientId)
        ? params.patientId
        : null;

    let organizationId =
      (params.organizationId || "").trim() ||
      (params.sessao?.organizationId || "").trim() ||
      actorInfo?.organizationId ||
      null;

    if (!organizationId && patientIdSafe) {
      organizationId = await resolveOrganizationFromPatient(patientIdSafe);
    }
    if (!organizationId) {
      organizationId = await resolveDefaultOrganizationId();
    }
    if (!organizationId) {
      console.warn(
        `[AUDIT] Organização não resolvida para evento ${params.action}; pulando persistência.`,
      );
      return false;
    }

    // Deduplicação leve de 2 minutos para visualização de prontuário
    if (
      params.action === "PRONTUARIO_VIEWED" &&
      shouldDedupeProntuarioView(
        organizationId,
        actorUserIdForFk || rawCandidateUserId,
        patientIdSafe || params.resourceId || null,
      )
    ) {
      return false;
    }

    const actorName = sanitizeScalarString(
      params.actorName ||
        params.sessao?.nome ||
        actorInfo?.fullName ||
        (params.actorUsername ? `@${params.actorUsername}` : "Sistema"),
      160,
    );

    const actorUsername =
      sanitizeScalarString(
        params.actorUsername || actorInfo?.username || "",
        80,
      ) || null;

    const actorRole = sanitizeScalarString(
      params.actorRole ||
        params.sessao?.cargo ||
        params.sessao?.role ||
        actorInfo?.cargo ||
        "DESCONHECIDO",
      40,
    ).toUpperCase();

    const resourceType = sanitizeScalarString(
      params.resourceType || "SYSTEM",
      60,
    ).toUpperCase();

    const resourceId = params.resourceId
      ? sanitizeScalarString(String(params.resourceId), 36)
      : null;

    const summary = sanitizeScalarString(
      params.summary || metaDef?.label || params.action,
      500,
    );

    const ipAddress = extrairIpAuditoria(params.req, params.clientIp);
    const ipHash = ipAddress
      ? crypto.createHash("sha256").update(ipAddress).digest("hex")
      : null;

    const rawUa =
      params.userAgent !== undefined
        ? params.userAgent
        : readHeader(params.req, "user-agent");
    const userAgentSummary = resumirUserAgent(rawUa);

    const sanitizedMeta = sanitizeAuditMetadata({
      ...(params.metadata || {}),
      actorNome: actorName,
      ...(actorUsername ? { actorUsername } : {}),
      domainCategory,
      summary,
      ipAddress,
    });

    const auditId = crypto.randomUUID();
    const metadataJson = JSON.stringify(sanitizedMeta);
    const ds = await getDataSource();

    try {
      await ds.query(
        `INSERT INTO AUDIT_LOGS (
           ID,
           ORGANIZATION_ID,
           ACTOR_USER_ID,
           ACTOR_ROLE,
           USER_ROLE,
           ACTOR_NAME,
           ACTOR_USERNAME,
           ACTION_TYPE,
           CATEGORY,
           DOMAIN_CATEGORY,
           TARGET_ENTITY,
           TARGET_ENTITY_ID,
           RESOURCE_TYPE,
           RESOURCE_ID,
           PATIENT_ID,
           SEVERITY,
           SUMMARY,
           METADATA_SANITIZED,
           IP_ADDRESS,
           IP_HASH,
           USER_AGENT,
           CREATED_BY,
           UPDATED_BY
         ) VALUES (
           :1, :2, :3, :4, :5, :6, :7, :8, :9, :10,
           :11, :12, :13, :14, :15, :16, :17, :18, :19, :20,
           :21, :22, :23
         )`,
        [
          auditId,
          organizationId,
          actorUserIdForFk,
          actorRole,
          actorRole,
          actorName || null,
          actorUsername,
          params.action,
          dbCategory,
          domainCategory,
          resourceType,
          resourceId,
          resourceType,
          resourceId,
          patientIdSafe,
          dbSeverity,
          summary || null,
          metadataJson,
          ipAddress || null,
          ipHash,
          userAgentSummary,
          actorUserIdForFk,
          actorUserIdForFk,
        ],
      );
      globalAuditState.__faazAuditHasExtendedCols = true;
    } catch (insertErr: unknown) {
      // Fallback seguro (ORA-00904: invalid identifier) caso alguma coluna estendida ainda não exista
      const info = extractOracleErrorInfo(insertErr);
      if (info.errorNum === 904) {
        globalAuditState.__faazAuditHasExtendedCols = false;
        await ds.query(
          `INSERT INTO AUDIT_LOGS (
             ID, ORGANIZATION_ID, ACTOR_USER_ID, ACTOR_ROLE, ACTION_TYPE, CATEGORY,
             TARGET_ENTITY, TARGET_ENTITY_ID, PATIENT_ID, SEVERITY,
             METADATA_SANITIZED, IP_HASH, USER_AGENT, CREATED_BY, UPDATED_BY
           ) VALUES (
             :1, :2, :3, :4, :5, :6, :7, :8, :9, :10, :11, :12, :13, :14, :15
           )`,
          [
            auditId,
            organizationId,
            actorUserIdForFk,
            actorRole,
            params.action,
            dbCategory,
            resourceType,
            resourceId,
            patientIdSafe,
            dbSeverity,
            metadataJson,
            ipHash,
            userAgentSummary,
            actorUserIdForFk,
            actorUserIdForFk,
          ],
        );
      } else {
        throw insertErr;
      }
    }

    return true;
  } catch (err) {
    console.warn(`[AUDIT][${params.action}] Falha silenciosa ao gravar auditoria:`, err);
    return false;
  }
}

/**
 * Helper padronizado para registrar bloqueios RBAC / Sigilo Médico (HTTP 403).
 */
export async function registrarAcessoNegado(params: {
  req?: HeaderCarrier;
  sessao?: AuditSessionLike | null;
  rota: string;
  motivo?: string;
  patientId?: string | null;
  organizationId?: string | null;
}): Promise<void> {
  const rotaClean = sanitizeScalarString(params.rota, 140);
  const cargo = (
    params.sessao?.cargo ||
    params.sessao?.role ||
    "DESCONHECIDO"
  )
    .trim()
    .toUpperCase();
  const motivoTxt = params.motivo
    ? ` — ${sanitizeScalarString(params.motivo, 180)}`
    : "";

  await registrarAuditoria({
    action: "ACCESS_DENIED",
    category: "SEGURANCA",
    resourceType: "ROUTE",
    resourceId: null,
    patientId: params.patientId ?? null,
    organizationId: params.organizationId ?? params.sessao?.organizationId ?? null,
    sessao: params.sessao ?? null,
    req: params.req,
    severity: "CRITICAL",
    summary: `Acesso bloqueado (403) para perfil ${cargo} em ${rotaClean}${motivoTxt}`,
    metadata: {
      rota: rotaClean,
      httpStatus: 403,
      cargoBloqueado: cargo,
    },
  });
}
