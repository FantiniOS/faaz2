"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  HelpCircle,
  Loader2,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  X,
} from "lucide-react";
import { TopMenu } from "@/components/TopMenu";
import {
  FAQ_WEB_PERFIS,
  filtrarItensFaq,
  type FaqPerfilWeb,
} from "@/lib/faq-data";
import { podeGerenciarEquipe } from "@/lib/auth-rbac";

function resolverPerfilPadrao(cargoRaw?: string | null): FaqPerfilWeb {
  const norm = (cargoRaw || "").trim().toUpperCase();
  if (
    podeGerenciarEquipe(norm) ||
    norm === "ADMIN" ||
    norm === "CLINIC_ADMIN"
  ) {
    return "DIRETORIA";
  }
  if (
    norm === "SECRETARIA" ||
    norm === "RECEPTIONIST" ||
    norm === "RECEPCAO" ||
    norm === "ATENDIMENTO"
  ) {
    return "RECEPCAO";
  }
  return "MEDICO";
}

function resolverPerfisPermitidos(cargoRaw?: string | null): FaqPerfilWeb[] {
  const padrao = resolverPerfilPadrao(cargoRaw);
  if (padrao === "DIRETORIA") {
    return ["DIRETORIA", "MEDICO", "RECEPCAO"];
  }
  if (padrao === "RECEPCAO") {
    return ["RECEPCAO"];
  }
  return ["MEDICO"];
}

const PERFIL_BADGE_STYLE: Record<
  FaqPerfilWeb,
  { icon: React.ElementType; activeCls: string; pillCls: string }
> = {
  DIRETORIA: {
    icon: Shield,
    activeCls: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
    pillCls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  MEDICO: {
    icon: Stethoscope,
    activeCls: "bg-teal-600 text-white border-teal-600 shadow-xs",
    pillCls: "bg-teal-50 text-teal-800 border-teal-200",
  },
  RECEPCAO: {
    icon: ClipboardList,
    activeCls: "bg-amber-600 text-white border-amber-600 shadow-xs",
    pillCls: "bg-amber-50 text-amber-800 border-amber-200",
  },
};

export default function AjudaPage() {
  const router = useRouter();
  const [carregandoSessao, setCarregandoSessao] = useState(true);
  const [cargoUsuario, setCargoUsuario] = useState<string>("");
  const [perfilSelecionado, setPerfilSelecionado] =
    useState<FaqPerfilWeb>("MEDICO");
  const [busca, setBusca] = useState("");
  const [itensAbertos, setItensAbertos] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let ativo = true;
    async function carregarSessao() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (!ativo) return;
        if (res.ok) {
          const json = await res.json();
          if (json?.autenticado && json?.usuario) {
            const cargo = String(
              json.usuario.cargo || json.usuario.role || "MEDICO",
            );
            setCargoUsuario(cargo);
            const padrao = resolverPerfilPadrao(cargo);
            setPerfilSelecionado(padrao);
            const primeiro = FAQ_WEB_PERFIS[padrao].itens[0];
            if (primeiro) {
              setItensAbertos({ [primeiro.id]: true });
            }
          }
        }
      } catch {
        // Mantém fallback seguro
      } finally {
        if (ativo) setCarregandoSessao(false);
      }
    }
    void carregarSessao();
    return () => {
      ativo = false;
    };
  }, []);

  const perfisPermitidos = useMemo(
    () => resolverPerfisPermitidos(cargoUsuario),
    [cargoUsuario],
  );

  const perfilAtivoSafe: FaqPerfilWeb = perfisPermitidos.includes(
    perfilSelecionado,
  )
    ? perfilSelecionado
    : perfisPermitidos[0];

  const configPerfilAtual = FAQ_WEB_PERFIS[perfilAtivoSafe];

  const itensFiltrados = useMemo(
    () => filtrarItensFaq(configPerfilAtual.itens, busca),
    [configPerfilAtual.itens, busca],
  );

  const categoriasUnicas = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of itensFiltrados) {
      map.set(item.categoria, (map.get(item.categoria) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [itensFiltrados]);

  function handleTrocarPerfil(novoPerfil: FaqPerfilWeb) {
    if (!perfisPermitidos.includes(novoPerfil)) return;
    setPerfilSelecionado(novoPerfil);
    const primeiro = FAQ_WEB_PERFIS[novoPerfil].itens[0];
    setItensAbertos(primeiro ? { [primeiro.id]: true } : {});
  }

  function handleToggleItem(id: string) {
    setItensAbertos((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleExpandirOuRecolherTodos() {
    const todosAbertos =
      itensFiltrados.length > 0 &&
      itensFiltrados.every((item) => Boolean(itensAbertos[item.id]));
    if (todosAbertos) {
      setItensAbertos({});
    } else {
      const next: Record<string, boolean> = {};
      for (const item of itensFiltrados) {
        next[item.id] = true;
      }
      setItensAbertos(next);
    }
  }

  const todosEstaoAbertos =
    itensFiltrados.length > 0 &&
    itensFiltrados.every((item) => Boolean(itensAbertos[item.id]));

  const estiloAtivo = PERFIL_BADGE_STYLE[perfilAtivoSafe];
  const IconePerfilAtivo = estiloAtivo.icon;

  return (
    <div className="min-h-screen cl-page flex flex-col font-sans">
      <TopMenu activePath="/dashboard/ajuda" />

      <main className="flex-1 max-w-[1180px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => router.push("/dashboard")}
              className="mt-1 p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-900 hover:border-emerald-300 shadow-2xs transition-colors cursor-pointer"
              title="Voltar ao Início"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="cl-badge-emerald px-2.5 py-0.5 text-[10px] uppercase tracking-widest">
                  <HelpCircle className="w-3 h-3" />
                  <span>Central de Ajuda • Clínica FAAZ</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${estiloAtivo.pillCls}`}
                >
                  <IconePerfilAtivo className="w-3 h-3" />
                  <span>{configPerfilAtual.label}</span>
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                FAQ e Guia Rápido do Sistema
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                {configPerfilAtual.descricao}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 shadow-2xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Base local • LGPD &amp; CFM</span>
            </span>
          </div>
        </div>

        {/* Filtro de Perfil (Diretoria/Admin alterna entre todos os perfis) */}
        {perfisPermitidos.length > 1 && (
          <div className="cl-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Visualizar guia por perfil da equipe:</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {perfisPermitidos.map((perfilKey) => {
                const cfg = FAQ_WEB_PERFIS[perfilKey];
                const meta = PERFIL_BADGE_STYLE[perfilKey];
                const Icon = meta.icon;
                const selecionado = perfilAtivoSafe === perfilKey;

                return (
                  <button
                    key={perfilKey}
                    type="button"
                    onClick={() => handleTrocarPerfil(perfilKey)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selecionado
                        ? meta.activeCls
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{cfg.labelCurto}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                        selecionado
                          ? "bg-white/20 text-white"
                          : "bg-white text-slate-500 border border-slate-200"
                      }`}
                    >
                      {cfg.itens.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Barra de Busca Instantânea + Ação Expandir/Recolher */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="cl-card px-4 py-2.5 flex-1 flex items-center gap-2.5 focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-500/15 transition-all">
            <Search className="w-4 h-4 text-slate-400 shrink-0 pointer-events-none" />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar dúvida por palavra-chave (ex.: prontuário, agenda, sono, LGPD, pacote, PWA)..."
              className="w-full bg-transparent text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
            />
            {busca && (
              <button
                type="button"
                onClick={() => setBusca("")}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Limpar busca"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleExpandirOuRecolherTodos}
            disabled={itensFiltrados.length === 0}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 text-xs font-bold text-slate-700 hover:text-emerald-800 transition-colors shadow-2xs cursor-pointer disabled:opacity-50 shrink-0"
          >
            {todosEstaoAbertos ? "Recolher todas" : "Expandir todas"}
          </button>
        </div>

        {/* Chips de Categorias encontradas */}
        {categoriasUnicas.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {categoriasUnicas.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() =>
                  setBusca((prev) => (prev.trim() === cat ? "" : cat))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                  busca.trim() === cat
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-600 border-slate-200 hover:border-emerald-300 hover:text-emerald-800"
                }`}
              >
                <span>{cat}</span>
                <span className="opacity-75 font-mono text-[10px]">
                  ({count})
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Lista de Perguntas em Acordeão */}
        {carregandoSessao ? (
          <div className="cl-card py-16 flex items-center justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span className="ml-2.5 text-xs font-medium text-slate-500">
              Carregando guia do seu perfil...
            </span>
          </div>
        ) : itensFiltrados.length === 0 ? (
          <div className="cl-card p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">
                Nenhuma resposta encontrada para &ldquo;{busca}&rdquo;
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Tente buscar por outro termo ou limpe a pesquisa para ver todo o
                guia de {configPerfilAtual.labelCurto}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBusca("")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Limpar busca
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {itensFiltrados.map((item) => {
              const aberto = Boolean(itensAbertos[item.id]);
              return (
                <div
                  key={item.id}
                  className={`cl-card overflow-hidden transition-all ${
                    aberto
                      ? "border-emerald-300/90 ring-1 ring-emerald-500/10"
                      : "hover:border-slate-300"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleItem(item.id)}
                    aria-expanded={aberto}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[10px] font-bold uppercase tracking-wider">
                        {item.categoria}
                      </span>
                      <h2 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug">
                        {item.pergunta}
                      </h2>
                    </div>

                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        aberto
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-50 text-slate-500 border border-slate-200/80"
                      }`}
                    >
                      {aberto ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </div>
                  </button>

                  {aberto && (
                    <div className="px-5 pb-5 pt-0 border-t border-slate-100">
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pt-3.5">
                        {item.resposta}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
