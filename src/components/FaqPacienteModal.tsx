"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  MessageCircle,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  FAQ_PACIENTE_WEB,
  WHATSAPP_RECEPCAO_FAAZ_URL,
  filtrarItensFaq,
} from "@/lib/faq-data";

export interface FaqPacienteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function FaqPacienteModal({ isOpen, onClose }: FaqPacienteModalProps) {
  const [busca, setBusca] = useState("");
  const [categoriaAtiva, setCategoriaAtiva] = useState<string>("Todas");
  const [abertoId, setAbertoId] = useState<string | null>(
    FAQ_PACIENTE_WEB[0]?.id ?? null,
  );

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const categorias = useMemo(() => {
    const unicas = Array.from(
      new Set(FAQ_PACIENTE_WEB.map((item) => item.categoria)),
    );
    return ["Todas", ...unicas];
  }, []);

  const itensFiltrados = useMemo(() => {
    const porCategoria =
      categoriaAtiva === "Todas"
        ? FAQ_PACIENTE_WEB
        : FAQ_PACIENTE_WEB.filter((i) => i.categoria === categoriaAtiva);
    return filtrarItensFaq(porCategoria, busca);
  }, [busca, categoriaAtiva]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ajuda e Dúvidas Frequentes — Clínica FAAZ"
    >
      <div
        className="bg-white w-full max-w-md max-h-[90vh] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 truncate">
                Ajuda e Dúvidas Frequentes
              </h2>
              <p className="text-[11px] text-slate-500">
                Central de Ajuda local • Clínica FAAZ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Busca + Categorias */}
        <div className="px-5 pt-3 pb-2 space-y-2.5 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2 bg-white border border-slate-200 focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/15 rounded-xl px-3 py-2 transition-all">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar dúvida (ex.: CPF, PWA, sigilo, sono, dieta)..."
              className="w-full bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none"
            />
            {busca && (
              <button
                type="button"
                onClick={() => setBusca("")}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Limpar busca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categorias.map((cat) => {
              const ativo = categoriaAtiva === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoriaAtiva(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap transition-colors cursor-pointer ${
                    ativo
                      ? "bg-teal-700 text-white border-teal-700"
                      : "bg-white text-slate-600 border-slate-200 hover:border-teal-300"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lista de Perguntas */}
        <div className="flex-1 overflow-y-auto px-5 py-3.5 space-y-2.5">
          {itensFiltrados.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 text-center space-y-2">
              <p className="text-xs font-bold text-slate-800">
                Nenhuma resposta encontrada para &ldquo;{busca}&rdquo;
              </p>
              <p className="text-[11px] text-slate-500">
                Limpe a pesquisa ou fale diretamente com a recepção da Clínica
                FAAZ pelo WhatsApp.
              </p>
              <button
                type="button"
                onClick={() => {
                  setBusca("");
                  setCategoriaAtiva("Todas");
                }}
                className="inline-flex items-center px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-bold cursor-pointer"
              >
                Mostrar todas
              </button>
            </div>
          ) : (
            itensFiltrados.map((item) => {
              const aberto = abertoId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border transition-all ${
                    aberto
                      ? "bg-white border-teal-300 shadow-2xs"
                      : "bg-slate-50/80 border-slate-200/90"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setAbertoId((prev) => (prev === item.id ? null : item.id))
                    }
                    aria-expanded={aberto}
                    className="w-full px-3.5 py-3 text-left flex items-center justify-between gap-2.5 cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0">
                      <span
                        className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold"
                        style={{
                          backgroundColor: item.corBg,
                          color: item.corTexto,
                        }}
                      >
                        {item.categoria}
                      </span>
                      <p className="text-xs font-bold text-slate-900 leading-snug">
                        {item.pergunta}
                      </p>
                    </div>
                    {aberto ? (
                      <ChevronUp className="w-4 h-4 text-teal-700 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>

                  {aberto && (
                    <div className="px-3.5 pb-3.5 pt-0">
                      <p className="text-xs text-slate-600 leading-relaxed pt-2.5 border-t border-slate-100">
                        {item.resposta}
                      </p>
                    </div>
                  )}
                </div>
              );
            })
          )}

          <div className="rounded-xl bg-teal-50/80 border border-teal-200/80 px-3 py-2 flex items-center gap-2 text-[11px] font-semibold text-teal-900">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <span>
              Seus dados clínicos são protegidos por sigilo médico (LGPD e CFM).
            </span>
          </div>
        </div>

        {/* Rodapé com botão direto para o WhatsApp da Recepção */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-white">
          <a
            href={WHATSAPP_RECEPCAO_FAAZ_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Falar com a Recepção no WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}

export default FaqPacienteModal;
