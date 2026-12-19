"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Modal } from "../ui";
import {
  GOAL_AREAS,
  goalSchema,
  goalPlanSchema,
  goalValue,
  goalProgressStart,
  reviewWeek,
  type Goal,
  type GoalPlan,
  type Review,
} from "@/lib/domain/goals";
import { newId } from "@/lib/domain/id";
import styles from "./goals.module.css";

export function dateInYear(today: string, year: number) {
  return today < `${year}-01-01`
    ? `${year}-01-01`
    : today > `${year}-12-31`
      ? `${year}-12-31`
      : today;
}
export function GoalField({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
function DateField({
  label,
  value,
  year,
  onChange,
  required = false,
  max,
  min,
}: {
  label: string;
  value: string;
  year: number;
  onChange: (value: string) => void;
  required?: boolean;
  max?: string;
  min?: string;
}) {
  return (
    <GoalField label={label}>
      <input
        type="date"
        required={required}
        value={value}
        min={min ?? `${year}-01-01`}
        max={max ?? `${year}-12-31`}
        onChange={(e) => onChange(e.target.value)}
      />
    </GoalField>
  );
}
function Footer({
  saving,
  onClose,
  label = "Salvar",
}: {
  saving: boolean;
  onClose: () => void;
  label?: string;
}) {
  return (
    <div className={styles.formFooter}>
      <Button onClick={onClose} disabled={saving}>
        Cancelar
      </Button>
      <Button variant="primary" type="submit" disabled={saving}>
        {saving ? "Salvando…" : label}
      </Button>
    </div>
  );
}
function ErrorText({ error }: { error: string }) {
  return (
    error && (
      <p role="alert" className={styles.error}>
        {error}
      </p>
    )
  );
}
type Common = {
  year: number;
  saving: boolean;
  error: string;
  onClose: () => void;
};
function blankGoal(year: number): Goal {
  return {
    id: newId(),
    title: "",
    area: "Grupo Pomar",
    objective: "",
    purpose: "",
    dueOn: `${year}-12-31`,
    priority: "normal",
    status: "active",
    mode: "checklist",
    unit: "",
    baseline: 0,
    target: 1,
    milestones: [{ id: newId(), title: "", completedOn: null }],
    measurements: [],
    nextAction: "",
    nextOn: null,
  };
}
export function GoalEditor({
  goal,
  year,
  saving,
  error,
  onClose,
  onSave,
}: Common & { goal?: Goal; onSave: (goal: Goal) => void }) {
  const [draft, setDraft] = useState<Goal>(() =>
    goal ? structuredClone(goal) : blankGoal(year),
  );
  const [baseline, setBaseline] = useState(String(draft.baseline));
  const [target, setTarget] = useState(String(draft.target));
  const [invalid, setInvalid] = useState("");
  function update<K extends keyof Goal>(key: K, value: Goal[K]) {
    setDraft((old) => ({ ...old, [key]: value }));
    setInvalid("");
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = goalSchema.safeParse({
      ...draft,
      baseline: Number(baseline),
      target: Number(target),
      milestones: draft.milestones.filter(
        (m) => m.title.trim() || m.completedOn,
      ),
    });
    if (!parsed.success) {
      setInvalid(parsed.error.issues[0]?.message ?? "Confira sua meta.");
      return;
    }
    onSave(parsed.data);
  }
  return (
    <Modal
      title={goal ? "Editar meta" : "Nova meta"}
      subtitle={`Planejamento pessoal · ${year}`}
      onClose={onClose}
      wide
    >
      <form className={styles.form} onSubmit={submit}>
        <GoalField label="Meta">
          <input
            required
            maxLength={160}
            value={draft.title}
            onChange={(e) => update("title", e.target.value)}
            placeholder="Ex.: consolidar minha rotina de estudos"
          />
        </GoalField>
        <div className={styles.formGrid}>
          <GoalField label="Área da vida" hint="Selecione ou escreva uma área.">
            <input
              list="goal-areas"
              required
              maxLength={80}
              value={draft.area}
              onChange={(e) => update("area", e.target.value)}
            />
            <datalist id="goal-areas">
              {GOAL_AREAS.map((area) => (
                <option key={area} value={area} />
              ))}
            </datalist>
          </GoalField>
          <GoalField label="Prioridade">
            <select
              value={draft.priority}
              onChange={(e) =>
                update("priority", e.target.value as Goal["priority"])
              }
            >
              <option value="high">Alta</option>
              <option value="normal">Normal</option>
              <option value="low">Baixa</option>
            </select>
          </GoalField>
        </div>
        <GoalField
          label="Objetivo maior"
          hint="O resultado que você deseja construir nesta área."
        >
          <input
            maxLength={500}
            value={draft.objective}
            onChange={(e) => update("objective", e.target.value)}
            placeholder="Ex.: crescer em conhecimento e servir melhor"
          />
        </GoalField>
        <GoalField label="Propósito">
          <textarea
            rows={3}
            maxLength={1500}
            value={draft.purpose}
            onChange={(e) => update("purpose", e.target.value)}
            placeholder="Por que essa meta importa?"
          />
        </GoalField>
        <DateField
          label="Prazo final"
          required
          year={year}
          value={draft.dueOn}
          onChange={(v) => update("dueOn", v)}
        />
        <GoalField
          label="Como medir a realização?"
          hint={
            draft.measurements.length ||
            draft.milestones.some((m) => m.completedOn)
              ? "O formato fica fixo depois do primeiro avanço."
              : undefined
          }
        >
          <select
            disabled={
              !!draft.measurements.length ||
              draft.milestones.some((m) => m.completedOn !== null)
            }
            value={draft.mode}
            onChange={(e) => update("mode", e.target.value as Goal["mode"])}
          >
            <option value="checklist">Etapas concluídas</option>
            <option value="number">Valor ou quantidade</option>
          </select>
        </GoalField>
        {draft.mode === "number" && (
          <div className={styles.measureFields}>
            <GoalField label="Unidade">
              <input
                required
                value={draft.unit}
                maxLength={50}
                placeholder="Ex.: livros, R$, km"
                onChange={(e) => update("unit", e.target.value)}
              />
            </GoalField>
            <div className={styles.formGrid}>
              <GoalField label="Valor inicial">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  required
                  value={baseline}
                  onChange={(e) => setBaseline(e.target.value)}
                />
              </GoalField>
              <GoalField label="Valor desejado">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  required
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </GoalField>
            </div>
          </div>
        )}
        <div className={styles.formSection}>
          <div className={styles.row}>
            <strong>
              {draft.mode === "checklist"
                ? "Marcos da meta"
                : "Marcos auxiliares (opcional)"}
            </strong>
            <Button
              disabled={draft.milestones.length >= 30}
              onClick={() =>
                update("milestones", [
                  ...draft.milestones,
                  { id: newId(), title: "", completedOn: null },
                ])
              }
            >
              <Plus size={16} /> Adicionar
            </Button>
          </div>
          {draft.milestones.map((m, i) => (
            <div className={styles.milestoneInput} key={m.id}>
              <input
                aria-label={`Marco ${i + 1}`}
                maxLength={160}
                value={m.title}
                onChange={(e) =>
                  update(
                    "milestones",
                    draft.milestones.map((x) =>
                      x.id === m.id ? { ...x, title: e.target.value } : x,
                    ),
                  )
                }
                placeholder="Uma entrega concreta"
              />
              <button
                type="button"
                aria-label={`Remover marco ${i + 1}`}
                disabled={!!m.completedOn}
                className={styles.iconButton}
                onClick={() =>
                  update(
                    "milestones",
                    draft.milestones.filter((x) => x.id !== m.id),
                  )
                }
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
        </div>
        <GoalField label="Próxima ação concreta">
          <input
            maxLength={300}
            value={draft.nextAction}
            onChange={(e) => update("nextAction", e.target.value)}
            placeholder="Qual será seu próximo passo?"
          />
        </GoalField>
        <DateField
          label="Quando fazer"
          year={year}
          value={draft.nextOn ?? ""}
          onChange={(v) => update("nextOn", v || null)}
        />
        {goal && (
          <GoalField label="Situação">
            <select
              value={draft.status}
              onChange={(e) =>
                update("status", e.target.value as Goal["status"])
              }
            >
              <option value="active">Ativa</option>
              <option value="paused">Pausada</option>
              <option value="archived">Arquivada</option>
            </select>
          </GoalField>
        )}
        <ErrorText error={invalid || error} />
        <Footer saving={saving} onClose={onClose} label="Salvar meta" />
      </form>
    </Modal>
  );
}
export function MeasurementEditor({
  goal,
  year,
  today,
  saving,
  error,
  onClose,
  onSave,
}: Common & { goal: Goal; today: string; onSave: (goal: Goal) => void }) {
  const [value, setValue] = useState(String(goalValue(goal)));
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [nextAction, setNextAction] = useState(goal.nextAction);
  const [nextOn, setNextOn] = useState(goal.nextOn ?? "");
  const [invalid, setInvalid] = useState("");
  return (
    <Modal title="Registrar avanço" subtitle={goal.title} onClose={onClose}>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = goalSchema.safeParse({
            ...goal,
            measurements: [
              ...goal.measurements,
              { id: newId(), value: Number(value), date, note },
            ],
            nextAction,
            nextOn: nextOn || null,
          });
          if (!parsed.success) {
            setInvalid(parsed.error.issues[0].message);
            return;
          }
          onSave(parsed.data);
        }}
      >
        <GoalField
          label={`Valor total atual (${goal.unit})`}
          hint="Informe o total já realizado, e não apenas a diferença desde a última medição."
        >
          <input
            type="number"
            inputMode="decimal"
            step="any"
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </GoalField>
        <DateField
          label="Data da medição"
          required
          year={year}
          value={date}
          min={goalProgressStart(year)}
          max={today}
          onChange={setDate}
        />
        <GoalField label="O que aconteceu?">
          <textarea
            rows={3}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </GoalField>
        <GoalField label="Próximo passo">
          <input
            maxLength={300}
            value={nextAction}
            onChange={(e) => setNextAction(e.target.value)}
          />
        </GoalField>
        <DateField
          label="Quando fazer"
          year={year}
          value={nextOn}
          onChange={setNextOn}
        />
        <ErrorText error={invalid || error} />
        <Footer saving={saving} onClose={onClose} label="Registrar avanço" />
      </form>
    </Modal>
  );
}
export function DirectionEditor({
  plan,
  saving,
  error,
  onClose,
  onSave,
}: Omit<Common, "year"> & {
  plan: GoalPlan;
  onSave: (plan: GoalPlan) => void;
}) {
  const [draft, setDraft] = useState(plan);
  return (
    <Modal
      title="Direção do ano"
      subtitle={`Seu espaço pessoal · ${plan.year}`}
      onClose={onClose}
    >
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          onSave(goalPlanSchema.parse(draft));
        }}
      >
        <GoalField label="Visão para o ano">
          <textarea
            rows={5}
            maxLength={2000}
            value={draft.vision}
            onChange={(e) => setDraft({ ...draft, vision: e.target.value })}
            placeholder="Que pessoa desejo me tornar? O que quero construir?"
          />
        </GoalField>
        <GoalField label="Palavra que orienta o ano">
          <input
            maxLength={120}
            value={draft.scripture}
            onChange={(e) => setDraft({ ...draft, scripture: e.target.value })}
            placeholder="Ex.: Colossenses 3:23"
          />
        </GoalField>
        <GoalField label="Oração e compromissos pessoais">
          <textarea
            rows={5}
            maxLength={2000}
            value={draft.prayer}
            onChange={(e) => setDraft({ ...draft, prayer: e.target.value })}
            placeholder="Escreva livremente…"
          />
        </GoalField>
        <ErrorText error={error} />
        <Footer saving={saving} onClose={onClose} label="Salvar direção" />
      </form>
    </Modal>
  );
}
export function ReviewEditor({
  review,
  year,
  today,
  saving,
  error,
  onClose,
  onSave,
}: Common & {
  review?: Review;
  today: string;
  onSave: (review: Review) => void;
}) {
  const [draft, setDraft] = useState<Review>(
    review ?? {
      week: reviewWeek(dateInYear(today, year)),
      gratitude: "",
      reflection: "",
      nextPriority: "",
      prayer: "",
      scripture: "",
    },
  );
  return (
    <Modal
      title={review ? "Editar revisão" : "Revisão semanal"}
      subtitle="Reserve um momento para refletir e planejar."
      onClose={onClose}
    >
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ ...draft, week: reviewWeek(draft.week) });
        }}
      >
        {!review && (
          <DateField
            label="Semana de referência"
            required
            year={year}
            value={draft.week}
            onChange={(v) => setDraft({ ...draft, week: v })}
          />
        )}
        <GoalField label="Pelo que sou grato?">
          <textarea
            rows={3}
            maxLength={2000}
            value={draft.gratitude}
            onChange={(e) => setDraft({ ...draft, gratitude: e.target.value })}
          />
        </GoalField>
        <GoalField label="O que avancei, aprendi ou preciso ajustar?">
          <textarea
            rows={4}
            maxLength={2000}
            value={draft.reflection}
            onChange={(e) => setDraft({ ...draft, reflection: e.target.value })}
          />
        </GoalField>
        <GoalField label="Prioridade para a próxima semana">
          <textarea
            required
            rows={3}
            maxLength={500}
            value={draft.nextPriority}
            onChange={(e) =>
              setDraft({ ...draft, nextPriority: e.target.value })
            }
          />
        </GoalField>
        <GoalField label="Referência bíblica">
          <input
            maxLength={120}
            value={draft.scripture}
            onChange={(e) => setDraft({ ...draft, scripture: e.target.value })}
            placeholder="Ex.: Tiago 1:5"
          />
        </GoalField>
        <GoalField label="Oração e reflexão">
          <textarea
            rows={4}
            maxLength={2000}
            value={draft.prayer}
            onChange={(e) => setDraft({ ...draft, prayer: e.target.value })}
          />
        </GoalField>
        <ErrorText error={error} />
        <Footer saving={saving} onClose={onClose} label="Salvar revisão" />
      </form>
    </Modal>
  );
}
