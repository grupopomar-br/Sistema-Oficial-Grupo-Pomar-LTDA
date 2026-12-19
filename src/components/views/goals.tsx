"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Download,
  Flag,
  LockKeyhole,
  Plus,
  RefreshCcw,
  Target,
  TrendingUp,
} from "lucide-react";
import { Button, Skeleton } from "../ui";
import { useWorkspace } from "../workspace-provider";
import {
  emptyGoalPlan,
  focusGoals,
  goalProgress,
  goalProgressStart,
  progressDatesValid,
  goalState,
  goalValue,
  PLAN_YEAR,
  planSnapshotSchema,
  planSaveSchema,
  goalPlanSchema,
  PLAN_MAX_BYTES,
  type Goal,
  type GoalPlan,
  type PlanSnapshot,
  type Review,
} from "@/lib/domain/goals";
import { fullDate } from "@/lib/domain/dates";
import { newId } from "@/lib/domain/id";
import {
  DirectionEditor,
  GoalEditor,
  MeasurementEditor,
  ReviewEditor,
} from "../goals/editors";
import styles from "../goals/goals.module.css";

type Editor =
  | { kind: "goal"; goal?: Goal }
  | { kind: "measurement"; goal: Goal }
  | { kind: "direction" }
  | { kind: "review"; review?: Review };
const labels = {
  active: "Em andamento",
  done: "Realizada",
  paused: "Pausada",
  archived: "Arquivada",
  overdue: "Prazo vencido",
};
const format = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const localKey = (year: number) => `pomar-goals-dev-v1-${year}`;
async function responseSnapshot(response: Response) {
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error ?? "Não foi possível acessar seu planejamento.");
  return planSnapshotSchema.parse(body);
}
function readLocal(year: number): PlanSnapshot {
  const raw = localStorage.getItem(localKey(year));
  const result = raw
    ? planSnapshotSchema.parse(JSON.parse(raw))
    : { revision: 0, plan: emptyGoalPlan(year) };
  if (result.plan.year !== year)
    throw new Error("O planejamento armazenado não corresponde ao ano.");
  return result;
}
function downloadPlan(plan: GoalPlan) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `pomar-metas-${plan.year}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function ProgressRing({ value }: { value: number }) {
  const perimeter = 2 * Math.PI * 28;
  return (
    <div className={styles.ring} aria-label={`${value}% realizado`}>
      <svg viewBox="0 0 68 68" aria-hidden="true">
        <circle
          cx="34"
          cy="34"
          r="28"
          fill="none"
          stroke="#e8eee9"
          strokeWidth="5"
        />
        <circle
          cx="34"
          cy="34"
          r="28"
          fill="none"
          stroke={value === 100 ? "#78a33f" : "#28634b"}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${(perimeter * value) / 100} ${perimeter}`}
          transform="rotate(-90 34 34)"
        />
      </svg>
      <span>{value}%</span>
    </div>
  );
}
function GoalCard({
  goal,
  today,
  year,
  saving,
  hiddenValues,
  onEdit,
  onMeasure,
  onToggle,
}: {
  goal: Goal;
  today: string;
  year: number;
  saving: boolean;
  hiddenValues: boolean;
  onEdit: () => void;
  onMeasure: () => void;
  onToggle: (id: string) => void;
}) {
  const progress = goalProgress(goal),
    status = goalState(goal, today);
  const [expanded, setExpanded] = useState(false);
  const beforeYear = today < goalProgressStart(year);
  return (
    <article className={styles.goalCard}>
      <div className={styles.goalHead}>
        <div className={styles.goalHeading}>
          <div className={styles.goalMeta}>
            {goal.priority === "high" && (
              <span className={styles.priority}>
                <Flag size={13} /> Alta
              </span>
            )}
          </div>
          <h3>{goal.title}</h3>
          <span className={`${styles.status} ${styles[status]}`}>
            {labels[status]}
          </span>
        </div>
        <ProgressRing value={progress} />
      </div>
      {goal.objective && <p className={styles.objective}>{goal.objective}</p>}
      <div className={styles.measureLine}>
        <span>
          {goal.mode === "checklist"
            ? `${goal.milestones.filter((m) => m.completedOn).length} de ${goal.milestones.length} etapas`
            : hiddenValues
              ? "Valores ocultos"
              : `${format.format(goalValue(goal))} / ${format.format(goal.target)} ${goal.unit}`}
        </span>
        <span>
          <CalendarDays size={15} />
          {fullDate(goal.dueOn)}
        </span>
      </div>
      {goal.nextAction && (
        <div className={styles.nextAction}>
          <span>Próximo passo</span>
          <strong>{goal.nextAction}</strong>
          {goal.nextOn && <small>{fullDate(goal.nextOn)}</small>}
        </div>
      )}
      <div className={styles.cardActions}>
        <Button onClick={onEdit} disabled={saving}>
          Editar
        </Button>
        {goal.mode === "number" && goal.status !== "archived" && (
          <Button
            variant="primary"
            disabled={saving || beforeYear || goal.measurements.length >= 200}
            onClick={onMeasure}
          >
            <TrendingUp size={16} /> Registrar avanço
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
        >
          <ChevronDown className={expanded ? styles.rotated : ""} size={16} />
          {expanded ? "Recolher" : "Detalhes"}
        </Button>
      </div>
      {expanded && (
        <div className={styles.details}>
          {goal.purpose && <p>{goal.purpose}</p>}
          {goal.milestones.length > 0 && (
            <>
              <h4>Marcos</h4>
              {goal.milestones.map((m) => (
                <label key={m.id} className={styles.checkItem}>
                  <input
                    type="checkbox"
                    checked={!!m.completedOn}
                    disabled={
                      saving || beforeYear || goal.status === "archived"
                    }
                    onChange={() => onToggle(m.id)}
                  />
                  <span>
                    {m.title}
                    {m.completedOn && <small>{fullDate(m.completedOn)}</small>}
                  </span>
                </label>
              ))}
            </>
          )}
          {beforeYear && (
            <small>
              O registro de execução fica disponível em dezembro do ano
              anterior. Você já pode planejar todas as metas.
            </small>
          )}
          {goal.mode === "number" && (
            <>
              <h4>Histórico de medições</h4>
              {!goal.measurements.length && (
                <p className={styles.muted}>Nenhum avanço registrado.</p>
              )}
              {[...goal.measurements].reverse().map((m) => (
                <div className={styles.measurement} key={m.id}>
                  <strong>
                    {hiddenValues
                      ? "Valor oculto"
                      : `${format.format(m.value)} ${goal.unit}`}
                  </strong>
                  <small>{fullDate(m.date)}</small>
                  {m.note && <p>{m.note}</p>}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </article>
  );
}
export default function Goals({
  today,
  hiddenValues,
}: {
  today: string;
  hiddenValues: boolean;
}) {
  const { mode } = useWorkspace();
  const [year, setYear] = useState(PLAN_YEAR);
  const yearRef = useRef(year);
  const [snapshot, setSnapshot] = useState<PlanSnapshot | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [tab, setTab] = useState<"goals" | "reviews" | "direction">("goals");
  const [area, setArea] = useState("all");
  const [status, setStatus] = useState("current");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);
  const pending = useRef<{ serialized: string; key: string } | null>(null);
  useEffect(() => {
    const cancel = new AbortController();
    setSnapshot(null);
    setError("");
    setNotice("");
    pending.current = null;
    async function load() {
      try {
        const value =
          mode === "local"
            ? readLocal(year)
            : await responseSnapshot(
                await fetch(`/api/goals?year=${year}`, {
                  cache: "no-store",
                  signal: cancel.signal,
                }),
              );
        if (!cancel.signal.aborted) setSnapshot(value);
      } catch (e) {
        if (!cancel.signal.aborted)
          setError(
            e instanceof Error
              ? e.message
              : "Não foi possível ler o planejamento.",
          );
      }
    }
    void load();
    return () => cancel.abort();
  }, [year, mode, loaded]);
  async function save(plan: GoalPlan) {
    if (
      !snapshot ||
      inFlight.current ||
      snapshot.plan.year !== plan.year ||
      yearRef.current !== plan.year
    )
      return;
    const parsed = goalPlanSchema.safeParse(plan);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (!progressDatesValid(parsed.data, today)) {
      setError("As datas de execução não podem estar no futuro.");
      return;
    }
    const serialized = JSON.stringify(parsed.data);
    if (new Blob([serialized]).size > PLAN_MAX_BYTES - 4096) {
      setError(
        "Seu plano atingiu o limite de armazenamento desta versão. Exporte o backup antes de reorganizá-lo.",
      );
      return;
    }
    const key =
      pending.current?.serialized === serialized
        ? pending.current.key
        : newId();
    pending.current = { serialized, key };
    inFlight.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      let next: PlanSnapshot;
      const body = planSaveSchema.parse({
        expectedRevision: snapshot.revision,
        commandId: key,
        plan: parsed.data,
      });
      if (mode === "local") {
        const previous = readLocal(year);
        if (previous.revision !== snapshot.revision)
          throw new Error(
            "O plano mudou em outra aba. Atualize antes de salvar.",
          );
        next = { revision: snapshot.revision + 1, plan: parsed.data };
        localStorage.setItem(localKey(year), JSON.stringify(next));
      } else {
        next = await responseSnapshot(
          await fetch("/api/goals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
        );
      }
      setSnapshot(next);
      pending.current = null;
      setEditor(null);
      setNotice("Planejamento salvo.");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Não foi possível salvar seu planejamento.",
      );
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }
  const plan = snapshot?.plan.year === year ? snapshot.plan : undefined;
  const goals = useMemo(() => plan?.goals ?? [], [plan]);
  const focus = useMemo(
    () => focusGoals(goals, today).slice(0, 3),
    [goals, today],
  );
  const areas = useMemo(
    () => Array.from(new Set(goals.map((g) => g.area))).sort(),
    [goals],
  );
  const counts = useMemo(
    () => ({
      active: goals.filter(
        (g) => g.status === "active" && goalProgress(g) < 100,
      ).length,
      done: goals.filter((g) => goalState(g, today) === "done").length,
      overdue: goals.filter((g) => goalState(g, today) === "overdue").length,
    }),
    [goals, today],
  );
  const visible = goals.filter(
    (g) =>
      (status === "all" ||
        (status === "current"
          ? g.status !== "archived"
          : goalState(g, today) === status)) &&
      (area === "all" || g.area === area) &&
      `${g.title} ${g.objective} ${g.area}`
        .toLocaleLowerCase("pt-BR")
        .includes(search.toLocaleLowerCase("pt-BR")),
  );
  const close = () => {
    if (!inFlight.current) {
      setEditor(null);
      setError("");
      pending.current = null;
    }
  };
  const open = (e: Editor) => {
    setEditor(e);
    setError("");
    setNotice("");
  };
  function saveGoal(goal: Goal) {
    if (!plan) return;
    const exists = plan.goals.some((g) => g.id === goal.id);
    void save({
      ...plan,
      goals: exists
        ? plan.goals.map((g) => (g.id === goal.id ? goal : g))
        : [...plan.goals, goal],
    });
  }
  function saveReview(review: Review) {
    if (!plan) return;
    const exists = plan.reviews.some((r) => r.week === review.week);
    if (exists && editor?.kind === "review" && !editor.review) {
      setError(
        "Já existe uma revisão para essa semana. Abra a revisão salva para editar.",
      );
      return;
    }
    void save({
      ...plan,
      reviews: exists
        ? plan.reviews.map((r) => (r.week === review.week ? review : r))
        : [...plan.reviews, review],
    });
  }
  async function importFile(file: File) {
    if (!plan || saving) return;
    setError("");
    try {
      if (file.size > PLAN_MAX_BYTES)
        throw new Error("O arquivo ultrapassa o limite do planejamento.");
      const incoming = goalPlanSchema.parse(JSON.parse(await file.text()));
      if (yearRef.current !== year) return;
      if (incoming.year !== year)
        throw new Error("Selecione o ano correspondente ao arquivo.");
      if (
        window.confirm(
          `Substituir o planejamento de ${year} pela cópia selecionada? Exporte o plano atual antes, se quiser preservá-lo.`,
        )
      )
        void save(incoming);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Arquivo inválido.");
    }
  }
  return (
    <section className={styles.root} aria-label={`Metas ${year}`}>
      <div className={styles.topline}>
        <span>
          <LockKeyhole size={15} /> Planejamento pessoal e privado
        </span>
        <div className={styles.yearSelect}>
          <label htmlFor="goal-year">Ano</label>
          <select
            id="goal-year"
            value={year}
            disabled={saving || !!editor}
            onChange={(e) => {
              yearRef.current = Number(e.target.value);
              setYear(yearRef.current);
              setArea("all");
              setStatus("current");
              setSearch("");
            }}
          >
            {Array.from({ length: 74 }, (_, i) => 2027 + i).map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>
      <header className={styles.hero}>
        <div>
          <h2>
            {year} com <em>propósito.</em>
          </h2>
          <p>
            Fé, disciplina e ação. Organize o que deseja construir, sirva com
            excelência e acompanhe cada passo.
          </p>
          <div className={styles.heroVerse}>
            <BookOpen size={18} />
            <span>
              Entregue seus planos ao Senhor e caminhe com diligência.
              <small>Reflexão inspirada em Provérbios 16:3</small>
            </span>
          </div>
        </div>
      </header>
      {!snapshot ? (
        error ? (
          <div className={styles.panel}>
            <p role="alert" className={styles.error}>
              {error}
            </p>
            <Button onClick={() => setLoaded((v) => v + 1)}>
              <RefreshCcw size={16} /> Tentar novamente
            </Button>
          </div>
        ) : (
          <Skeleton />
        )
      ) : (
        plan && (
          <>
            <div
              className={styles.tabs}
              role="group"
              aria-label="Área do planejamento"
            >
              {(
                [
                  ["goals", "Metas", Target],
                  ["reviews", "Revisões", CalendarDays],
                  ["direction", "Direção", Compass],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={tab === id}
                  onClick={() => {
                    setTab(id);
                    setNotice("");
                    setError("");
                  }}
                >
                  <Icon size={17} />
                  {label}
                </button>
              ))}
            </div>
            {notice && (
              <p className={styles.success} role="status">
                <Check size={17} />
                {notice}
              </p>
            )}
            {error && !editor && (
              <p className={styles.error} role="alert">
                {error}{" "}
                <Button
                  disabled={saving}
                  onClick={() => setLoaded((v) => v + 1)}
                >
                  Atualizar
                </Button>
              </p>
            )}
            {tab === "goals" && (
              <>
                <div className={styles.stats}>
                  <div>
                    <span>Em andamento</span>
                    <strong>{counts.active}</strong>
                  </div>
                  <div>
                    <span>Realizadas</span>
                    <strong>
                      <CheckCircle2 size={19} />
                      {counts.done}
                    </strong>
                  </div>
                  <div>
                    <span>Com atraso</span>
                    <strong className={counts.overdue ? styles.overdue : ""}>
                      {counts.overdue}
                    </strong>
                  </div>
                </div>
                {focus.length > 0 && (
                  <section className={styles.panel}>
                    <div className={styles.sectionTitle}>
                      <h3>
                        <Flag size={19} /> Seu próximo foco
                      </h3>
                      <small>Prazo e prioridade</small>
                    </div>
                    {focus.map((g) => (
                      <button
                        className={styles.focusItem}
                        type="button"
                        key={g.id}
                        disabled={saving}
                        onClick={() => open({ kind: "goal", goal: g })}
                      >
                        <div>
                          <strong>{g.title}</strong>
                          <span>{g.nextAction || "Defina a próxima ação"}</span>
                        </div>
                        <span>{fullDate(g.nextOn ?? g.dueOn)}</span>
                      </button>
                    ))}
                  </section>
                )}
                <section>
                  <div className={styles.sectionTitle}>
                    <div>
                      <h3>Minhas metas</h3>
                      <p>Resultados concretos, passo a passo.</p>
                    </div>
                    <Button
                      variant="primary"
                      disabled={saving || goals.length >= 120}
                      onClick={() => open({ kind: "goal" })}
                    >
                      <Plus size={17} /> Nova meta
                    </Button>
                  </div>
                  {goals.length > 0 && (
                    <div className={styles.filters}>
                      <input
                        aria-label="Buscar metas"
                        placeholder="Buscar meta ou objetivo"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                      <select
                        aria-label="Filtrar área"
                        value={area}
                        onChange={(e) => setArea(e.target.value)}
                      >
                        <option value="all">Todas as áreas</option>
                        {areas.map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                      <select
                        aria-label="Filtrar situação"
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                      >
                        <option value="current">Não arquivadas</option>
                        <option value="active">Em andamento</option>
                        <option value="done">Realizadas</option>
                        <option value="overdue">Prazo vencido</option>
                        <option value="paused">Pausadas</option>
                        <option value="archived">Arquivadas</option>
                        <option value="all">Todas</option>
                      </select>
                    </div>
                  )}
                  {!visible.length ? (
                    <div className={styles.empty}>
                      <Target size={32} />
                      <h3>
                        {goals.length
                          ? "Nenhuma meta nessa seleção"
                          : "O primeiro passo começa aqui."}
                      </h3>
                      <p>
                        {goals.length
                          ? "Ajuste os filtros para encontrar suas metas."
                          : "Crie sua primeira meta, defina o resultado desejado e escolha como acompanhar o progresso."}
                      </p>
                      {!goals.length && (
                        <Button
                          variant="primary"
                          onClick={() => open({ kind: "goal" })}
                        >
                          <Plus size={17} /> Criar primeira meta
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className={styles.areaGroups}>
                      {areas
                        .filter((a) => visible.some((g) => g.area === a))
                        .map((a) => (
                          <section className={styles.areaGroup} key={a}>
                            <h4>{a}</h4>
                            <div className={styles.goalGrid}>
                              {visible
                                .filter((g) => g.area === a)
                                .map((g) => (
                                  <GoalCard
                                    key={g.id}
                                    goal={g}
                                    today={today}
                                    year={year}
                                    saving={saving}
                                    hiddenValues={hiddenValues}
                                    onEdit={() =>
                                      open({ kind: "goal", goal: g })
                                    }
                                    onMeasure={() =>
                                      open({ kind: "measurement", goal: g })
                                    }
                                    onToggle={(id) =>
                                      saveGoal({
                                        ...g,
                                        milestones: g.milestones.map((m) =>
                                          m.id === id
                                            ? {
                                                ...m,
                                                completedOn: m.completedOn
                                                  ? null
                                                  : today,
                                              }
                                            : m,
                                        ),
                                      })
                                    }
                                  />
                                ))}
                            </div>
                          </section>
                        ))}
                    </div>
                  )}
                </section>
              </>
            )}
            {tab === "reviews" && (
              <section className={styles.panel}>
                <div className={styles.sectionTitle}>
                  <div>
                    <h3>Revisão semanal</h3>
                    <p>Reconheça os avanços e ajuste seu caminho.</p>
                  </div>
                  <Button
                    variant="primary"
                    disabled={saving || plan.reviews.length >= 54}
                    onClick={() => open({ kind: "review" })}
                  >
                    <Plus size={17} /> Nova revisão
                  </Button>
                </div>
                {!plan.reviews.length ? (
                  <div className={styles.empty}>
                    <CalendarDays size={28} />
                    <h3>Faça uma pausa para refletir.</h3>
                    <p>
                      Registre sua gratidão, os aprendizados e a prioridade da
                      próxima semana.
                    </p>
                  </div>
                ) : (
                  [...plan.reviews]
                    .sort((a, b) => b.week.localeCompare(a.week))
                    .map((r) => (
                      <article className={styles.review} key={r.week}>
                        <div className={styles.row}>
                          <h4>Semana de {fullDate(r.week)}</h4>
                          <Button
                            onClick={() => open({ kind: "review", review: r })}
                            disabled={saving}
                          >
                            Editar
                          </Button>
                        </div>
                        {[
                          ["Gratidão", r.gratitude],
                          ["Aprendizado", r.reflection],
                          ["Próxima prioridade", r.nextPriority],
                          ["Palavra", r.scripture],
                          ["Oração", r.prayer],
                        ]
                          .filter(([, v]) => v)
                          .map(([label, v]) => (
                            <div key={label}>
                              <small>{label}</small>
                              <p>{v}</p>
                            </div>
                          ))}
                      </article>
                    ))
                )}
              </section>
            )}
            {tab === "direction" && (
              <section className={styles.panel}>
                <div className={styles.sectionTitle}>
                  <div>
                    <h3>Direção e propósito</h3>
                    <p>Uma visão para guiar suas escolhas.</p>
                  </div>
                  <Button
                    variant="primary"
                    disabled={saving}
                    onClick={() => open({ kind: "direction" })}
                  >
                    Editar direção
                  </Button>
                </div>
                {[
                  ["Visão para o ano", plan.vision],
                  ["Palavra que orienta o ano", plan.scripture],
                  ["Oração e compromissos pessoais", plan.prayer],
                ].map(([label, v]) => (
                  <div className={styles.directionBlock} key={label}>
                    <h4>{label}</h4>
                    <p>{v || "Ainda não preenchido."}</p>
                  </div>
                ))}
              </section>
            )}
            <div className={styles.backup}>
              <span>
                <Archive size={17} /> Cópia privada do planejamento
              </span>
              <div>
                <Button disabled={saving} onClick={() => downloadPlan(plan)}>
                  <Download size={16} /> Exportar
                </Button>
                <label className={styles.importButton}>
                  Restaurar
                  <input
                    type="file"
                    disabled={saving}
                    accept=".json,application/json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void importFile(file);
                    }}
                  />
                </label>
              </div>
            </div>
            {editor?.kind === "goal" && (
              <GoalEditor
                key={editor.goal?.id ?? "new"}
                goal={editor.goal}
                year={year}
                saving={saving}
                error={error}
                onClose={close}
                onSave={saveGoal}
              />
            )}
            {editor?.kind === "measurement" && (
              <MeasurementEditor
                goal={editor.goal}
                year={year}
                today={today}
                saving={saving}
                error={error}
                onClose={close}
                onSave={saveGoal}
              />
            )}
            {editor?.kind === "direction" && (
              <DirectionEditor
                plan={plan}
                saving={saving}
                error={error}
                onClose={close}
                onSave={(p) => void save(p)}
              />
            )}
            {editor?.kind === "review" && (
              <ReviewEditor
                review={editor.review}
                year={year}
                today={today}
                saving={saving}
                error={error}
                onClose={close}
                onSave={saveReview}
              />
            )}
          </>
        )
      )}
    </section>
  );
}
