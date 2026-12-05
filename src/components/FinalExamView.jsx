import React, { useState, useEffect, useMemo, useRef } from 'react';
import { FINAL_UNITS, FINAL_SIMULACROS, FINAL_QUESTIONS } from '../data/finalExamData';
import {
  GraduationCap, CheckCircle2, XCircle, RotateCcw, Search, Filter,
  Clock, Play, Award, BookOpen, Check, AlertCircle, Eye, Layers,
  FileText, Shuffle, ChevronLeft, ChevronRight, Sparkles, HelpCircle
} from 'lucide-react';
import confetti from 'canvas-confetti';

const TYPE_META = {
  multiple: { label: 'Selección múltiple', short: 'Selección', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  completar: { label: 'Completar', short: 'Completar', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  vf: { label: 'Verdadero o falso', short: 'V / F', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  desarrollo: { label: 'Desarrollo / Oral', short: 'Desarrollo', color: 'bg-rose-50 text-rose-700 border-rose-200' }
};

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,;:¡!¿?()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function checkCompletarMatch(userVal, expectedRaw) {
  const userNorm = normalizeText(userVal);
  if (!userNorm) return false;
  const cleanedExpected = String(expectedRaw || '').replace(/,?\s*respectivamente\.?$/i, '');
  // Split alternatives like "hCG o gonadotropina coriónica humana" or "1 o periportal"
  const variants = cleanedExpected
    .split(/\s+o\s+/)
    .map(v => normalizeText(v))
    .filter(Boolean);
  variants.push(normalizeText(cleanedExpected));

  return variants.some(v => {
    if (v === userNorm) return true;
    // Allow matching multi-word answers regardless of connector order (e.g. "epiblasto e hipoblasto" / "ameloblastos, odontoblastos")
    const vTokens = v.split(' ').filter(t => t.length > 1 && t !== 'y' && t !== 'e' && t !== 'de' && t !== 'la' && t !== 'el');
    const uTokens = userNorm.split(' ').filter(t => t.length > 1 && t !== 'y' && t !== 'e' && t !== 'de' && t !== 'la' && t !== 'el');
    if (vTokens.length >= 2 && vTokens.length === uTokens.length) {
      return vTokens.every(tok => uTokens.includes(tok));
    }
    return false;
  });
}

export default function FinalExamView() {
  const [subMode, setSubMode] = useState('practica'); // 'practica' | 'simulacro' | 'cobertura'

  // Persisted mastery log: { [questionId]: 'correct' | 'wrong' }
  const [progress, setProgress] = useState(() => {
    try {
      const saved = localStorage.getItem('histyani_final_progress');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('histyani_final_progress', JSON.stringify(progress));
    } catch (e) {
      console.error(e);
    }
  }, [progress]);

  // ---------------- PRACTICE STATE ----------------
  const [selectedUnit, setSelectedUnit] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'wrong'
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;

  // Per-question transient UI state in practice mode
  const [practiceInputs, setPracticeInputs] = useState({});
  const [practiceJustifications, setPracticeJustifications] = useState({});
  const [practiceRevealed, setPracticeRevealed] = useState({});

  const filteredQuestions = useMemo(() => {
    const qNorm = normalizeText(searchQuery);
    return FINAL_QUESTIONS.filter(q => {
      if (selectedUnit !== 'all' && q.unitId !== Number(selectedUnit)) return false;
      if (selectedType !== 'all' && q.type !== selectedType) return false;
      if (statusFilter === 'pending' && progress[q.id]) return false;
      if (statusFilter === 'wrong' && progress[q.id] !== 'wrong') return false;
      if (qNorm) {
        const hay = normalizeText(`${q.id} ${q.unitTitle} ${q.prompt} ${q.answerText || ''}`);
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });
  }, [selectedUnit, selectedType, statusFilter, searchQuery, progress]);

  useEffect(() => {
    setPage(1);
  }, [selectedUnit, selectedType, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / PAGE_SIZE));
  const paginatedQuestions = filteredQuestions.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const unitMap = useMemo(() => {
    const map = {};
    FINAL_UNITS.forEach(u => { map[u.id] = u; });
    return map;
  }, []);

  const markProgress = (id, status) => {
    setProgress(prev => ({ ...prev, [id]: status }));
    if (status === 'correct') {
      confetti({ particleCount: 25, spread: 45, origin: { y: 0.85 } });
    }
  };

  // ---------------- SIMULACRO STATE ----------------
  const [activeSimId, setActiveSimId] = useState(null); // 1, 2, 3, or 'random'
  const [simQuestions, setSimQuestions] = useState([]);
  const [simIndex, setSimIndex] = useState(0);
  const [simAnswers, setSimAnswers] = useState({}); // { [qId]: { value, justification, selfEval } }
  const [simFinished, setSimFinished] = useState(false);
  const [simSecondsLeft, setSimSecondsLeft] = useState(45 * 60);
  const [simUseTimer, setSimUseTimer] = useState(true);
  const timerRef = useRef(null);

  const questionById = useMemo(() => {
    const map = {};
    FINAL_QUESTIONS.forEach(q => { map[q.id] = q; });
    return map;
  }, []);

  const startSimulacro = (simKey, withTimer = true) => {
    let qs = [];
    if (simKey === 'random') {
      const multiples = FINAL_QUESTIONS.filter(q => q.type === 'multiple').sort(() => 0.5 - Math.random()).slice(0, 14);
      const completes = FINAL_QUESTIONS.filter(q => q.type === 'completar').sort(() => 0.5 - Math.random()).slice(0, 10);
      const vfs = FINAL_QUESTIONS.filter(q => q.type === 'vf').sort(() => 0.5 - Math.random()).slice(0, 8);
      const devs = FINAL_QUESTIONS.filter(q => q.type === 'desarrollo').sort(() => 0.5 - Math.random()).slice(0, 8);
      qs = [...multiples, ...completes, ...vfs, ...devs].sort(() => 0.5 - Math.random());
    } else {
      const simObj = FINAL_SIMULACROS.find(s => s.id === simKey);
      qs = (simObj?.questionIds || []).map(id => questionById[id]).filter(Boolean);
    }
    setActiveSimId(simKey);
    setSimQuestions(qs);
    setSimIndex(0);
    setSimAnswers({});
    setSimFinished(false);
    setSimUseTimer(withTimer);
    setSimSecondsLeft(45 * 60);
  };

  useEffect(() => {
    if (subMode !== 'simulacro' || !activeSimId || simFinished || !simUseTimer) return;
    timerRef.current = setInterval(() => {
      setSimSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          finishSimulacro();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [subMode, activeSimId, simFinished, simUseTimer]);

  const finishSimulacro = () => {
    clearInterval(timerRef.current);
    setSimFinished(true);
    // Auto-log multiple, completar, vf into progress
    const updates = {};
    let autoCorrect = 0;
    simQuestions.forEach(q => {
      const ans = simAnswers[q.id];
      if (!ans) return;
      if (q.type === 'multiple') {
        const ok = ans.value === q.correctOption;
        updates[q.id] = ok ? 'correct' : 'wrong';
        if (ok) autoCorrect++;
      } else if (q.type === 'completar') {
        const ok = checkCompletarMatch(ans.value, q.answerText);
        updates[q.id] = ok ? 'correct' : 'wrong';
        if (ok) autoCorrect++;
      } else if (q.type === 'vf') {
        const ok = ans.value === q.correctBool;
        updates[q.id] = ok ? 'correct' : 'wrong';
        if (ok) autoCorrect++;
      }
    });
    if (Object.keys(updates).length > 0) {
      setProgress(prev => ({ ...prev, ...updates }));
    }
    if (autoCorrect >= 20) {
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
    }
  };

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Global stats
  const totalMastered = Object.values(progress).filter(v => v === 'correct').length;
  const totalWrong = Object.values(progress).filter(v => v === 'wrong').length;
  const typeCounts = useMemo(() => {
    const c = { multiple: 0, completar: 0, vf: 0, desarrollo: 0 };
    FINAL_QUESTIONS.forEach(q => { c[q.type] = (c[q.type] || 0) + 1; });
    return c;
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Top Hero Header */}
      <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-rose-950 text-white rounded-3xl p-6 md:p-8 mb-8 shadow-xl border border-indigo-800/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/30 text-xs font-semibold mb-3">
              <GraduationCap className="w-4 h-4" /> Examen Final Teórico · Programa Completo UPE ({FINAL_UNITS.length} Unidades)
            </div>
            <h2 className="text-2xl md:text-3xl font-black tracking-tight">
              Banco Teórico del Final · {FINAL_QUESTIONS.length} Preguntas
            </h2>
            <p className="text-slate-300 text-sm mt-1 max-w-2xl">
              Entrenamiento integral con selección múltiple, completar espacios, verdadero/falso con justificación y desarrollo (incluye ampliación Digestivo I–III, Glándulas anexas y Neurohistología).
            </p>
          </div>

          {/* Submode switcher */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-900/80 p-1.5 rounded-2xl border border-slate-700/70">
            <button
              onClick={() => setSubMode('practica')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                subMode === 'practica'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" /> Banco Completo ({FINAL_QUESTIONS.length})
            </button>
            <button
              onClick={() => setSubMode('simulacro')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                subMode === 'simulacro'
                  ? 'bg-rose-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Clock className="w-3.5 h-3.5" /> 3 Simulacros Finales
            </button>
            <button
              onClick={() => setSubMode('cobertura')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                subMode === 'cobertura'
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> Mapa de Unidades
            </button>
          </div>
        </div>

        {/* Global progress strip */}
        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5 bg-emerald-500/15 text-emerald-300 px-3 py-1.5 rounded-xl border border-emerald-500/30 font-semibold">
              <CheckCircle2 className="w-4 h-4" /> Dominadas: {totalMastered} / {FINAL_QUESTIONS.length}
            </span>
            <span className="flex items-center gap-1.5 bg-rose-500/15 text-rose-300 px-3 py-1.5 rounded-xl border border-rose-500/30 font-semibold">
              <AlertCircle className="w-4 h-4" /> Por reforzar: {totalWrong}
            </span>
            <span className="text-slate-400">
              {typeCounts.multiple} Selección · {typeCounts.completar} Completar · {typeCounts.vf} V/F · {typeCounts.desarrollo} Desarrollo
            </span>
          </div>

          {(totalMastered > 0 || totalWrong > 0) && (
            <button
              onClick={() => {
                if (window.confirm(`¿Reiniciar todo el progreso guardado de las ${FINAL_QUESTIONS.length} preguntas?`)) {
                  setProgress({});
                }
              }}
              className="text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Limpiar progreso
            </button>
          )}
        </div>
      </div>

      {/* ==================== MODE 1: PRACTICA POR UNIDAD Y TIPO ==================== */}
      {subMode === 'practica' && (
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Search */}
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar tema, estructura, célula (ej: NKCC2, Purkinje, PAS...)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Unit selector */}
              <div className="md:col-span-4">
                <select
                  value={selectedUnit}
                  onChange={(e) => setSelectedUnit(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="all">Todas las unidades ({FINAL_UNITS.length})</option>
                  {FINAL_UNITS.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.id}. {u.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status selector */}
              <div className="md:col-span-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="all">Estado: Todas</option>
                  <option value="pending">Solo sin responder</option>
                  <option value="wrong">Solo marcadas para repasar</option>
                </select>
              </div>
            </div>

            {/* Type Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500 flex items-center gap-1 mr-1">
                  <Filter className="w-3.5 h-3.5" /> Formato:
                </span>
                {[
                  { id: 'all', label: 'Todos los tipos' },
                  { id: 'multiple', label: 'Selección múltiple' },
                  { id: 'completar', label: 'Completar' },
                  { id: 'vf', label: 'Verdadero / Falso' },
                  { id: 'desarrollo', label: 'Desarrollo / Oral' }
                ].map(t => (
                  <button
                    key={t.id}
                    onClick={() => setSelectedType(t.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      selectedType === t.id
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <span className="text-xs font-bold text-slate-500">
                Mostrando {filteredQuestions.length} preguntas
              </span>
            </div>
          </div>

          {/* Empty state */}
          {paginatedQuestions.length === 0 && (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
              <p className="text-slate-600 font-semibold text-sm">
                No hay preguntas que coincidan con estos filtros.
              </p>
              <button
                onClick={() => {
                  setSelectedUnit('all');
                  setSelectedType('all');
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                className="mt-4 px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                Restablecer filtros
              </button>
            </div>
          )}

          {/* Questions List */}
          <div className="space-y-4">
            {paginatedQuestions.map(q => {
              const tMeta = TYPE_META[q.type];
              const prog = progress[q.id];
              const isRevealed = !!practiceRevealed[q.id];
              const userInput = practiceInputs[q.id];
              const unitInfo = unitMap[q.unitId];

              return (
                <div
                  key={q.id}
                  className={`bg-white rounded-2xl border p-5 md:p-6 shadow-xs transition-all ${
                    prog === 'correct'
                      ? 'border-emerald-200 bg-emerald-50/15'
                      : prog === 'wrong'
                      ? 'border-rose-200 bg-rose-50/15'
                      : 'border-slate-200'
                  }`}
                >
                  {/* Card Meta Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-black px-2.5 py-1 rounded-lg bg-slate-900 text-white">
                        {q.id}
                      </span>
                      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${tMeta.color}`}>
                        {tMeta.label}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        Unidad {q.unitId}: {q.unitTitle}
                      </span>
                    </div>

                    {prog && (
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 ${
                          prog === 'correct'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {prog === 'correct' ? (
                          <><CheckCircle2 className="w-3.5 h-3.5" /> Dominada</>
                        ) : (
                          <><XCircle className="w-3.5 h-3.5" /> Repasar</>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Prompt */}
                  <p className="text-base font-bold text-slate-900 leading-snug mb-4">
                    {q.prompt}
                  </p>

                  {/* --- TYPE: MULTIPLE --- */}
                  {q.type === 'multiple' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {q.options.map(opt => {
                          const chosen = userInput === opt.key;
                          const isCorrectOpt = opt.key === q.correctOption;
                          let cls = 'border-slate-200 bg-slate-50/70 hover:bg-indigo-50/60 hover:border-indigo-300 text-slate-800';
                          if (isRevealed) {
                            if (isCorrectOpt) {
                              cls = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-bold ring-1 ring-emerald-400';
                            } else if (chosen && !isCorrectOpt) {
                              cls = 'border-rose-400 bg-rose-50 text-rose-900';
                            } else {
                              cls = 'border-slate-200 bg-white text-slate-400 opacity-75';
                            }
                          }

                          return (
                            <button
                              key={opt.key}
                              disabled={isRevealed}
                              onClick={() => {
                                setPracticeInputs(p => ({ ...p, [q.id]: opt.key }));
                                setPracticeRevealed(p => ({ ...p, [q.id]: true }));
                                markProgress(q.id, opt.key === q.correctOption ? 'correct' : 'wrong');
                              }}
                              className={`text-left p-3.5 rounded-xl border text-xs md:text-sm transition-all flex items-start gap-2.5 cursor-pointer disabled:cursor-default ${cls}`}
                            >
                              <span className="font-black shrink-0">{opt.key}.</span>
                              <span className="flex-1">{opt.text}</span>
                              {isRevealed && isCorrectOpt && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
                              {isRevealed && chosen && !isCorrectOpt && <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />}
                            </button>
                          );
                        })}
                      </div>
                      {isRevealed && q.explanation && (
                        <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-950">
                          <b>Explicación:</b> {q.explanation}
                        </div>
                      )}
                    </div>
                  )}

                  {/* --- TYPE: COMPLETAR --- */}
                  {q.type === 'completar' && (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          disabled={isRevealed}
                          value={userInput || ''}
                          onChange={(e) => setPracticeInputs(p => ({ ...p, [q.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !isRevealed) {
                              setPracticeRevealed(p => ({ ...p, [q.id]: true }));
                              const ok = checkCompletarMatch(userInput, q.answerText);
                              markProgress(q.id, ok ? 'correct' : 'wrong');
                            }
                          }}
                          placeholder="Escribí la palabra o término que va en ______"
                          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-amber-500 disabled:bg-slate-100"
                        />
                        {!isRevealed && (
                          <button
                            onClick={() => {
                              setPracticeRevealed(p => ({ ...p, [q.id]: true }));
                              const ok = checkCompletarMatch(userInput, q.answerText);
                              markProgress(q.id, ok ? 'correct' : 'wrong');
                            }}
                            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                          >
                            Comprobar
                          </button>
                        )}
                      </div>

                      {isRevealed && (
                        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="text-xs md:text-sm text-amber-950">
                            <span className="font-bold">Respuesta del solucionario: </span>
                            <span className="font-black bg-white px-2.5 py-0.5 rounded-md border border-amber-300">
                              {q.answerText}
                            </span>
                          </div>
                          {prog === 'wrong' && (
                            <button
                              onClick={() => markProgress(q.id, 'correct')}
                              className="text-xs font-bold text-emerald-700 bg-emerald-100 hover:bg-emerald-200 px-3 py-1.5 rounded-lg cursor-pointer shrink-0"
                            >
                              Aceptar como equivalente válido ✓
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* --- TYPE: VERDADERO O FALSO --- */}
                  {q.type === 'vf' && (
                    <div className="space-y-3">
                      <input
                        type="text"
                        disabled={isRevealed}
                        value={practiceJustifications[q.id] || ''}
                        onChange={(e) => setPracticeJustifications(p => ({ ...p, [q.id]: e.target.value }))}
                        placeholder="(Opcional) Escribí tu justificación antes de responder, como pide el examen..."
                        className="w-full px-4 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-50"
                      />
                      <div className="flex gap-3">
                        {[
                          { val: true, label: 'Verdadero' },
                          { val: false, label: 'Falso' }
                        ].map(btn => {
                          const chosen = userInput === btn.val;
                          const isRight = btn.val === q.correctBool;
                          let cls = 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800';
                          if (isRevealed) {
                            if (isRight) cls = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-black';
                            else if (chosen) cls = 'border-rose-400 bg-rose-50 text-rose-900';
                            else cls = 'border-slate-200 bg-white text-slate-400 opacity-70';
                          }
                          return (
                            <button
                              key={String(btn.val)}
                              disabled={isRevealed}
                              onClick={() => {
                                setPracticeInputs(p => ({ ...p, [q.id]: btn.val }));
                                setPracticeRevealed(p => ({ ...p, [q.id]: true }));
                                markProgress(q.id, btn.val === q.correctBool ? 'correct' : 'wrong');
                              }}
                              className={`flex-1 py-2.5 rounded-xl border text-xs md:text-sm font-bold transition-all cursor-pointer disabled:cursor-default ${cls}`}
                            >
                              {btn.label}
                            </button>
                          );
                        })}
                      </div>

                      {isRevealed && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs md:text-sm text-emerald-950">
                          <span className="font-black">{q.correctBool ? 'Verdadero.' : 'Falso.'} </span>
                          <span>{q.explanation}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* --- TYPE: DESARROLLO --- */}
                  {q.type === 'desarrollo' && (
                    <div className="space-y-3">
                      <textarea
                        rows={2}
                        value={userInput || ''}
                        onChange={(e) => setPracticeInputs(p => ({ ...p, [q.id]: e.target.value }))}
                        placeholder="Escribí los puntos clave de tu respuesta o practicala en voz alta antes de comprobar..."
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs md:text-sm focus:outline-hidden focus:ring-2 focus:ring-rose-500"
                      />
                      {!isRevealed ? (
                        <button
                          onClick={() => setPracticeRevealed(p => ({ ...p, [q.id]: true }))}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Ver respuesta modelo
                        </button>
                      ) : (
                        <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 space-y-3">
                          <div>
                            <span className="text-[11px] font-black uppercase tracking-wider text-rose-700 block mb-1">
                              Conceptos clave del solucionario:
                            </span>
                            <p className="text-xs md:text-sm text-slate-900 leading-relaxed font-medium">
                              {q.answerText}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rose-200/70">
                            <span className="text-xs font-semibold text-slate-600">Autoevaluación:</span>
                            <div className="flex gap-2">
                              <button
                                onClick={() => markProgress(q.id, 'wrong')}
                                className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
                              >
                                Me faltaron conceptos (Repasar)
                              </button>
                              <button
                                onClick={() => markProgress(q.id, 'correct')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                              >
                                Incluí los conceptos ✓
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Source reference footer when revealed */}
                  {isRevealed && unitInfo?.sources && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-400">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>Material de consulta: {unitInfo.sources}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                disabled={page === 1}
                onClick={() => { setPage(p => Math.max(1, p - 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" /> Anterior
              </button>
              <span className="text-xs font-bold text-slate-600">
                Página {page} de {totalPages}
              </span>
              <button
                disabled={page === totalPages}
                onClick={() => { setPage(p => Math.min(totalPages, p + 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                Siguiente <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODE 2: TRES SIMULACROS FINALES ==================== */}
      {subMode === 'simulacro' && !activeSimId && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {FINAL_SIMULACROS.map(sim => (
            <div key={sim.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-5">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold mb-3">
                  <Sparkles className="w-3.5 h-3.5" /> Simulacro Oficial #{sim.id}
                </div>
                <h3 className="text-xl font-black text-slate-900">{sim.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  40 preguntas mixtas sin repetición del banco oficial: combina selección múltiple, completar espacios, verdadero/falso y desarrollo para medir nivel de examen final.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => startSimulacro(sim.id, true)}
                  className="flex-1 py-3 px-4 rounded-2xl bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-white" /> Con cronómetro (45m)
                </button>
                <button
                  onClick={() => startSimulacro(sim.id, false)}
                  className="py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer"
                >
                  Sin tiempo
                </button>
              </div>
            </div>
          ))}

          {/* Random 40-question generator */}
          <div className="bg-gradient-to-br from-rose-50 to-amber-50 rounded-3xl border border-rose-200 p-6 shadow-xs flex flex-col justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold mb-3">
                <Shuffle className="w-3.5 h-3.5" /> Generador Aleatorio
              </div>
              <h3 className="text-xl font-black text-slate-900">Simulacro Mixto Nuevo (40 preguntas)</h3>
              <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                Arma un examen inédito cada vez mezclando 14 de selección múltiple, 10 de completar, 8 de verdadero/falso y 8 de desarrollo de las {FINAL_UNITS.length} unidades.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => startSimulacro('random', true)}
                className="flex-1 py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Shuffle className="w-3.5 h-3.5" /> Generar Examen (45m)
              </button>
              <button
                onClick={() => startSimulacro('random', false)}
                className="py-3 px-4 rounded-2xl bg-white hover:bg-rose-100 text-rose-900 border border-rose-200 font-bold text-xs cursor-pointer"
              >
                Sin tiempo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Simulacro Runner */}
      {subMode === 'simulacro' && activeSimId && !simFinished && simQuestions[simIndex] && (() => {
        const q = simQuestions[simIndex];
        const tMeta = TYPE_META[q.type];
        const curAns = simAnswers[q.id] || {};

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main Question Panel */}
            <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-md space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-slate-900">
                    Pregunta {simIndex + 1} de {simQuestions.length}
                  </span>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {q.id}
                  </span>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${tMeta.color}`}>
                    {tMeta.label}
                  </span>
                </div>

                {simUseTimer && (
                  <div className={`px-3 py-1.5 rounded-xl font-mono text-xs font-black flex items-center gap-1.5 ${
                    simSecondsLeft <= 300 ? 'bg-rose-100 text-rose-700 animate-pulse' : 'bg-slate-900 text-white'
                  }`}>
                    <Clock className="w-3.5 h-3.5" /> {formatTimer(simSecondsLeft)}
                  </div>
                )}
              </div>

              <p className="text-lg font-bold text-slate-900 leading-snug">
                {q.prompt}
              </p>

              {q.type === 'multiple' && (
                <div className="space-y-2.5">
                  {q.options.map(opt => {
                    const selected = curAns.value === opt.key;
                    return (
                      <button
                        key={opt.key}
                        onClick={() => setSimAnswers(prev => ({ ...prev, [q.id]: { ...curAns, value: opt.key } }))}
                        className={`w-full text-left p-4 rounded-2xl border text-sm transition-all flex items-start gap-3 cursor-pointer ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-950 font-bold ring-1 ring-indigo-500'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-800'
                        }`}
                      >
                        <span className="font-black">{opt.key}.</span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {q.type === 'completar' && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-600 block">
                    Completá el espacio en blanco:
                  </label>
                  <input
                    type="text"
                    value={curAns.value || ''}
                    onChange={(e) => setSimAnswers(prev => ({ ...prev, [q.id]: { ...curAns, value: e.target.value } }))}
                    placeholder="Escribí tu respuesta..."
                    className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}

              {q.type === 'vf' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { val: true, label: 'Verdadero' },
                      { val: false, label: 'Falso' }
                    ].map(btn => (
                      <button
                        key={String(btn.val)}
                        onClick={() => setSimAnswers(prev => ({ ...prev, [q.id]: { ...curAns, value: btn.val } }))}
                        className={`py-3.5 rounded-2xl border text-sm font-black transition-all cursor-pointer ${
                          curAns.value === btn.val
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-500'
                            : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={curAns.justification || ''}
                    onChange={(e) => setSimAnswers(prev => ({ ...prev, [q.id]: { ...curAns, justification: e.target.value } }))}
                    placeholder="Justificación / corrección (opcional para comparar al final)..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}

              {q.type === 'desarrollo' && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-600 block">
                    Redactá los conceptos clave de tu desarrollo (los vas a autoevaluar contra el solucionario al entregar):
                  </label>
                  <textarea
                    rows={4}
                    value={curAns.value || ''}
                    onChange={(e) => setSimAnswers(prev => ({ ...prev, [q.id]: { ...curAns, value: e.target.value } }))}
                    placeholder="Tu respuesta de desarrollo..."
                    className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}

              {/* Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  disabled={simIndex === 0}
                  onClick={() => setSimIndex(i => Math.max(0, i - 1))}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  ← Anterior
                </button>
                {simIndex + 1 < simQuestions.length ? (
                  <button
                    onClick={() => setSimIndex(i => i + 1)}
                    className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold cursor-pointer"
                  >
                    Siguiente pregunta →
                  </button>
                ) : (
                  <button
                    onClick={finishSimulacro}
                    className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shadow-md"
                  >
                    Entregar Simulacro ✓
                  </button>
                )}
              </div>
            </div>

            {/* Answer Grid Sidebar */}
            <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Hoja de Examen (40)
                </span>
                <button
                  onClick={() => setActiveSimId(null)}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  Salir
                </button>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {simQuestions.map((sq, idx) => {
                  const ans = simAnswers[sq.id];
                  const hasVal = ans && ans.value !== undefined && String(ans.value).trim() !== '';
                  return (
                    <button
                      key={sq.id}
                      onClick={() => setSimIndex(idx)}
                      className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        idx === simIndex
                          ? 'ring-2 ring-indigo-600 bg-indigo-50 text-indigo-900'
                          : hasVal
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={finishSimulacro}
                className="w-full py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
              >
                Finalizar y Corregir Ahora
              </button>
            </div>
          </div>
        );
      })()}

      {/* Simulacro Results Review */}
      {subMode === 'simulacro' && activeSimId && simFinished && (() => {
        let score = 0;
        simQuestions.forEach(q => {
          const ans = simAnswers[q.id];
          if (!ans) return;
          if (q.type === 'multiple' && ans.value === q.correctOption) score++;
          else if (q.type === 'completar' && (ans.selfEval === 'correct' || checkCompletarMatch(ans.value, q.answerText))) score++;
          else if (q.type === 'vf' && ans.value === q.correctBool) score++;
          else if (q.type === 'desarrollo' && ans.selfEval === 'correct') score++;
        });
        const pct = Math.round((score / (simQuestions.length || 1)) * 100);

        return (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-md text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-rose-500 text-white flex items-center justify-center mx-auto mb-4 shadow-lg">
                <Award className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-slate-900">
                Corrección del {activeSimId === 'random' ? 'Simulacro Mixto' : `Simulacro Final #${activeSimId}`}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Autoevaluá abajo las preguntas de desarrollo para sumarlas al puntaje total.
              </p>

              <div className="mt-6 inline-flex items-center gap-6 bg-slate-50 px-8 py-4 rounded-2xl border border-slate-200">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-500 block">Puntaje</span>
                  <span className="text-3xl font-black text-slate-900">{score} / {simQuestions.length}</span>
                </div>
                <div className="w-px h-10 bg-slate-200" />
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-500 block">Rendimiento</span>
                  <span className={`text-3xl font-black ${pct >= 60 ? 'text-emerald-600' : 'text-rose-600'}`}>{pct}%</span>
                </div>
              </div>

              <div className="mt-6 flex justify-center gap-3">
                <button
                  onClick={() => setActiveSimId(null)}
                  className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Volver a los Simulacros
                </button>
              </div>
            </div>

            {/* Detailed Question Breakdown */}
            <div className="space-y-4">
              {simQuestions.map((q, idx) => {
                const ans = simAnswers[q.id] || {};
                let isCorrect = false;
                if (q.type === 'multiple') isCorrect = ans.value === q.correctOption;
                else if (q.type === 'completar') isCorrect = ans.selfEval === 'correct' || checkCompletarMatch(ans.value, q.answerText);
                else if (q.type === 'vf') isCorrect = ans.value === q.correctBool;
                else if (q.type === 'desarrollo') isCorrect = ans.selfEval === 'correct';

                return (
                  <div
                    key={q.id}
                    className={`bg-white rounded-2xl border p-5 shadow-xs space-y-3 ${
                      isCorrect ? 'border-emerald-200' : 'border-rose-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-slate-500">#{idx + 1}</span>
                        <span className="font-mono text-xs font-bold bg-slate-100 px-2 py-0.5 rounded">{q.id}</span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${TYPE_META[q.type].color}`}>
                          {TYPE_META[q.type].short}
                        </span>
                      </div>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                        isCorrect ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {isCorrect ? 'Correcta ✓' : (q.type === 'desarrollo' && !ans.selfEval ? 'Pendiente autoevaluar' : 'Revisar ✗')}
                      </span>
                    </div>

                    <p className="text-sm font-bold text-slate-900">{q.prompt}</p>

                    <div className="text-xs space-y-1.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                      <p className="text-slate-600">
                        <b>Tu respuesta:</b>{' '}
                        {q.type === 'vf'
                          ? (ans.value === undefined ? '(Sin responder)' : ans.value ? 'Verdadero' : 'Falso') + (ans.justification ? ` — "${ans.justification}"` : '')
                          : (ans.value || '(Sin responder)')}
                      </p>
                      <p className="text-emerald-900">
                        <b>Clave oficial:</b>{' '}
                        {q.type === 'multiple' ? `${q.correctOption}. ${q.answerText}` : q.answerText}
                      </p>
                      {q.type === 'multiple' && q.explanation && (
                        <p className="text-indigo-900">
                          <b>Explicación:</b> {q.explanation}
                        </p>
                      )}
                    </div>

                    {(q.type === 'desarrollo' || (q.type === 'completar' && !isCorrect)) && (
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-xs text-slate-500 font-medium">¿La damos por válida?</span>
                        <button
                          onClick={() => {
                            setSimAnswers(prev => ({ ...prev, [q.id]: { ...ans, selfEval: 'correct' } }));
                            markProgress(q.id, 'correct');
                          }}
                          className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Sí, correcta ✓
                        </button>
                        <button
                          onClick={() => {
                            setSimAnswers(prev => ({ ...prev, [q.id]: { ...ans, selfEval: 'wrong' } }));
                            markProgress(q.id, 'wrong');
                          }}
                          className="px-3 py-1 rounded-lg bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
                        >
                          Faltó repaso ✗
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ==================== MODE 3: MAPA DE COBERTURA Y FUENTES ==================== */}
      {subMode === 'cobertura' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs">
          <div className="mb-6">
            <h3 className="text-xl font-black text-slate-900">
              Progreso por Unidad y Fuentes de Estudio ({FINAL_UNITS.length} Unidades)
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Tocá cualquier unidad para practicar directamente sus preguntas o mirá qué PDF abrir para reforzarla.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FINAL_UNITS.map(u => {
              const unitQs = FINAL_QUESTIONS.filter(q => q.unitId === u.id);
              const done = unitQs.filter(q => progress[q.id] === 'correct').length;
              const pct = Math.round((done / (unitQs.length || 1)) * 100);

              return (
                <div
                  key={u.id}
                  className="p-4 rounded-2xl border border-slate-200 hover:border-indigo-300 transition-all flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-slate-900">
                        {u.id}. {u.title}
                      </span>
                      <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-lg">
                        {done} / {unitQs.length} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-2 flex items-start gap-1.5">
                      <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                      <span>{u.sources}</span>
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedUnit(String(u.id));
                      setSelectedType('all');
                      setStatusFilter('all');
                      setSubMode('practica');
                    }}
                    className="self-start px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    Practicar esta unidad →
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
