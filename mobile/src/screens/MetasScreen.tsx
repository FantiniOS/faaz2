import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, {
  Defs,
  LinearGradient,
  Stop,
  Path,
  Polyline,
  Circle as SvgCircle,
  Line as SvgLine,
  Rect as SvgRect,
} from "react-native-svg";
import {
  Scale,
  Ruler,
  HeartPulse,
  Activity,
  Dumbbell,
  Moon,
  Sparkles,
  Plus,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Calendar,
} from "lucide-react-native";
import { usePatientAuth } from "../contexts/PatientAuthContext";
import { StandardHeader } from "../components/StandardHeader";
import { BottomTabBar, MainTabKey } from "../components/BottomTabBar";
import { RegistrarPesoModal } from "../components/RegistrarPesoModal";
import {
  api,
  CelulaMapaGlicemicoItem,
  MeasurementItem,
  GlicemiaHistoricoItem,
  IntestinoCheckinItem,
  MapaGlicemicoResponse,
  PacienteTreinosResponse,
  SonoCheckinItem,
} from "../services/api";
import {
  getConfigObjetivoClinico,
  avaliarVariacaoPeso,
  getMensagemAcolhedoraPeso,
  getMensagemAcolhedoraMedidas,
  getMensagemAcolhedoraGlicemia,
} from "../utils/objetivoClinico";
import {
  classificarGlicemiaClinica,
  getLabelMomentoGlicemia,
  resolverAlvosGlicemicos,
  resumirGlicemiasClinicas,
} from "../utils/glicemiaClassificacao";
import {
  formatarDataBR,
  formatarDataCurtaHoraBR,
  getDataBR,
  getHojeBR,
} from "../utils/dateBr";

export interface MetasScreenProps {
  pacienteId?: string;
  pacienteNome?: string;
  refreshKey?: number;
  onBack?: () => void;
  onTabPress?: (tabName: MainTabKey | string) => void;
  onNavigateToCheckin?: (id: string) => void;
  onNavigateToDieta?: () => void;
}

interface PesoEvolucaoState {
  pesoInicialKg: number;
  pesoAtualKg: number;
  pesoAlvoKg: number;
  imcAtual: number;
  pesouHoje: boolean;
  historico: Array<{ data: string; peso: number }>;
}

interface SonoHistoricoDia {
  dia: string;
  data: string;
  horas: number;
  meta: number;
  qualidade: string;
}

const MEDIDAS_META: Array<{
  key: keyof Pick<
    MeasurementItem,
    | "waist"
    | "abdomen"
    | "hips"
    | "bodyFatPercentage"
    | "rightArm"
    | "leftArm"
    | "rightThigh"
    | "leftThigh"
  >;
  label: string;
  unit: string;
  accent: string;
  bgTint: string;
}> = [
  { key: "waist", label: "Cintura", unit: "cm", accent: "#0284c7", bgTint: "#f0f9ff" },
  { key: "abdomen", label: "Abdômen", unit: "cm", accent: "#0d9488", bgTint: "#f0fdfa" },
  { key: "hips", label: "Quadril", unit: "cm", accent: "#7c3aed", bgTint: "#f5f3ff" },
  { key: "bodyFatPercentage", label: "% Gordura", unit: "%", accent: "#ea580c", bgTint: "#fff7ed" },
  { key: "rightArm", label: "Braço Dir.", unit: "cm", accent: "#059669", bgTint: "#ecfdf5" },
  { key: "leftArm", label: "Braço Esq.", unit: "cm", accent: "#059669", bgTint: "#ecfdf5" },
  { key: "rightThigh", label: "Coxa Dir.", unit: "cm", accent: "#2563eb", bgTint: "#eff6ff" },
  { key: "leftThigh", label: "Coxa Esq.", unit: "cm", accent: "#2563eb", bgTint: "#eff6ff" },
];

function formatKg(val: number): string {
  if (!val || val <= 0) return "--";
  return `${val.toFixed(1).replace(".", ",")} kg`;
}

function formatHorasBr(val: number): string {
  if (!val || val <= 0) return "--";
  return `${val.toFixed(1).replace(".", ",")}h`;
}

function formatQualidadeSono(raw?: string | null): string {
  const upper = (raw || "").trim().toUpperCase();
  if (upper === "EXCELENTE") return "Excelente";
  if (upper === "BOM") return "Bom";
  if (upper === "REGULAR") return "Regular";
  if (upper === "RUIM") return "Ruim";
  if (upper === "PÉSSIMO" || upper === "PESSIMO") return "Péssimo";
  return "Registrado";
}

function formatDataHoraLocal(iso: string): string {
  return formatarDataCurtaHoraBR(iso);
}

function formatCategoriaBristol(cat?: string, tipo?: number): {
  label: string;
  color: string;
  bg: string;
} {
  const c = (cat || "").toLowerCase();
  if (c === "ideal" || tipo === 3 || tipo === 4) {
    return { label: "Ideal", color: "#047857", bg: "#ecfdf5" };
  }
  if (c === "constipacao" || (tipo !== undefined && tipo <= 2)) {
    return { label: "Constipação", color: "#b45309", bg: "#fffbeb" };
  }
  return { label: "Acelerado", color: "#be123c", bg: "#fff1f2" };
}

export function MetasScreen({
  pacienteId,
  refreshKey = 0,
  onTabPress,
  onNavigateToCheckin,
}: MetasScreenProps) {
  const { paciente: authPaciente } = usePatientAuth();
  const insets = useSafeAreaInsets();
  const realPacienteId = pacienteId || authPaciente?.id || "";

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const [isPesoModalOpen, setIsPesoModalOpen] = useState(false);

  const [objetivoClinico, setObjetivoClinico] = useState<string>(
    authPaciente?.treatmentObjective || authPaciente?.focoClinico || ""
  );
  const [pesoEvolucao, setPesoEvolucao] = useState<PesoEvolucaoState>({
    pesoInicialKg: 0,
    pesoAtualKg: 0,
    pesoAlvoKg: 0,
    imcAtual: 0,
    pesouHoje: false,
    historico: [],
  });
  const [sonoHistorico, setSonoHistorico] = useState<SonoHistoricoDia[]>([]);
  const [sonoMediaSemana, setSonoMediaSemana] = useState<number>(0);
  const [sonoHorasAlvo, setSonoHorasAlvo] = useState<number>(8);
  const [sonoHoje, setSonoHoje] = useState<SonoCheckinItem | null>(null);

  const [measurements, setMeasurements] = useState<MeasurementItem[]>([]);
  const [glicemiaHistorico, setGlicemiaHistorico] = useState<
    GlicemiaHistoricoItem[]
  >([]);
  const [mapaGlicemico, setMapaGlicemico] =
    useState<MapaGlicemicoResponse | null>(null);
  const [intestinoHistorico, setIntestinoHistorico] = useState<
    IntestinoCheckinItem[]
  >([]);
  const [treinos, setTreinos] = useState<PacienteTreinosResponse | null>(null);

  const [chartWidth, setChartWidth] = useState<number>(280);
  const inFlightRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const carregarEvolucao = useCallback(async () => {
    if (!realPacienteId) {
      setIsInitialLoading(false);
      return;
    }

    if (inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;

    try {
      const hojeBR = getHojeBR();

      // Micro-onda 1 (máx. 2 chamadas simultâneas): peso/sono/objetivo + medidas corporais
      const [metasRes, medidasRes] = await Promise.allSettled([
        api.pacientes.getMetas(realPacienteId),
        api.pacientes.getMedidas(realPacienteId),
      ]);
      if (!mountedRef.current) return;

      if (metasRes.status === "fulfilled" && metasRes.value) {
        const m = metasRes.value;
        if (m.metas?.treatmentObjective || m.metas?.focoMetabolico) {
          setObjetivoClinico(
            m.metas.treatmentObjective || m.metas.focoMetabolico
          );
        }
        if (m.metas?.sonoHorasAlvo > 0) {
          setSonoHorasAlvo(Number(m.metas.sonoHorasAlvo));
        }
        if (Array.isArray(m.sonoHistorico)) {
          setSonoHistorico(m.sonoHistorico);
        }
        if (typeof m.sonoMediaSemana === "number") {
          setSonoMediaSemana(m.sonoMediaSemana);
        }
        if (m.sonoHoje) {
          setSonoHoje({
            id: m.sonoHoje.id,
            pacienteId: realPacienteId,
            horas: Number(m.sonoHoje.horas) || 0,
            qualidade: m.sonoHoje.qualidade || "BOM",
            observacao: m.sonoHoje.observacao ?? null,
            data: m.sonoHoje.data,
          });
        } else if (m.ultimoSono && getDataBR(m.ultimoSono.data) === hojeBR) {
          setSonoHoje({
            id: m.ultimoSono.id,
            pacienteId: realPacienteId,
            horas: Number(m.ultimoSono.horas) || 0,
            qualidade: m.ultimoSono.qualidade || "BOM",
            observacao: m.ultimoSono.observacao ?? null,
            data: m.ultimoSono.data,
          });
        } else {
          setSonoHoje(null);
        }

        if (m.pesoEvolucao) {
          setPesoEvolucao({
            pesoInicialKg: Number(m.pesoEvolucao.pesoInicialKg) || 0,
            pesoAtualKg: Number(m.pesoEvolucao.pesoAtualKg) || 0,
            pesoAlvoKg: Number(m.pesoEvolucao.pesoAlvoKg) || 0,
            imcAtual: Number(m.pesoEvolucao.imcAtual) || 0,
            pesouHoje: Boolean(m.pesoEvolucao.pesouHoje),
            historico: Array.isArray(m.pesoEvolucao.historico)
              ? m.pesoEvolucao.historico
              : [],
          });
        }
      }

      if (medidasRes.status === "fulfilled" && medidasRes.value) {
        setMeasurements(
          Array.isArray(medidasRes.value.measurements)
            ? medidasRes.value.measurements
            : []
        );
      }

      // Micro-onda 2 (máx. 2 chamadas simultâneas): mapa glicêmico (7d + protocolo) + intestino (Bristol)
      const [mapaGlicRes, intestinoRes] = await Promise.allSettled([
        api.pacientes.getMapaGlicemico(realPacienteId, 7),
        api.checkins.getHistoricoIntestino(realPacienteId, 50),
      ]);
      if (!mountedRef.current) return;

      if (mapaGlicRes.status === "fulfilled" && mapaGlicRes.value?.success) {
        const mapa = mapaGlicRes.value;
        setMapaGlicemico(mapa);

        const flatList: GlicemiaHistoricoItem[] = [];
        for (const linha of mapa.linhas || []) {
          const cels: CelulaMapaGlicemicoItem[] = [
            ...(Object.values(linha.celulas).filter(
              Boolean
            ) as CelulaMapaGlicemicoItem[]),
            ...(linha.avulsos || []),
          ];
          for (const cel of cels) {
            const insTxt =
              cel.insulinaUI && cel.insulinaUI > 0
                ? ` (+${cel.insulinaUI} UI)`
                : "";
            const classificacao = classificarGlicemiaClinica(
              cel.valor,
              cel.momentoClinico,
              mapa.protocolo
            );
            flatList.push({
              id: cel.id,
              valor: cel.valor,
              momento: classificacao.momentoNormalizado,
              momentoClinico: classificacao.momentoNormalizado,
              momentoLegivel: `${getLabelMomentoGlicemia(cel.momentoClinico)}${insTxt}`,
              dataRegistro: cel.dataRegistro,
              isCritico: classificacao.isForaDoAlvo,
              tipoAlerta: classificacao.tipoAlerta,
            });
          }
        }
        flatList.sort(
          (a, b) =>
            new Date(b.dataRegistro).getTime() -
            new Date(a.dataRegistro).getTime()
        );
        setGlicemiaHistorico(flatList);
      }

      if (intestinoRes.status === "fulfilled" && intestinoRes.value) {
        const hist = Array.isArray(intestinoRes.value.historico)
          ? intestinoRes.value.historico
          : Array.isArray(intestinoRes.value.registrosHoje)
            ? intestinoRes.value.registrosHoje
            : [];
        setIntestinoHistorico(hist);
      }

      // Micro-onda 3 (1 chamada): histórico de treinos
      const [treinosRes] = await Promise.allSettled([
        api.pacientes.getTreinos(realPacienteId),
      ]);
      if (!mountedRef.current) return;

      if (treinosRes.status === "fulfilled" && treinosRes.value?.sucesso) {
        setTreinos(treinosRes.value);
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsInitialLoading(false);
      }
    }
  }, [realPacienteId]);

  useEffect(() => {
    carregarEvolucao();
  }, [carregarEvolucao, refreshKey]);

  const handlePullRefresh = useCallback(async () => {
    setIsPullRefreshing(true);
    try {
      await carregarEvolucao();
    } finally {
      setIsPullRefreshing(false);
    }
  }, [carregarEvolucao]);

  const objetivoConfig = useMemo(
    () => getConfigObjetivoClinico(objetivoClinico),
    [objetivoClinico]
  );

  const deltaPeso = useMemo(() => {
    if (pesoEvolucao.pesoAtualKg <= 0 || pesoEvolucao.pesoInicialKg <= 0) {
      return null;
    }
    return Math.round((pesoEvolucao.pesoAtualKg - pesoEvolucao.pesoInicialKg) * 10) / 10;
  }, [pesoEvolucao.pesoAtualKg, pesoEvolucao.pesoInicialKg]);

  const variacaoPeso = useMemo(() => {
    if (deltaPeso === null) return null;
    return avaliarVariacaoPeso(deltaPeso, objetivoClinico);
  }, [deltaPeso, objetivoClinico]);

  const mensagemAcolhedoraPeso = useMemo(
    () => getMensagemAcolhedoraPeso(deltaPeso, objetivoClinico),
    [deltaPeso, objetivoClinico]
  );

  // Gráfico 1: Área + Linha de Peso com linha de Meta (SVG)
  const weightChart = useMemo(() => {
    const pts = pesoEvolucao.historico.slice(-8);
    if (pts.length < 2) return null;

    const values = pts.map((p) => p.peso);
    const metaVal = pesoEvolucao.pesoAlvoKg > 0 ? pesoEvolucao.pesoAlvoKg : null;
    const allVals = metaVal ? [...values, metaVal] : values;
    const minVal = Math.min(...allVals) - 0.5;
    const maxVal = Math.max(...allVals) + 0.5;
    const span = Math.max(maxVal - minVal, 1);

    const w = Math.max(chartWidth, 220);
    const h = 104;
    const padX = 16;
    const padY = 14;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;

    const coords = pts.map((p, idx) => {
      const x = padX + (idx / (pts.length - 1)) * usableW;
      const y = padY + (1 - (p.peso - minVal) / span) * usableH;
      return { x, y, data: p.data, peso: p.peso };
    });

    const polylinePoints = coords
      .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");

    const areaPath = [
      `M ${coords[0].x.toFixed(1)} ${(h - padY).toFixed(1)}`,
      ...coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`),
      `L ${coords[coords.length - 1].x.toFixed(1)} ${(h - padY).toFixed(1)}`,
      "Z",
    ].join(" ");

    const metaY =
      metaVal !== null
        ? padY + (1 - (metaVal - minVal) / span) * usableH
        : null;

    return { width: w, height: h, coords, polylinePoints, areaPath, metaY };
  }, [pesoEvolucao.historico, pesoEvolucao.pesoAlvoKg, chartWidth]);

  // Gráfico 2: Barras Verticais de Sono — 7 dias com linha de Meta (SVG)
  const sleepBarChart = useMemo(() => {
    const pts = sonoHistorico.slice(-7);
    if (pts.length === 0) return null;

    const w = Math.max(chartWidth, 220);
    const h = 98;
    const padX = 10;
    const padTop = 12;
    const padBottom = 10;
    const usableW = w - padX * 2;
    const usableH = h - padTop - padBottom;
    const maxHours = Math.max(10, sonoHorasAlvo + 1.5, ...pts.map((p) => p.horas + 1));

    const slotW = usableW / Math.max(pts.length, 1);
    const barW = Math.min(28, Math.max(14, slotW * 0.56));

    const bars = pts.map((p, idx) => {
      const barH = Math.max(6, (p.horas / maxHours) * usableH);
      const x = padX + idx * slotW + (slotW - barW) / 2;
      const y = padTop + usableH - barH;
      const ratio = sonoHorasAlvo > 0 ? p.horas / sonoHorasAlvo : 1;
      const fill =
        ratio >= 0.95 ? "#10b981" : ratio >= 0.78 ? "#6366f1" : "#f59e0b";
      return {
        x,
        y,
        w: barW,
        h: barH,
        fill,
        dia: p.dia,
        data: p.data,
        horas: p.horas,
      };
    });

    const targetY =
      sonoHorasAlvo > 0
        ? padTop + usableH - (sonoHorasAlvo / maxHours) * usableH
        : null;

    return { width: w, height: h, bars, targetY };
  }, [sonoHistorico, sonoHorasAlvo, chartWidth]);

  const mensagemSonoAcolhedora = useMemo(() => {
    if (sonoHistorico.length === 0) {
      return "Registrar suas horas e qualidade de sono ajuda sua equipe a ajustar energia, metabolismo e recuperação.";
    }
    if (sonoMediaSemana >= sonoHorasAlvo - 0.5) {
      return "Ótimo ritmo de descanso nesta semana! Dormir bem potencializa o metabolismo, o foco e o equilíbrio hormonal.";
    }
    if (sonoMediaSemana >= 6.0) {
      return "Você está construindo constância no registro do sono. Pequenos ajustes de horário à noite já trazem ganhos reais de energia.";
    }
    return "Noites mais curtas acontecem na rotina. Registrar com sinceridade nos ajuda a cuidar da sua recuperação sem cobranças — cada noite é uma nova chance.";
  }, [sonoHistorico.length, sonoMediaSemana, sonoHorasAlvo]);

  // Comparativo de medidas (última avaliação vs. avaliação anterior por campo)
  const ultimaMedida = measurements[0] || null;
  const medidasComComparativo = useMemo(() => {
    if (!ultimaMedida) return [];
    const anteriores = measurements.slice(1);

    return MEDIDAS_META.map((meta) => {
      const atual = ultimaMedida[meta.key];
      if (atual === null || atual === undefined) return null;

      const anteriorRow = anteriores.find(
        (row) => row[meta.key] !== null && row[meta.key] !== undefined
      );
      const anteriorVal = anteriorRow ? anteriorRow[meta.key] : null;
      const delta =
        anteriorVal !== null && anteriorVal !== undefined
          ? Math.round((Number(atual) - Number(anteriorVal)) * 10) / 10
          : null;

      return {
        key: meta.key,
        label: meta.label,
        unit: meta.unit,
        accent: meta.accent,
        bgTint: meta.bgTint,
        atual: Number(atual),
        delta,
      };
    }).filter((item): item is NonNullable<typeof item> => item !== null);
  }, [ultimaMedida, measurements]);

  const mensagemMedidasAcolhedora = useMemo(
    () => getMensagemAcolhedoraMedidas(medidasComComparativo.map((m) => m.delta)),
    [medidasComComparativo]
  );

  // Resumo do padrão intestinal (Escala de Bristol)
  const resumoIntestino = useMemo(() => {
    let ideal = 0;
    let constipacao = 0;
    let diarreia = 0;

    for (const item of intestinoHistorico) {
      const c = (item.categoria || "").toLowerCase();
      if (c === "ideal" || item.tipoBristol === 3 || item.tipoBristol === 4) {
        ideal += 1;
      } else if (c === "constipacao" || item.tipoBristol <= 2) {
        constipacao += 1;
      } else {
        diarreia += 1;
      }
    }

    const total = intestinoHistorico.length;
    let predominante = "Sem registros";
    let cor = "#64748b";
    let bg = "#f1f5f9";
    let mensagem =
      "Registrar o padrão intestinal ajuda a calibrar hidratação, fibras e conforto digestivo.";

    if (total > 0) {
      if (ideal >= constipacao && ideal >= diarreia) {
        predominante = "Padrão Ideal";
        cor = "#047857";
        bg = "#ecfdf5";
        mensagem =
          "Ótimo equilíbrio digestivo! Hidratação e fibras estão trabalhando a seu favor.";
      } else if (constipacao >= diarreia) {
        predominante = "Ritmo mais lento";
        cor = "#b45309";
        bg = "#fffbeb";
        mensagem =
          "Um trânsito mais lento é comum em mudanças de rotina. Caprichar na água e nas fibras costuma ajudar bastante — converse com sua equipe se persistir.";
      } else {
        predominante = "Ritmo acelerado";
        cor = "#be123c";
        bg = "#fff1f2";
        mensagem =
          "Oscilações digestivas acontecem. Mantenha-se bem hidratado(a) e siga registrando para sua equipe ajustar o plano com carinho.";
      }
    }

    const pctIdeal = total > 0 ? Math.round((ideal / total) * 100) : 0;
    const pctConstip = total > 0 ? Math.round((constipacao / total) * 100) : 0;
    const pctDiarreia = total > 0 ? Math.max(0, 100 - pctIdeal - pctConstip) : 0;

    return {
      total,
      ideal,
      constipacao,
      diarreia,
      predominante,
      cor,
      bg,
      mensagem,
      pctIdeal,
      pctConstip,
      pctDiarreia,
    };
  }, [intestinoHistorico]);

  const alvosGlicemicos = useMemo(
    () => resolverAlvosGlicemicos(mapaGlicemico?.protocolo),
    [mapaGlicemico?.protocolo]
  );

  const resumoGlicemiaClinico = useMemo(
    () => resumirGlicemiasClinicas(glicemiaHistorico, alvosGlicemicos),
    [glicemiaHistorico, alvosGlicemicos]
  );

  const mensagemGlicemiaAcolhedora = useMemo(
    () =>
      getMensagemAcolhedoraGlicemia(
        resumoGlicemiaClinico.percentualNoAlvo,
        resumoGlicemiaClinico.totalMedicoes,
        resumoGlicemiaClinico.foraDoAlvo
      ),
    [resumoGlicemiaClinico]
  );

  // Gráfico 4: Tendência Glicêmica com Faixa-Alvo Sombreada (SVG)
  const glicemiaChart = useMemo(() => {
    const pts = [...glicemiaHistorico].slice(0, 10).reverse();
    if (pts.length < 2) return null;

    const w = Math.max(chartWidth, 220);
    const h = 96;
    const padX = 14;
    const padY = 12;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;

    const vals = pts.map((p) => p.valor);
    const minVal = Math.min(60, ...vals) - 5;
    const maxVal = Math.max(alvosGlicemicos.alvoPosMax + 20, ...vals) + 10;
    const span = Math.max(maxVal - minVal, 40);

    const toY = (v: number) => padY + (1 - (v - minVal) / span) * usableH;

    const bandTopY = toY(alvosGlicemicos.alvoPosMax);
    const bandBottomY = toY(alvosGlicemicos.alvoJejumMin);

    const coords = pts.map((p, idx) => {
      const c = classificarGlicemiaClinica(
        p.valor,
        p.momentoClinico ?? p.momento,
        alvosGlicemicos
      );
      return {
        x: padX + (idx / (pts.length - 1)) * usableW,
        y: toY(p.valor),
        valor: p.valor,
        dotColor: c.dotColor,
      };
    });

    const polylinePoints = coords
      .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");

    return {
      width: w,
      height: h,
      bandTopY,
      bandHeight: Math.max(8, bandBottomY - bandTopY),
      coords,
      polylinePoints,
    };
  }, [glicemiaHistorico, alvosGlicemicos, chartWidth]);

  // Gráfico 6: Anel Circular de Adesão aos Treinos (SVG)
  const treinoPct = treinos?.adesao?.porcentagemAdesao ?? 0;
  const treinoRingSize = 68;
  const treinoRingStroke = 7;
  const treinoRingRadius = (treinoRingSize - treinoRingStroke) / 2;
  const treinoRingCirc = 2 * Math.PI * treinoRingRadius;
  const treinoRingOffset =
    treinoRingCirc - (treinoRingCirc * Math.min(100, Math.max(0, treinoPct))) / 100;

  const mensagemTreinoAcolhedora = useMemo(() => {
    if (treinoPct >= 75) {
      return "Excelente constância de movimento! Seu ritmo de treinos está fortalecendo sua saúde e disposição.";
    }
    if (treinoPct >= 40) {
      return "Bom progresso! Cada treino concluído soma pontos reais para sua saúde — continue no seu ritmo.";
    }
    return "Recomeçar ou adaptar o ritmo faz parte de qualquer jornada. Mesmo sessões curtas já trazem benefícios importantes!";
  }, [treinoPct]);

  const mostrarBlocoGlicemia =
    Boolean(mapaGlicemico?.protocolo?.ativo) || glicemiaHistorico.length > 0;

  return (
    <View style={styles.root}>
      {/* HEADER ESCURO EXECUTIVO */}
      <StandardHeader
        title="Evolução"
        subtitle="Sua jornada de saúde com clareza e acolhimento"
        rightElement={
          <View style={styles.headerObjetivoPill}>
            <Text style={styles.headerObjetivoText}>
              {objetivoConfig.rotuloCurto}
            </Text>
          </View>
        }
      />

      {isInitialLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#0f766e" />
          <Text style={styles.loadingText}>Sincronizando sua evolução...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isPullRefreshing}
              onRefresh={handlePullRefresh}
              progressViewOffset={12}
              tintColor="#0f766e"
              colors={["#0f766e"]}
            />
          }
        >
          {/* ====================================================== */}
          {/* HERO COLORIDO DE RESUMO DA JORNADA                     */}
          {/* ====================================================== */}
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroSparkBadge}>
                <Sparkles size={13} color="#0f766e" />
                <Text style={styles.heroSparkText}>SEU RITMO DE CUIDADO</Text>
              </View>
            </View>
            <Text style={styles.heroMessage}>
              Evolução real acontece em curvas suaves, não em linha reta. Cada
              registro ajuda você e a equipe Clínica FAAZ a cuidarem melhor de
              você.
            </Text>

            <View style={styles.heroPillsGrid}>
              <View style={[styles.heroMiniTile, { backgroundColor: "#f0fdfa", borderColor: "#99f6e4" }]}>
                <Text style={[styles.heroMiniLabel, { color: "#0f766e" }]}>Peso</Text>
                <Text style={styles.heroMiniVal} numberOfLines={1}>
                  {formatKg(pesoEvolucao.pesoAtualKg)}
                </Text>
              </View>
              <View style={[styles.heroMiniTile, { backgroundColor: "#eef2ff", borderColor: "#c7d2fe" }]}>
                <Text style={[styles.heroMiniLabel, { color: "#4338ca" }]}>Sono 7d</Text>
                <Text style={styles.heroMiniVal} numberOfLines={1}>
                  {sonoMediaSemana > 0 ? formatHorasBr(sonoMediaSemana) : "--"}
                </Text>
              </View>
              <View style={[styles.heroMiniTile, { backgroundColor: "#fff7ed", borderColor: "#fed7aa" }]}>
                <Text style={[styles.heroMiniLabel, { color: "#c2410c" }]}>Treinos</Text>
                <Text style={styles.heroMiniVal} numberOfLines={1}>
                  {treinoPct}%
                </Text>
              </View>
              <View style={[styles.heroMiniTile, { backgroundColor: "#f0f9ff", borderColor: "#bae6fd" }]}>
                <Text style={[styles.heroMiniLabel, { color: "#0369a1" }]}>Medidas</Text>
                <Text style={styles.heroMiniVal} numberOfLines={1}>
                  {measurements.length > 0 ? `${measurements.length} reg.` : "--"}
                </Text>
              </View>
            </View>
          </View>

          {/* ====================================================== */}
          {/* BLOCO 1: EVOLUÇÃO DE PESO (ÁREA + LINHA + META)        */}
          {/* ====================================================== */}
          <View style={[styles.card, { borderTopWidth: 3, borderTopColor: "#0d9488" }]}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={[styles.iconBox, { backgroundColor: "#f0fdfa" }]}>
                  <Scale size={16} color="#0f766e" />
                </View>
                <View style={styles.cardTitleTextCol}>
                  <Text style={styles.cardTitle}>Evolução de Peso</Text>
                  <Text style={styles.cardSubtitle}>
                    {objetivoClinico?.trim() || objetivoConfig.rotuloCurto}
                  </Text>
                </View>
              </View>

              {pesoEvolucao.pesouHoje ? (
                <View style={styles.doneTodayPill}>
                  <Text style={styles.doneTodayPillText}>✓ Feito hoje</Text>
                </View>
              ) : variacaoPeso ? (
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: variacaoPeso.corFundo,
                      borderColor: variacaoPeso.corBorda,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: variacaoPeso.corTexto },
                    ]}
                  >
                    {variacaoPeso.sinalTexto}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.weightMetricsGrid}>
              <View style={styles.weightMetricCell}>
                <Text style={styles.metricLabel}>Inicial</Text>
                <Text style={styles.metricValue}>
                  {formatKg(pesoEvolucao.pesoInicialKg)}
                </Text>
              </View>
              <View style={[styles.weightMetricCell, styles.weightMetricHighlight]}>
                <Text style={styles.metricLabelHighlight}>Atual</Text>
                <Text style={styles.metricValueHighlight}>
                  {formatKg(pesoEvolucao.pesoAtualKg)}
                </Text>
              </View>
              <View style={[styles.weightMetricCell, { backgroundColor: "#f5f3ff", borderColor: "#ddd6fe" }]}>
                <Text style={[styles.metricLabel, { color: "#6d28d9" }]}>Meta</Text>
                <Text style={[styles.metricValue, { color: "#5b21b6" }]}>
                  {pesoEvolucao.pesoAlvoKg > 0
                    ? formatKg(pesoEvolucao.pesoAlvoKg)
                    : "A definir"}
                </Text>
              </View>
            </View>

            {pesoEvolucao.imcAtual > 0 ? (
              <View style={styles.imcRow}>
                <Text style={styles.imcLabel}>IMC atual</Text>
                <Text style={styles.imcValue}>
                  {pesoEvolucao.imcAtual.toFixed(1).replace(".", ",")} kg/m²
                </Text>
              </View>
            ) : null}

            {/* Gráfico de Área + Linha Temporal */}
            {weightChart ? (
              <View
                style={styles.chartContainerTeal}
                onLayout={(e) => {
                  const w = Math.floor(e.nativeEvent.layout.width - 16);
                  if (w > 120 && Math.abs(w - chartWidth) > 4) {
                    setChartWidth(w);
                  }
                }}
              >
                <Svg width={weightChart.width} height={weightChart.height}>
                  <Defs>
                    <LinearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0%" stopColor="#14b8a6" stopOpacity="0.32" />
                      <Stop offset="100%" stopColor="#14b8a6" stopOpacity="0.02" />
                    </LinearGradient>
                  </Defs>

                  {weightChart.metaY !== null ? (
                    <SvgLine
                      x1={14}
                      y1={weightChart.metaY}
                      x2={weightChart.width - 14}
                      y2={weightChart.metaY}
                      stroke="#7c3aed"
                      strokeWidth={1.4}
                      strokeDasharray="4 4"
                      strokeOpacity={0.75}
                    />
                  ) : null}

                  <Path d={weightChart.areaPath} fill="url(#weightAreaGrad)" />
                  <Polyline
                    points={weightChart.polylinePoints}
                    fill="none"
                    stroke="#0d9488"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {weightChart.coords.map((c, idx) => (
                    <SvgCircle
                      key={idx}
                      cx={c.x}
                      cy={c.y}
                      r={idx === weightChart.coords.length - 1 ? 5 : 3.2}
                      fill={
                        idx === weightChart.coords.length - 1
                          ? "#0f766e"
                          : "#ffffff"
                      }
                      stroke="#0d9488"
                      strokeWidth={2.2}
                    />
                  ))}
                </Svg>
                <View style={styles.chartLabelsRow}>
                  <Text style={styles.chartAxisText}>
                    {weightChart.coords[0].data} (
                    {weightChart.coords[0].peso.toFixed(1).replace(".", ",")} kg)
                  </Text>
                  <Text style={styles.chartAxisTextBold}>
                    {weightChart.coords[weightChart.coords.length - 1].data} (
                    {weightChart.coords[weightChart.coords.length - 1].peso
                      .toFixed(1)
                      .replace(".", ",")}{" "}
                    kg)
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.warmNoteTeal}>
              <Text style={styles.warmNoteTealText}>{mensagemAcolhedoraPeso}</Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => setIsPesoModalOpen(true)}
              style={styles.primaryActionBtn}
            >
              <Scale size={15} color="#ffffff" />
              <Text style={styles.primaryActionBtnText}>
                {pesoEvolucao.pesouHoje ? "Editar Peso de Hoje" : "Atualizar Peso"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* ====================================================== */}
          {/* BLOCO 2: SONO & RECUPERAÇÃO (BARRAS 7D + METAS)        */}
          {/* ====================================================== */}
          <View style={[styles.card, { borderTopWidth: 3, borderTopColor: "#6366f1" }]}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={[styles.iconBox, { backgroundColor: "#eef2ff" }]}>
                  <Moon size={16} color="#6366f1" />
                </View>
                <View style={styles.cardTitleTextCol}>
                  <Text style={styles.cardTitle}>Sono & Recuperação</Text>
                  <Text style={styles.cardSubtitle}>
                    Meta prescrita: {formatHorasBr(sonoHorasAlvo)} / noite
                  </Text>
                </View>
              </View>

              {sonoHoje ? (
                <View style={styles.doneTodayPill}>
                  <Text style={styles.doneTodayPillText}>✓ Feito hoje</Text>
                </View>
              ) : (
                <View style={[styles.neutralPill, { backgroundColor: "#eef2ff" }]}>
                  <Text style={[styles.neutralPillText, { color: "#4338ca" }]}>
                    7 dias
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.sleepKpiRow}>
              <View style={styles.sleepKpiBox}>
                <Text style={styles.sleepKpiLabel}>Hoje</Text>
                <Text style={[styles.sleepKpiVal, { color: "#4338ca" }]}>
                  {sonoHoje ? formatHorasBr(sonoHoje.horas) : "--"}
                </Text>
                <Text style={styles.sleepKpiSub}>
                  {sonoHoje
                    ? formatQualidadeSono(sonoHoje.qualidade)
                    : "Ainda não registrado"}
                </Text>
              </View>
              <View style={styles.sleepKpiBox}>
                <Text style={styles.sleepKpiLabel}>Média 7 dias</Text>
                <Text style={[styles.sleepKpiVal, { color: "#0f766e" }]}>
                  {sonoMediaSemana > 0 ? formatHorasBr(sonoMediaSemana) : "--"}
                </Text>
                <Text style={styles.sleepKpiSub}>
                  {sonoHistorico.length > 0
                    ? `${sonoHistorico.length} ${
                        sonoHistorico.length === 1 ? "noite" : "noites"
                      }`
                    : "Sem histórico"}
                </Text>
              </View>
            </View>

            {sleepBarChart ? (
              <View
                style={styles.chartContainerIndigo}
                onLayout={(e) => {
                  const w = Math.floor(e.nativeEvent.layout.width - 16);
                  if (w > 120 && Math.abs(w - chartWidth) > 4) {
                    setChartWidth(w);
                  }
                }}
              >
                <Svg width={sleepBarChart.width} height={sleepBarChart.height}>
                  {sleepBarChart.targetY !== null ? (
                    <SvgLine
                      x1={8}
                      y1={sleepBarChart.targetY}
                      x2={sleepBarChart.width - 8}
                      y2={sleepBarChart.targetY}
                      stroke="#6366f1"
                      strokeWidth={1.3}
                      strokeDasharray="4 4"
                      strokeOpacity={0.65}
                    />
                  ) : null}
                  {sleepBarChart.bars.map((b, idx) => (
                    <SvgRect
                      key={`${b.data}-${idx}`}
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.h}
                      rx={6}
                      ry={6}
                      fill={b.fill}
                    />
                  ))}
                </Svg>
                <View style={styles.barLabelsRow}>
                  {sleepBarChart.bars.map((b, idx) => (
                    <View key={`${b.data}-lbl-${idx}`} style={styles.barLabelCol}>
                      <Text style={styles.barValText}>
                        {b.horas.toFixed(1).replace(".", ",")}
                      </Text>
                      <Text style={styles.barDayText}>{b.dia}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  Registre suas horas dormidas e qualidade do sono para ver seu
                  gráfico semanal aqui.
                </Text>
              </View>
            )}

            <View style={styles.warmNoteIndigo}>
              <Text style={styles.warmNoteIndigoText}>
                {mensagemSonoAcolhedora}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => onNavigateToCheckin?.("sono")}
              style={styles.indigoActionBtn}
            >
              <Moon size={15} color="#4338ca" />
              <Text style={styles.indigoActionBtnText}>
                {sonoHoje ? "Editar Sono de Hoje" : "Registrar Sono de Hoje"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* ====================================================== */}
          {/* BLOCO 3: MEDIDAS & COMPOSIÇÃO CORPORAL                 */}
          {/* ====================================================== */}
          <View style={[styles.card, { borderTopWidth: 3, borderTopColor: "#0284c7" }]}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={[styles.iconBox, { backgroundColor: "#f0f9ff" }]}>
                  <Ruler size={16} color="#0284c7" />
                </View>
                <View style={styles.cardTitleTextCol}>
                  <Text style={styles.cardTitle}>
                    Medidas & Composição Corporal
                  </Text>
                  <Text style={styles.cardSubtitle}>
                    {ultimaMedida
                      ? `Última aferição em ${formatarDataBR(
                          ultimaMedida.measuredAt
                        )}`
                      : "Nenhuma aferição registrada"}
                  </Text>
                </View>
              </View>

              {measurements.length > 0 ? (
                <View style={[styles.neutralPill, { backgroundColor: "#f0f9ff" }]}>
                  <Text style={[styles.neutralPillText, { color: "#0369a1" }]}>
                    {measurements.length}{" "}
                    {measurements.length === 1 ? "reg." : "regs."}
                  </Text>
                </View>
              ) : null}
            </View>

            {medidasComComparativo.length > 0 ? (
              <View style={styles.measureGrid}>
                {medidasComComparativo.map((item) => {
                  const barPct = Math.min(
                    100,
                    Math.max(18, item.unit === "%" ? item.atual * 1.8 : item.atual * 0.75)
                  );
                  return (
                    <View
                      key={item.key}
                      style={[
                        styles.measureTile,
                        { backgroundColor: item.bgTint, borderColor: "#e2e8f0" },
                      ]}
                    >
                      <Text style={[styles.measureLabel, { color: item.accent }]}>
                        {item.label}
                      </Text>
                      <Text style={styles.measureVal}>
                        {item.atual.toFixed(1).replace(".", ",")} {item.unit}
                      </Text>
                      <View style={styles.miniBarTrack}>
                        <View
                          style={[
                            styles.miniBarFill,
                            { width: `${barPct}%`, backgroundColor: item.accent },
                          ]}
                        />
                      </View>
                      {item.delta !== null ? (
                        <Text
                          style={[
                            styles.measureDelta,
                            {
                              color:
                                Math.abs(item.delta) < 0.05
                                  ? "#64748b"
                                  : item.delta < 0
                                    ? "#047857"
                                    : "#0369a1",
                            },
                          ]}
                        >
                          {item.delta > 0 ? "+" : ""}
                          {item.delta.toFixed(1).replace(".", ",")} {item.unit}{" "}
                          vs. ant.
                        </Text>
                      ) : (
                        <Text style={styles.measureDeltaMuted}>1º registro</Text>
                      )}
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  Registre cintura, abdômen, quadril, membros ou % de gordura
                  para acompanhar a evolução ao longo das consultas.
                </Text>
              </View>
            )}

            <View style={styles.warmNoteSky}>
              <Text style={styles.warmNoteSkyText}>
                {mensagemMedidasAcolhedora}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => onNavigateToCheckin?.("medidas")}
              style={styles.secondaryActionBtn}
            >
              <Plus size={15} color="#0f766e" />
              <Text style={styles.secondaryActionBtnText}>
                Registrar Medidas
              </Text>
            </TouchableOpacity>
          </View>

          {/* ====================================================== */}
          {/* BLOCO 4: GLICEMIA (FAIXA-ALVO + TENDÊNCIA ACOLHEDORA)  */}
          {/* ====================================================== */}
          {mostrarBlocoGlicemia ? (
            <View style={[styles.card, { borderTopWidth: 3, borderTopColor: "#f43f5e" }]}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardTitleGroup}>
                  <View style={[styles.iconBox, { backgroundColor: "#fff1f2" }]}>
                    <HeartPulse size={16} color="#e11d48" />
                  </View>
                  <View style={styles.cardTitleTextCol}>
                    <Text style={styles.cardTitle}>Glicemia — Últimos 7 dias</Text>
                    <Text style={styles.cardSubtitle}>
                      Jejum {alvosGlicemicos.alvoJejumMin}–
                      {alvosGlicemicos.alvoJejumMax} · Pós ≤
                      {alvosGlicemicos.alvoPosMax} mg/dL
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => onNavigateToCheckin?.("glicemia")}
                  style={styles.inlineAddBtn}
                >
                  <Plus size={13} color="#0f766e" />
                  <Text style={styles.inlineAddBtnText}>Registrar</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.kpiRow4}>
                <View style={[styles.kpiBox, { backgroundColor: "#f0f9ff", borderColor: "#bae6fd" }]}>
                  <Text style={styles.kpiLabel}>Média Jejum</Text>
                  <Text style={styles.kpiValue}>
                    {resumoGlicemiaClinico.mediaJejum !== null
                      ? `${resumoGlicemiaClinico.mediaJejum}`
                      : "--"}
                  </Text>
                  <Text style={styles.kpiUnit}>mg/dL</Text>
                </View>
                <View style={[styles.kpiBox, { backgroundColor: "#f5f3ff", borderColor: "#ddd6fe" }]}>
                  <Text style={styles.kpiLabel}>Média Pós</Text>
                  <Text style={styles.kpiValue}>
                    {resumoGlicemiaClinico.mediaPosPrandial !== null
                      ? `${resumoGlicemiaClinico.mediaPosPrandial}`
                      : "--"}
                  </Text>
                  <Text style={styles.kpiUnit}>mg/dL</Text>
                </View>
                <View style={[styles.kpiBox, { backgroundColor: "#ecfdf5", borderColor: "#a7f3d0" }]}>
                  <Text style={styles.kpiLabel}>No Alvo</Text>
                  <Text style={[styles.kpiValue, { color: "#047857" }]}>
                    {resumoGlicemiaClinico.percentualNoAlvo !== null
                      ? `${resumoGlicemiaClinico.percentualNoAlvo}%`
                      : "--"}
                  </Text>
                  <Text style={styles.kpiUnit}>
                    {resumoGlicemiaClinico.dentroDaMeta} ok
                  </Text>
                </View>
                <View style={[styles.kpiBox, { backgroundColor: "#fffbeb", borderColor: "#fde68a" }]}>
                  <Text style={styles.kpiLabel}>Medições</Text>
                  <Text style={styles.kpiValue}>
                    {resumoGlicemiaClinico.totalMedicoes}
                  </Text>
                  <Text style={styles.kpiUnit}>7 dias</Text>
                </View>
              </View>

              {/* Gráfico de Tendência Glicêmica com Faixa-Alvo Sombreada */}
              {glicemiaChart ? (
                <View
                  style={styles.chartContainerRose}
                  onLayout={(e) => {
                    const w = Math.floor(e.nativeEvent.layout.width - 16);
                    if (w > 120 && Math.abs(w - chartWidth) > 4) {
                      setChartWidth(w);
                    }
                  }}
                >
                  <Svg width={glicemiaChart.width} height={glicemiaChart.height}>
                    <SvgRect
                      x={10}
                      y={glicemiaChart.bandTopY}
                      width={glicemiaChart.width - 20}
                      height={glicemiaChart.bandHeight}
                      rx={8}
                      fill="#10b981"
                      fillOpacity={0.12}
                    />
                    <Polyline
                      points={glicemiaChart.polylinePoints}
                      fill="none"
                      stroke="#fb7185"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {glicemiaChart.coords.map((c, idx) => (
                      <SvgCircle
                        key={idx}
                        cx={c.x}
                        cy={c.y}
                        r={4}
                        fill={c.dotColor}
                        stroke="#ffffff"
                        strokeWidth={1.6}
                      />
                    ))}
                  </Svg>
                  <Text style={styles.bandLegendText}>
                    Faixa verde: zona-alvo ({alvosGlicemicos.alvoJejumMin}–
                    {alvosGlicemicos.alvoPosMax} mg/dL)
                  </Text>
                </View>
              ) : null}

              <View style={styles.warmNoteRose}>
                <Text style={styles.warmNoteRoseText}>
                  {mensagemGlicemiaAcolhedora}
                </Text>
              </View>

              {glicemiaHistorico.length > 0 ? (
                <View style={styles.listContainer}>
                  {glicemiaHistorico.slice(0, 8).map((item) => {
                    const classificacao = classificarGlicemiaClinica(
                      item.valor,
                      item.momentoClinico ?? item.momento,
                      alvosGlicemicos
                    );

                    return (
                      <View key={item.id} style={styles.listRow}>
                        <View style={styles.listLeft}>
                          <View
                            style={[
                              styles.dotIndicator,
                              { backgroundColor: classificacao.dotColor },
                            ]}
                          />
                          <View style={styles.listTextCol}>
                            <Text style={styles.listMainText}>
                              {item.valor} mg/dL{" "}
                              <Text style={styles.listSubInline}>
                                • {item.momentoLegivel || getLabelMomentoGlicemia(item.momento)}
                              </Text>
                            </Text>
                            <Text style={styles.listDateText}>
                              {formatDataHoraLocal(item.dataRegistro)}
                            </Text>
                          </View>
                        </View>

                        <View
                          style={[
                            styles.tinyStatusPill,
                            {
                              backgroundColor: classificacao.badgeBg,
                              borderColor: classificacao.badgeBorder,
                            },
                          ]}
                        >
                          {classificacao.isNoAlvo ? (
                            <CheckCircle2
                              size={11}
                              color={classificacao.badgeText}
                            />
                          ) : (
                            <AlertTriangle
                              size={11}
                              color={classificacao.badgeText}
                            />
                          )}
                          <Text
                            style={[
                              styles.tinyStatusText,
                              { color: classificacao.badgeText },
                            ]}
                          >
                            {classificacao.label}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>
                    Nenhuma medição de glicemia registrada nos últimos 7 dias.
                  </Text>
                </View>
              )}
            </View>
          ) : null}

          {/* ====================================================== */}
          {/* BLOCO 5: PADRÃO INTESTINAL — ESCALA DE BRISTOL         */}
          {/* ====================================================== */}
          <View style={[styles.card, { borderTopWidth: 3, borderTopColor: "#10b981" }]}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={[styles.iconBox, { backgroundColor: "#ecfdf5" }]}>
                  <Activity size={16} color="#059669" />
                </View>
                <View style={styles.cardTitleTextCol}>
                  <Text style={styles.cardTitle}>
                    Padrão Intestinal — Bristol
                  </Text>
                  <Text style={styles.cardSubtitle}>
                    {resumoIntestino.total}{" "}
                    {resumoIntestino.total === 1
                      ? "registro recente"
                      : "registros recentes"}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => onNavigateToCheckin?.("bristol")}
                style={styles.inlineAddBtn}
              >
                <Plus size={13} color="#0f766e" />
                <Text style={styles.inlineAddBtnText}>Registrar</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.bristolSummaryBar}>
              <View
                style={[
                  styles.predominantPill,
                  { backgroundColor: resumoIntestino.bg },
                ]}
              >
                <Text
                  style={[
                    styles.predominantText,
                    { color: resumoIntestino.cor },
                  ]}
                >
                  {resumoIntestino.predominante}
                </Text>
              </View>
              <View style={styles.bristolCountsRow}>
                <Text style={styles.bristolCountItem}>
                  Ideal: <Text style={styles.boldText}>{resumoIntestino.ideal}</Text>
                </Text>
                <Text style={styles.bristolCountItem}>
                  Lento:{" "}
                  <Text style={styles.boldText}>
                    {resumoIntestino.constipacao}
                  </Text>
                </Text>
                <Text style={styles.bristolCountItem}>
                  Acelerado:{" "}
                  <Text style={styles.boldText}>{resumoIntestino.diarreia}</Text>
                </Text>
              </View>
            </View>

            {/* Barra Empilhada Proporcional Colorida */}
            {resumoIntestino.total > 0 ? (
              <View style={styles.stackedBarTrack}>
                {resumoIntestino.pctIdeal > 0 ? (
                  <View
                    style={[
                      styles.stackedSegment,
                      {
                        width: `${resumoIntestino.pctIdeal}%`,
                        backgroundColor: "#10b981",
                      },
                    ]}
                  />
                ) : null}
                {resumoIntestino.pctConstip > 0 ? (
                  <View
                    style={[
                      styles.stackedSegment,
                      {
                        width: `${resumoIntestino.pctConstip}%`,
                        backgroundColor: "#f59e0b",
                      },
                    ]}
                  />
                ) : null}
                {resumoIntestino.pctDiarreia > 0 ? (
                  <View
                    style={[
                      styles.stackedSegment,
                      {
                        width: `${resumoIntestino.pctDiarreia}%`,
                        backgroundColor: "#fb7185",
                      },
                    ]}
                  />
                ) : null}
              </View>
            ) : null}

            <View style={styles.warmNoteEmerald}>
              <Text style={styles.warmNoteEmeraldText}>
                {resumoIntestino.mensagem}
              </Text>
            </View>

            {intestinoHistorico.length > 0 ? (
              <View style={styles.listContainer}>
                {intestinoHistorico.slice(0, 6).map((item) => {
                  const catInfo = formatCategoriaBristol(
                    item.categoria,
                    item.tipoBristol
                  );
                  const sintomasTxt =
                    Array.isArray(item.sintomas) && item.sintomas.length > 0
                      ? item.sintomas.join(", ")
                      : "Sem sintomas relatados";

                  return (
                    <View key={item.id} style={styles.listRow}>
                      <View style={styles.listLeft}>
                        <View
                          style={[
                            styles.bristolTypeBadge,
                            { backgroundColor: catInfo.bg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.bristolTypeText,
                              { color: catInfo.color },
                            ]}
                          >
                            T{item.tipoBristol}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.listMainText}>
                            Tipo {item.tipoBristol} • {catInfo.label}
                          </Text>
                          <Text style={styles.listDateText} numberOfLines={1}>
                            {formatDataHoraLocal(item.data)} • {sintomasTxt}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  Nenhum check-in intestinal registrado ainda.
                </Text>
              </View>
            )}
          </View>

          {/* ====================================================== */}
          {/* BLOCO 6: ADESÃO AOS TREINOS — 30D (ANEL CIRCULAR SVG)  */}
          {/* ====================================================== */}
          <View style={[styles.card, { borderTopWidth: 3, borderTopColor: "#f59e0b" }]}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={[styles.iconBox, { backgroundColor: "#fff7ed" }]}>
                  <Dumbbell size={16} color="#ea580c" />
                </View>
                <View style={styles.cardTitleTextCol}>
                  <Text style={styles.cardTitle}>Adesão aos Treinos — 30d</Text>
                  <Text style={styles.cardSubtitle}>
                    Diretrizes de atividade física
                  </Text>
                </View>
              </View>

              <View style={[styles.adherenceBadge, { backgroundColor: "#fff7ed", borderColor: "#fed7aa" }]}>
                <Text style={[styles.adherenceBadgeText, { color: "#c2410c" }]}>
                  {treinoPct}%
                </Text>
              </View>
            </View>

            <View style={styles.workoutRingRow}>
              <View style={styles.workoutRingWrap}>
                <Svg width={treinoRingSize} height={treinoRingSize}>
                  <SvgCircle
                    cx={treinoRingSize / 2}
                    cy={treinoRingSize / 2}
                    r={treinoRingRadius}
                    stroke="#ffedd5"
                    strokeWidth={treinoRingStroke}
                    fill="none"
                  />
                  {treinoPct > 0 ? (
                    <SvgCircle
                      cx={treinoRingSize / 2}
                      cy={treinoRingSize / 2}
                      r={treinoRingRadius}
                      stroke="#f97316"
                      strokeWidth={treinoRingStroke}
                      strokeDasharray={`${treinoRingCirc} ${treinoRingCirc}`}
                      strokeDashoffset={treinoRingOffset}
                      strokeLinecap="round"
                      fill="none"
                      transform={`rotate(-90 ${treinoRingSize / 2} ${treinoRingSize / 2})`}
                    />
                  ) : null}
                </Svg>
                <View style={styles.workoutRingCenter}>
                  <Text style={styles.workoutRingText}>{treinoPct}%</Text>
                </View>
              </View>

              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.workoutStatItem}>
                  <Calendar size={14} color="#ea580c" />
                  <Text style={styles.workoutStatText}>
                    <Text style={styles.boldText}>
                      {treinos?.adesao?.diasAtivosUltimos30Dias ?? 0}
                    </Text>{" "}
                    de{" "}
                    <Text style={styles.boldText}>
                      {treinos?.adesao?.metaEsperada30Dias ?? 13}
                    </Text>{" "}
                    dias ativos nos últimos 30d
                  </Text>
                </View>
                <Text style={styles.workoutGentleSub}>
                  {mensagemTreinoAcolhedora}
                </Text>
              </View>
            </View>

            {treinos?.diretrizes ? (
              <View style={styles.directivesBox}>
                <View style={styles.directiveRow}>
                  <Text style={styles.directiveLabel}>Modalidade</Text>
                  <Text style={styles.directiveValue}>
                    {treinos.diretrizes.workoutType}
                  </Text>
                </View>
                <View style={styles.directiveRow}>
                  <Text style={styles.directiveLabel}>Frequência</Text>
                  <Text style={styles.directiveValue}>
                    {treinos.diretrizes.workoutFrequency}x por semana
                  </Text>
                </View>
                <View
                  style={[
                    styles.directiveRow,
                    !treinos.diretrizes.workoutRestrictions && {
                      borderBottomWidth: 0,
                    },
                  ]}
                >
                  <Text style={styles.directiveLabel}>Duração</Text>
                  <View style={styles.inlineIconVal}>
                    <Clock size={12} color="#475569" />
                    <Text style={styles.directiveValue}>
                      {treinos.diretrizes.workoutDuration} min / sessão
                    </Text>
                  </View>
                </View>
                {treinos.diretrizes.workoutRestrictions ? (
                  <View style={styles.restrictionsWrap}>
                    <Text style={styles.restrictionsTitle}>
                      Orientações & Restrições Médicas
                    </Text>
                    <Text style={styles.restrictionsText}>
                      {treinos.diretrizes.workoutRestrictions}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </ScrollView>
      )}

      {/* MODAL DE REGISTRO DE PESO */}
      <RegistrarPesoModal
        visible={isPesoModalOpen}
        pacienteId={realPacienteId}
        pesoAtual={pesoEvolucao.pesoAtualKg || null}
        pesouHoje={pesoEvolucao.pesouHoje}
        topInset={insets.top}
        bottomInset={insets.bottom}
        onClose={() => setIsPesoModalOpen(false)}
        onSuccess={() => {
          carregarEvolucao();
        }}
      />

      {/* BARRA INFERIOR UNIFICADA */}
      <BottomTabBar
        activeTab="Evolução"
        onTabPress={(tab) => onTabPress?.(tab)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  headerObjetivoPill: {
    backgroundColor: "rgba(45, 212, 191, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(45, 212, 191, 0.3)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  headerObjetivoText: {
    color: "#2dd4bf",
    fontSize: 11,
    fontWeight: "600",
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: "#64748b",
    fontWeight: "500",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 14,
  },
  heroCard: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: "#ccfbf1",
    shadowColor: "#0f766e",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    gap: 10,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroSparkBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#f0fdfa",
    borderWidth: 1,
    borderColor: "#99f6e4",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroSparkText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#0f766e",
    letterSpacing: 0.6,
  },
  heroMessage: {
    fontSize: 12.5,
    color: "#334155",
    lineHeight: 18.5,
    fontWeight: "500",
  },
  heroPillsGrid: {
    flexDirection: "row",
    gap: 6,
  },
  heroMiniTile: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  heroMiniLabel: {
    fontSize: 10,
    fontWeight: "700",
  },
  heroMiniVal: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#0f172a",
    marginTop: 2,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  cardTitleTextCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
  },
  cardSubtitle: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 1,
  },
  doneTodayPill: {
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#a7f3d0",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    flexShrink: 0,
  },
  doneTodayPillText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#047857",
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  neutralPill: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    flexShrink: 0,
  },
  neutralPillText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  weightMetricsGrid: {
    flexDirection: "row",
    gap: 8,
  },
  weightMetricCell: {
    flex: 1,
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 8,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  weightMetricHighlight: {
    backgroundColor: "#f0fdfa",
    borderColor: "#99f6e4",
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
  },
  metricValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
    marginTop: 3,
  },
  metricLabelHighlight: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0f766e",
  },
  metricValueHighlight: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f766e",
    marginTop: 3,
  },
  imcRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  imcLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748b",
  },
  imcValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  chartContainerTeal: {
    backgroundColor: "#f0fdfa",
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: "#ccfbf1",
  },
  chartContainerIndigo: {
    backgroundColor: "#f5f3ff",
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: "#e0e7ff",
  },
  chartContainerRose: {
    backgroundColor: "#fff1f2",
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: "#ffe4e6",
  },
  bandLegendText: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#047857",
    textAlign: "center",
    marginTop: 2,
  },
  chartLabelsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    marginTop: 2,
  },
  chartAxisText: {
    fontSize: 11,
    color: "#475569",
  },
  chartAxisTextBold: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0f766e",
  },
  sleepKpiRow: {
    flexDirection: "row",
    gap: 10,
  },
  sleepKpiBox: {
    flex: 1,
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  sleepKpiLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
  },
  sleepKpiVal: {
    fontSize: 20,
    fontWeight: "800",
    marginTop: 2,
  },
  sleepKpiSub: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 2,
  },
  barLabelsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingHorizontal: 6,
    marginTop: 2,
  },
  barLabelCol: {
    alignItems: "center",
    flex: 1,
  },
  barValText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#312e81",
  },
  barDayText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#6366f1",
    marginTop: 1,
  },
  warmNoteTeal: {
    backgroundColor: "#f0fdfa",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#ccfbf1",
  },
  warmNoteTealText: {
    fontSize: 12,
    color: "#115e59",
    lineHeight: 18,
    fontWeight: "500",
  },
  warmNoteIndigo: {
    backgroundColor: "#eef2ff",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#c7d2fe",
  },
  warmNoteIndigoText: {
    fontSize: 12,
    color: "#3730a3",
    lineHeight: 18,
    fontWeight: "500",
  },
  warmNoteSky: {
    backgroundColor: "#f0f9ff",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#bae6fd",
  },
  warmNoteSkyText: {
    fontSize: 12,
    color: "#075985",
    lineHeight: 18,
    fontWeight: "500",
  },
  warmNoteRose: {
    backgroundColor: "#fff1f2",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#fecdd3",
  },
  warmNoteRoseText: {
    fontSize: 12,
    color: "#9f1239",
    lineHeight: 18,
    fontWeight: "500",
  },
  warmNoteEmerald: {
    backgroundColor: "#ecfdf5",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#a7f3d0",
  },
  warmNoteEmeraldText: {
    fontSize: 12,
    color: "#065f46",
    lineHeight: 18,
    fontWeight: "500",
  },
  primaryActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#0f766e",
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryActionBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#ffffff",
  },
  indigoActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#eef2ff",
    borderWidth: 1,
    borderColor: "#c7d2fe",
    paddingVertical: 11,
    borderRadius: 12,
  },
  indigoActionBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4338ca",
  },
  secondaryActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#f0fdfa",
    borderWidth: 1,
    borderColor: "#99f6e4",
    paddingVertical: 11,
    borderRadius: 12,
  },
  secondaryActionBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f766e",
  },
  measureGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
  },
  measureTile: {
    width: "48.4%",
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  measureLabel: {
    fontSize: 11,
    fontWeight: "700",
  },
  measureVal: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
    marginTop: 2,
  },
  miniBarTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: "rgba(148, 163, 184, 0.2)",
    marginTop: 6,
    overflow: "hidden",
  },
  miniBarFill: {
    height: "100%",
    borderRadius: 999,
  },
  measureDelta: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 5,
  },
  measureDeltaMuted: {
    fontSize: 11,
    color: "#94a3b8",
    marginTop: 5,
  },
  inlineAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#f0fdfa",
    borderWidth: 1,
    borderColor: "#99f6e4",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    flexShrink: 0,
  },
  inlineAddBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0f766e",
  },
  kpiRow4: {
    flexDirection: "row",
    gap: 6,
  },
  kpiBox: {
    flex: 1,
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#64748b",
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
    marginTop: 2,
  },
  kpiUnit: {
    fontSize: 10,
    color: "#64748b",
    marginTop: 1,
  },
  listContainer: {
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    paddingTop: 6,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#f8fafc",
    gap: 8,
  },
  listLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  listTextCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: 6,
  },
  dotIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  listMainText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  listSubInline: {
    fontWeight: "500",
    color: "#475569",
  },
  listDateText: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 2,
  },
  tinyStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  tinyStatusText: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  bristolSummaryBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  predominantPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  predominantText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  bristolCountsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bristolCountItem: {
    fontSize: 11.5,
    color: "#64748b",
  },
  boldText: {
    fontWeight: "700",
    color: "#0f172a",
  },
  stackedBarTrack: {
    flexDirection: "row",
    height: 10,
    borderRadius: 999,
    backgroundColor: "#f1f5f9",
    overflow: "hidden",
    gap: 2,
  },
  stackedSegment: {
    height: "100%",
    borderRadius: 999,
  },
  bristolTypeBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  bristolTypeText: {
    fontSize: 12,
    fontWeight: "800",
  },
  adherenceBadge: {
    backgroundColor: "#f0fdfa",
    borderWidth: 1,
    borderColor: "#99f6e4",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  adherenceBadgeText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0f766e",
  },
  workoutRingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#fffbeb",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#fde68a",
  },
  workoutRingWrap: {
    width: 68,
    height: 68,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  workoutRingCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  workoutRingText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#c2410c",
  },
  workoutStatItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  workoutStatText: {
    fontSize: 12.5,
    color: "#475569",
    flex: 1,
  },
  workoutGentleSub: {
    fontSize: 11.5,
    color: "#9a3412",
    lineHeight: 16.5,
    fontWeight: "500",
  },
  directivesBox: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  directiveRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  directiveLabel: {
    fontSize: 12,
    color: "#64748b",
    fontWeight: "500",
  },
  directiveValue: {
    fontSize: 12.5,
    color: "#0f172a",
    fontWeight: "700",
  },
  inlineIconVal: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  restrictionsWrap: {
    paddingVertical: 8,
    gap: 3,
  },
  restrictionsTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0f766e",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  restrictionsText: {
    fontSize: 12,
    color: "#334155",
    lineHeight: 17,
  },
  emptyBox: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  emptyText: {
    fontSize: 12.5,
    color: "#64748b",
    lineHeight: 18,
    textAlign: "center",
  },
});

export default MetasScreen;
