"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Filter,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  User,
  X,
} from "lucide-react";
import {
  AUDIT_CATEGORY_LABELS,
  AUDIT_DOMAIN_CATEGORIES,
  type AuditListResponseDTO,
  type AuditLogContadoresDTO,
  type AuditLogItemDTO,
  type AuditUsuarioFiltroDTO,
  type AuditVisualLevel,
} from "@/lib/audit-types";
import { getHojeBR, subtrairDiasDataBR } from "@/lib/date-br";

type PeriodoPreset = "7d" | "30d" | "personalizado";

const LEVEL_BADGE_STYLES: Record<
  AuditVisualLevel,
  { badge: string; dot: string }
> = {
  info: {
    badge: "bg-sky-50 text-sky-800 border-sky-200",
    dot: "bg-sky-500",
  },
  success: {
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-500",
  },
  warning: {
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  critical: {
    badge: "bg-rose-50 text-rose-800 border-rose-200",
    dot: "bg-rose-600",
  },
};

function getRoleBadgeClass(cargo: string): string {
  const norm = cargo.trim().toUpperCase();
  if (norm === "DONO_CLINICA" || norm === "CLINIC_ADMIN") {
    return "bg-emerald-50 text-emerald-800 border-emerald-200";
  }
  if (norm === "MEDICO" || norm === "DOCTOR") {
    return "bg-sky-50 text-sky-800 border-sky-200";
  }
  if (norm === "SECRETARIA" || norm === "RECEPTIONIST") {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  if (norm === "ADMINISTRADOR" || norm === "ADMIN") {
    return "bg-violet-50 text-violet-800 border-violet-200";
  }
  if (norm === "PACIENTE" || norm === "PATIENT") {
    return "bg-teal-50 text-teal-800 border-teal-200";
  }
  return "bg-slate-100 text-slate-600 border-slate-200";
}

function extractFilenameFromDisposition(
  header: string | null,
  fallback: string,
): string {
  if (!header) return fallback;
  const match = header.match(/filename\*?=(?:UTF-8'')?"?([^";\r\n]+)"?/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1].trim());
    } catch {
      return match[1].trim();
    }
  }
  return fallback;
}

export function AuditoriaClinicaTab() {
  const hojeIso = useMemo(() => getHojeBR(), []);

  const [preset, setPreset] = useState<PeriodoPreset>("30d");
  const [dataInicio, setDataInicio] = useState<string>(() =>
    subtrairDiasDataBR(getHojeBR(), 29),
  );
  const [dataFim, setDataFim] = useState<string>(() => getHojeBR());
  const [usuarioId, setUsuarioId] = useState<string>("");
  const [categoria, setCategoria] = useState<string>("TODAS");
  const [buscaInput, setBuscaInput] = useState<string>("");
  const [buscaAplicada, setBuscaAplicada] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  const [carregando, setCarregando] = useState<boolean>(true);
  const [erro, setErro] = useState<string | null>(null);
  const [exportando, setExportando] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    tipo: "sucesso" | "erro";
    texto: string;
  } | null>(null);

  const [clinicaNome, setClinicaNome] = useState<string>("");
  const [registros, setRegistros] = useState<AuditLogItemDTO[]>([]);
  const [usuarios, setUsuarios] = useState<AuditUsuarioFiltroDTO[]>([]);
  const [contadores, setContadores] = useState<AuditLogContadoresDTO>({
    totalEventos: 0,
    acoesClinicas: 0,
    portabilidade: 0,
    alertasSeguranca: 0,
  });
  const [paginacao, setPaginacao] = useState({
    page: 1,
    pageSize: 25,
    total: 0,
    totalPages: 1,
  });

  // Debounce leve na busca textual
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setBuscaAplicada(buscaInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [buscaInput]);

  const buildQueryString = useCallback(
    (includePagination: boolean) => {
      const sp = new URLSearchParams();
      if (dataInicio) sp.set("dataInicio", dataInicio);
      if (dataFim) sp.set("dataFim", dataFim);
      if (usuarioId) sp.set("usuarioId", usuarioId);
      if (categoria && categoria !== "TODAS") sp.set("categoria", categoria);
      if (buscaAplicada) sp.set("busca", buscaAplicada);
      if (includePagination) {
        sp.set("page", String(page));
        sp.set("pageSize", String(pageSize));
      }
      return sp.toString();
    },
    [dataInicio, dataFim, usuarioId, categoria, buscaAplicada, page, pageSize],
  );

  const carregarAuditoria = useCallback(async () => {
    if (dataInicio && dataFim && dataInicio > dataFim) {
      setErro("A Data Início não pode ser posterior à Data Fim.");
      setCarregando(false);
      return;
    }

    setCarregando(true);
    setErro(null);

    try {
      const qs = buildQueryString(true);
      const res = await fetch(`/api/clinica/auditoria?${qs}`, {
        cache: "no-store",
      });

      if (res.status === 403) {
        setErro(
          "Acesso restrito à Diretoria Clínica para consulta da trilha de Auditoria de Acessos (LGPD).",
        );
        return;
      }

      if (!res.ok) {
        setErro("Não foi possível carregar os registros de auditoria.");
        return;
      }

      const data = (await res.json()) as AuditListResponseDTO;
      setClinicaNome(data.clinicaNome || "Clínica FAAZ");
      setRegistros(data.registros || []);
      setUsuarios(data.usuarios || []);
      setContadores(
        data.contadores || {
          totalEventos: 0,
          acoesClinicas: 0,
          portabilidade: 0,
          alertasSeguranca: 0,
        },
      );
      setPaginacao(
        data.paginacao || { page: 1, pageSize, total: 0, totalPages: 1 },
      );
    } catch {
      setErro("Erro de conexão ao consultar a trilha de auditoria.");
    } finally {
      setCarregando(false);
    }
  }, [buildQueryString, dataInicio, dataFim, pageSize]);

  useEffect(() => {
    void carregarAuditoria();
  }, [carregarAuditoria]);

  const selecionarPreset = (novoPreset: PeriodoPreset) => {
    setPreset(novoPreset);
    setPage(1);
    setFeedback(null);
    const hoje = getHojeBR();
    if (novoPreset === "7d") {
      setDataInicio(subtrairDiasDataBR(hoje, 6));
      setDataFim(hoje);
    } else if (novoPreset === "30d") {
      setDataInicio(subtrairDiasDataBR(hoje, 29));
      setDataFim(hoje);
    }
  };

  const aplicarFiltroCard = (novaCategoria: string) => {
    setCategoria((prev) =>
      prev === novaCategoria && novaCategoria !== "TODAS"
        ? "TODAS"
        : novaCategoria,
    );
    setPage(1);
  };

  const limparFiltros = () => {
    const hoje = getHojeBR();
    setPreset("30d");
    setDataInicio(subtrairDiasDataBR(hoje, 29));
    setDataFim(hoje);
    setUsuarioId("");
    setCategoria("TODAS");
    setBuscaInput("");
    setBuscaAplicada("");
    setPage(1);
    setFeedback(null);
  };

  const handleExportarCsv = async () => {
    if (dataInicio && dataFim && dataInicio > dataFim) {
      setFeedback({
        tipo: "erro",
        texto: "Corrija o intervalo de datas antes de exportar o relatório.",
      });
      return;
    }

    setExportando(true);
    setFeedback(null);

    try {
      const qs = buildQueryString(false);
      const res = await fetch(`/api/clinica/auditoria/exportar?${qs}`, {
        cache: "no-store",
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        setFeedback({
          tipo: "erro",
          texto:
            errData?.error ||
            "Não foi possível exportar o relatório de auditoria.",
        });
        return;
      }

      const blob = await res.blob();
      const fallbackName = `Clinica_FAAZ_Auditoria_LGPD_${getHojeBR()}.csv`;
      const filename = extractFilenameFromDisposition(
        res.headers.get("content-disposition"),
        fallbackName,
      );

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setFeedback({
        tipo: "sucesso",
        texto: `Relatório "${filename}" gerado com sucesso (compatível com Excel PT-BR) e registrado na trilha de auditoria.`,
      });

      // Recarrega a lista para exibir o registro AUDIT_REPORT_EXPORTED
      void carregarAuditoria();
    } catch {
      setFeedback({
        tipo: "erro",
        texto: "Erro de conexão ao gerar o relatório CSV de auditoria.",
      });
    } finally {
      setExportando(false);
    }
  };

  const temFiltroAtivo =
    usuarioId !== "" ||
    categoria !== "TODAS" ||
    buscaAplicada !== "" ||
    preset !== "30d";

  const inicioExibido =
    paginacao.total === 0 ? 0 : (paginacao.page - 1) * paginacao.pageSize + 1;
  const fimExibido = Math.min(
    paginacao.page * paginacao.pageSize,
    paginacao.total,
  );

  return (
    <div className="space-y-5">
      {/* Cabeçalho Executivo — Selo Trilha Imutável LGPD & CFM */}
      <div className="cl-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-l-4 border-l-emerald-600">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
              <Lock className="w-3 h-3" />
              <span>Trilha Imutável (LGPD &amp; CFM)</span>
            </span>
            {clinicaNome && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                <ShieldCheck className="w-3 h-3 text-emerald-600" />
                <span>{clinicaNome}</span>
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
            Auditoria de Acessos e Movimentações Clínicas
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
            Registro permanente de acessos, alterações clínicas e movimentações
            de dados. Nenhum registro pode ser alterado ou excluído.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void carregarAuditoria()}
            disabled={carregando}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 hover:border-emerald-300 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
            title="Atualizar trilha de auditoria"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${carregando ? "animate-spin" : ""}`}
            />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportarCsv()}
            disabled={exportando || carregando}
            className="cl-btn-primary px-4 py-2 text-xs active:scale-95 disabled:opacity-60"
          >
            {exportando ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Gerando CSV...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Exportar Relatório (.CSV)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Feedback de exportação */}
      {feedback && (
        <div
          className={`rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs font-semibold ${
            feedback.tipo === "sucesso"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
              : "bg-rose-50 border border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.tipo === "sucesso" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.texto}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
            aria-label="Fechar mensagem"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Cards de Resumo Clicáveis */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => aplicarFiltroCard("TODAS")}
          className={`cl-card p-4 text-left transition-all cursor-pointer hover:border-emerald-300 ${
            categoria === "TODAS"
              ? "ring-2 ring-emerald-500/25 border-emerald-400 bg-emerald-50/20"
              : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total no Período
            </span>
            <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {contadores.totalEventos.toLocaleString("pt-BR")}
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              eventos registrados
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => aplicarFiltroCard("CLINICAS")}
          className={`cl-card p-4 text-left transition-all cursor-pointer hover:border-sky-300 ${
            categoria === "CLINICAS"
              ? "ring-2 ring-sky-500/25 border-sky-400 bg-sky-50/25"
              : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ações Clínicas
            </span>
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 border border-sky-100 flex items-center justify-center">
              <Stethoscope className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {contadores.acoesClinicas.toLocaleString("pt-BR")}
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              prontuário, exames e dietas
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => aplicarFiltroCard("PORTABILIDADE")}
          className={`cl-card p-4 text-left transition-all cursor-pointer hover:border-violet-300 ${
            categoria === "PORTABILIDADE"
              ? "ring-2 ring-violet-500/25 border-violet-400 bg-violet-50/25"
              : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Portabilidade LGPD / iClinic
            </span>
            <span className="w-8 h-8 rounded-xl bg-violet-50 text-violet-700 border border-violet-100 flex items-center justify-center">
              <Database className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {contadores.portabilidade.toLocaleString("pt-BR")}
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              exportações e importações
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => aplicarFiltroCard("ALERTAS_SEGURANCA")}
          className={`cl-card p-4 text-left transition-all cursor-pointer hover:border-rose-300 ${
            categoria === "ALERTAS_SEGURANCA"
              ? "ring-2 ring-rose-500/25 border-rose-400 bg-rose-50/30"
              : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Alertas de Segurança
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center border ${
                contadores.alertasSeguranca > 0
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : "bg-slate-50 text-slate-500 border-slate-200"
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-extrabold tabular-nums ${
                contadores.alertasSeguranca > 0
                  ? "text-rose-700"
                  : "text-slate-900"
              }`}
            >
              {contadores.alertasSeguranca.toLocaleString("pt-BR")}
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              falhas de login e bloqueios 403
            </span>
          </div>
        </button>
      </div>

      {/* Barra Limpa de Filtros */}
      <div className="cl-card p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          {/* Atalhos de Período */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 self-start shrink-0">
            {(
              [
                { id: "7d", label: "7 dias" },
                { id: "30d", label: "30 dias" },
                { id: "personalizado", label: "Personalizado" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => selecionarPreset(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  preset === opt.id
                    ? "bg-white text-emerald-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Seletor de Usuário */}
          <div className="relative flex-1 min-w-[180px]">
            <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={usuarioId}
              onChange={(e) => {
                setUsuarioId(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por usuário"
              className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
            >
              <option value="">Todos os usuários</option>
              {usuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome} (@{u.username}) — {u.cargoLabel}
                </option>
              ))}
            </select>
          </div>

          {/* Seletor de Categoria */}
          <div className="relative flex-1 min-w-[180px]">
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={categoria}
              onChange={(e) => {
                setCategoria(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por categoria"
              className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
            >
              <option value="TODAS">Todas as categorias</option>
              <option value="CLINICAS">Ações Clínicas (Todas)</option>
              <option value="ALERTAS_SEGURANCA">
                Alertas de Segurança (Falhas / 403)
              </option>
              {AUDIT_DOMAIN_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {AUDIT_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          {/* Campo de Busca */}
          <div className="relative flex-[1.3] min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={buscaInput}
              onChange={(e) => setBuscaInput(e.target.value)}
              placeholder="Buscar por resumo, usuário ou IP..."
              className="no-uppercase w-full pl-8 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
            {buscaInput && (
              <button
                type="button"
                onClick={() => setBuscaInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Limpar busca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {temFiltroAtivo && (
            <button
              type="button"
              onClick={limparFiltros}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap self-start xl:self-auto"
            >
              <X className="w-3.5 h-3.5" />
              <span>Limpar</span>
            </button>
          )}
        </div>

        {/* Inputs de Período Personalizado */}
        {preset === "personalizado" && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-600">
              <CalendarRange className="w-3.5 h-3.5 text-emerald-600" />
              <span>Intervalo (Brasília):</span>
            </span>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-slate-500">
                De
              </label>
              <input
                type="date"
                value={dataInicio}
                max={hojeIso}
                onChange={(e) => {
                  setDataInicio(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-slate-500">
                Até
              </label>
              <input
                type="date"
                value={dataFim}
                max={hojeIso}
                onChange={(e) => {
                  setDataFim(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>
        )}
      </div>

      {/* Erro ou Tabela Imutável Somente Leitura */}
      {erro ? (
        <div className="cl-card p-8 text-center space-y-2 border-rose-200 bg-rose-50/40">
          <AlertCircle className="w-6 h-6 text-rose-600 mx-auto" />
          <p className="text-sm font-bold text-rose-800">{erro}</p>
        </div>
      ) : carregando ? (
        <div className="cl-card flex items-center justify-center py-16">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          <span className="ml-2.5 text-xs font-medium text-slate-500">
            Consultando trilha imutável de auditoria...
          </span>
        </div>
      ) : (
        <div className="cl-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/90 border-b border-slate-200/80">
                <tr>
                  <th className="px-3.5 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap w-[155px]">
                    Data/Hora
                  </th>
                  <th className="px-3 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider w-[210px]">
                    Usuário &amp; Cargo
                  </th>
                  <th className="px-3 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider w-[205px]">
                    Ação
                  </th>
                  <th className="px-3 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Detalhes
                  </th>
                  <th className="px-3.5 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right whitespace-nowrap w-[125px]">
                    IP
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {registros.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-14 text-center text-slate-400 text-xs"
                    >
                      Nenhum evento de auditoria encontrado para os filtros
                      selecionados.
                    </td>
                  </tr>
                ) : (
                  registros.map((item) => {
                    const levelStyle =
                      LEVEL_BADGE_STYLES[item.nivel] || LEVEL_BADGE_STYLES.info;
                    const roleBadgeClass = getRoleBadgeClass(item.cargo);

                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors ${
                          item.nivel === "critical"
                            ? "bg-rose-50/25 hover:bg-rose-50/50"
                            : "hover:bg-slate-50/75"
                        }`}
                      >
                        {/* Data/Hora (Brasília) */}
                        <td className="px-3.5 py-3 align-top whitespace-nowrap">
                          <span className="font-mono text-[11px] font-semibold text-slate-800 tabular-nums">
                            {item.dataHoraBrasilia}
                          </span>
                          <span className="block text-[10px] text-slate-400">
                            Brasília (BRT)
                          </span>
                        </td>

                        {/* Usuário & Cargo */}
                        <td className="px-3 py-3 align-top">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="font-bold text-slate-900 truncate max-w-[180px]"
                                title={item.usuarioNome}
                              >
                                {item.usuarioNome}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.usuarioUsername && (
                                <span className="font-mono text-[10px] text-slate-500">
                                  @{item.usuarioUsername}
                                </span>
                              )}
                              <span
                                className={`inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${roleBadgeClass}`}
                              >
                                {item.cargoLabel}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Ação (Badge amigável em PT-BR) */}
                        <td className="px-3 py-3 align-top">
                          <div className="space-y-1">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border ${levelStyle.badge}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${levelStyle.dot}`}
                              />
                              <span>{item.acaoLabel}</span>
                            </span>
                            <span className="block text-[10px] font-semibold text-slate-400 pl-1">
                              {item.categoriaLabel}
                            </span>
                          </div>
                        </td>

                        {/* Detalhes */}
                        <td className="px-3 py-3 align-top text-slate-700 leading-relaxed">
                          <p className="text-xs font-medium text-slate-800 break-words">
                            {item.detalhes}
                          </p>
                          {item.userAgent && (
                            <span className="block text-[10px] text-slate-400 mt-0.5 truncate max-w-[380px]">
                              Origem: {item.userAgent}
                            </span>
                          )}
                        </td>

                        {/* IP */}
                        <td className="px-3.5 py-3 align-top text-right whitespace-nowrap">
                          <span className="inline-flex px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200/80 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                            {item.ip}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Rodapé com Paginação Limpa (Somente Leitura) */}
          <div className="px-4 py-3 bg-slate-50/75 border-t border-slate-200/75 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              <span className="tabular-nums font-medium">
                Exibindo{" "}
                <strong className="text-slate-800">
                  {inicioExibido}–{fimExibido}
                </strong>{" "}
                de{" "}
                <strong className="text-slate-800">
                  {paginacao.total.toLocaleString("pt-BR")}
                </strong>{" "}
                registros
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                <Lock className="w-3 h-3" />
                <span>Somente leitura • Sem edição ou exclusão</span>
              </span>
            </div>

            <div className="flex items-center gap-2.5 self-end sm:self-auto">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Registros por página"
                className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                <option value={25}>25 / pág.</option>
                <option value={50}>50 / pág.</option>
                <option value={100}>100 / pág.</option>
              </select>

              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={paginacao.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:border-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
                <span className="px-2 font-mono font-bold text-slate-700 tabular-nums">
                  {paginacao.page} / {paginacao.totalPages}
                </span>
                <button
                  type="button"
                  disabled={paginacao.page >= paginacao.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(paginacao.totalPages, p + 1))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:border-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Próxima</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
