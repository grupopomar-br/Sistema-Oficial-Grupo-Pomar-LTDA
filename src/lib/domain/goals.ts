import { z } from "zod";

export const PLAN_YEAR = 2027;
export const GOAL_AREAS = [
  "Fé e serviço",
  "Família",
  "Grupo Pomar",
  "Finanças",
  "Saúde",
  "Estudos",
  "Pessoal",
];
export const goalYearSchema = z.number().int().min(2027).max(2100);
const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => text(max).min(1);
const number = z.number().finite().min(-1_000_000_000).max(1_000_000_000);
const milestoneSchema = z.strictObject({
  id: z.uuid(),
  title: required(160),
  completedOn: z.iso.date().nullable(),
});
const measurementSchema = z.strictObject({
  id: z.uuid(),
  date: z.iso.date(),
  value: number,
  note: text(1000),
});
export const goalSchema = z
  .strictObject({
    id: z.uuid(),
    title: required(160),
    area: required(80),
    objective: text(500),
    purpose: text(1500),
    dueOn: z.iso.date(),
    priority: z.enum(["high", "normal", "low"]),
    status: z.enum(["active", "paused", "archived"]),
    mode: z.enum(["number", "checklist"]),
    unit: text(50),
    baseline: number,
    target: number,
    milestones: z.array(milestoneSchema).max(30),
    measurements: z.array(measurementSchema).max(200),
    nextAction: text(300),
    nextOn: z.iso.date().nullable(),
  })
  .superRefine((goal, ctx) => {
    if (goal.mode === "number" && (!goal.unit || goal.baseline === goal.target))
      ctx.addIssue({
        code: "custom",
        message: "Defina uma unidade e valores inicial e final diferentes.",
        path: ["target"],
      });
    if (
      goal.mode === "checklist" &&
      (!goal.milestones.length || goal.measurements.length)
    )
      ctx.addIssue({
        code: "custom",
        message: "Adicione pelo menos uma etapa para esta meta.",
        path: ["milestones"],
      });
    if (
      new Set(goal.milestones.map((m) => m.id)).size !==
        goal.milestones.length ||
      new Set(goal.measurements.map((m) => m.id)).size !==
        goal.measurements.length
    )
      ctx.addIssue({
        code: "custom",
        message: "Há registros repetidos nesta meta.",
      });
  });
const reviewSchema = z.strictObject({
  week: z.iso.date(),
  gratitude: text(2000),
  reflection: text(2000),
  nextPriority: required(500),
  prayer: text(2000),
  scripture: text(120),
});
export const goalPlanSchema = z
  .strictObject({
    schema: z.literal(1),
    year: goalYearSchema,
    vision: text(2000),
    scripture: text(120),
    prayer: text(2000),
    goals: z.array(goalSchema).max(120),
    reviews: z.array(reviewSchema).max(54),
  })
  .superRefine((plan, ctx) => {
    const belongs = (date: string) => date.startsWith(`${plan.year}-`);
    if (
      new Set(plan.goals.map((g) => g.id)).size !== plan.goals.length ||
      new Set(plan.reviews.map((r) => r.week)).size !== plan.reviews.length
    )
      ctx.addIssue({
        code: "custom",
        message: "Há metas ou semanas repetidas.",
      });
    const start = goalProgressStart(plan.year);
    for (const goal of plan.goals) {
      if (
        !belongs(goal.dueOn) ||
        (goal.nextOn && !belongs(goal.nextOn)) ||
        goal.measurements.some((m) => m.date < start) ||
        goal.milestones.some((m) => m.completedOn && m.completedOn < start)
      )
        ctx.addIssue({
          code: "custom",
          message: `Confira os prazos de ${plan.year} e as datas de execução (a partir de dezembro do ano anterior).`,
          path: ["goals"],
        });
    }
    if (
      plan.reviews.some(
        (r) => !belongs(r.week) || reviewWeek(r.week) !== r.week,
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "Confira as semanas do planejamento.",
        path: ["reviews"],
      });
  });
export type Goal = z.infer<typeof goalSchema>;
export type GoalPlan = z.infer<typeof goalPlanSchema>;
export type Review = z.infer<typeof reviewSchema>;
export const planSnapshotSchema = z.strictObject({
  revision: z.number().int().min(0),
  plan: goalPlanSchema,
});
export type PlanSnapshot = z.infer<typeof planSnapshotSchema>;
export const planSaveSchema = z.strictObject({
  expectedRevision: z.number().int().min(0).max(2147483646),
  commandId: z.uuid(),
  plan: goalPlanSchema,
});
export const PLAN_MAX_BYTES = 512 * 1024;
export function emptyGoalPlan(year = PLAN_YEAR): GoalPlan {
  return {
    schema: 1,
    year,
    vision: "",
    scripture: "",
    prayer: "",
    goals: [],
    reviews: [],
  };
}
export function goalProgressStart(year: number) {
  return `${year - 1}-12-01`;
}
export function progressDatesValid(plan: GoalPlan, today: string) {
  return plan.goals.every(
    (goal) =>
      goal.measurements.every((m) => m.date <= today) &&
      goal.milestones.every((m) => !m.completedOn || m.completedOn <= today),
  );
}
export function reviewWeek(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(d.valueOf())) return "";
  const year = date.slice(0, 4);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const monday = d.toISOString().slice(0, 10);
  return monday < `${year}-01-01` ? `${year}-01-01` : monday;
}
export function goalValue(goal: Goal) {
  // Date controls chronological value; for same-day updates, the last entry wins.
  return (
    goal.measurements.reduce<Goal["measurements"][number] | undefined>(
      (latest, item) => (!latest || item.date >= latest.date ? item : latest),
      undefined,
    )?.value ?? goal.baseline
  );
}
export function goalProgress(goal: Goal) {
  const fraction =
    goal.mode === "number"
      ? (goalValue(goal) - goal.baseline) / (goal.target - goal.baseline)
      : goal.milestones.filter((m) => m.completedOn).length /
        goal.milestones.length;
  return fraction >= 1
    ? 100
    : Math.max(
        0,
        Math.min(
          99,
          Math.floor((Number.isFinite(fraction) ? fraction : 0) * 100),
        ),
      );
}
export function goalState(goal: Goal, today: string) {
  if (goal.status !== "active") return goal.status;
  if (goalProgress(goal) === 100) return "done";
  return goal.dueOn < today ? "overdue" : "active";
}
export function focusGoals(goals: Goal[], today: string) {
  const rank = { high: 0, normal: 1, low: 2 };
  return goals
    .filter((g) => g.status === "active" && goalProgress(g) < 100)
    .sort((a, b) => {
      const dateA = a.nextOn && a.nextOn < a.dueOn ? a.nextOn : a.dueOn;
      const dateB = b.nextOn && b.nextOn < b.dueOn ? b.nextOn : b.dueOn;
      return (
        Number(dateB <= today) - Number(dateA <= today) ||
        rank[a.priority] - rank[b.priority] ||
        dateA.localeCompare(dateB) ||
        a.title.localeCompare(b.title)
      );
    });
}
