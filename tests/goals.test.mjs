import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyGoalPlan,
  goalPlanSchema,
  goalProgress,
  goalState,
  goalValue,
  focusGoals,
  reviewWeek,
  progressDatesValid,
} from "../src/lib/domain/goals.ts";
const id = () => crypto.randomUUID();
const goal = (extra = {}) => ({
  id: id(),
  title: "Meta fictícia",
  area: "Estudos",
  objective: "Aprender",
  purpose: "",
  dueOn: "2027-12-31",
  priority: "normal",
  status: "active",
  mode: "number",
  unit: "livros",
  baseline: 2,
  target: 12,
  milestones: [],
  measurements: [],
  nextAction: "Ler",
  nextOn: null,
  ...extra,
});
const measurement = (value, date) => ({ id: id(), date, value, note: "" });
test("metas quantitativas medem avanço real, inclusive redução e registros retroativos", () => {
  const g = goal({
    measurements: [measurement(6, "2027-02-10"), measurement(3, "2027-01-10")],
  });
  assert.equal(goalValue(g), 6);
  assert.equal(goalProgress(g), 40);
  g.measurements.push(measurement(12, "2027-02-10"));
  assert.equal(goalProgress(g), 100);
  assert.equal(goalState(g, "2027-03-01"), "done");
  const lower = goal({
    baseline: 100,
    target: 50,
    measurements: [measurement(75, "2027-02-10")],
  });
  assert.equal(goalProgress(lower), 50);
  assert.equal(
    goalProgress(
      goal({
        target: 100,
        baseline: 0,
        measurements: [measurement(99.9999999999, "2027-02-10")],
      }),
    ),
    99,
  );
  assert.equal(
    goalProgress(goal({ measurements: [measurement(-20, "2027-02-10")] })),
    0,
  );
});
test("marcos, foco e validação do ano não aceitam duplicidade ou datas fora do plano", () => {
  const g = goal({
    mode: "checklist",
    milestones: [
      { id: id(), title: "Etapa 1", completedOn: "2027-01-01" },
      { id: id(), title: "Etapa 2", completedOn: null },
    ],
    dueOn: "2027-02-01",
  });
  assert.equal(goalProgress(g), 50);
  assert.equal(goalState(g, "2027-02-02"), "overdue");
  const next = goal({ priority: "high", nextOn: "2027-02-01" });
  const archived = goal({ status: "archived", priority: "high" });
  assert.deepEqual(
    focusGoals([archived, g, next], "2027-02-02").map((x) => x.id),
    [next.id, g.id],
  );
  const plan = { ...emptyGoalPlan(), goals: [g, next] };
  assert.equal(goalPlanSchema.safeParse(plan).success, true);
  assert.equal(
    goalPlanSchema.safeParse({ ...plan, goals: [g, g] }).success,
    false,
  );
  assert.equal(
    goalPlanSchema.safeParse({
      ...plan,
      goals: [{ ...g, dueOn: "2028-01-01" }],
    }).success,
    false,
  );
  assert.equal(
    goalPlanSchema.safeParse({ ...plan, goals: [{ ...g, milestones: [] }] })
      .success,
    false,
  );
  assert.equal(
    goalPlanSchema.safeParse({
      ...plan,
      goals: [goal({ baseline: 5, target: 5 })],
    }).success,
    false,
  );
  assert.equal(reviewWeek("2027-01-02"), "2027-01-01");
  assert.equal(reviewWeek("2027-01-10"), "2027-01-04");
  const review = {
    week: "2027-01-04",
    gratitude: "",
    reflection: "",
    nextPriority: "Estudar",
    prayer: "",
    scripture: "",
  };
  assert.equal(
    goalPlanSchema.safeParse({ ...plan, reviews: [review] }).success,
    true,
  );
  assert.equal(
    goalPlanSchema.safeParse({ ...plan, reviews: [review, review] }).success,
    false,
  );
  assert.equal(
    goalPlanSchema.safeParse({
      ...plan,
      reviews: [{ ...review, week: "2027-02-31" }],
    }).success,
    false,
  );
});

test("registra preparação em dezembro, execução tardia e não antecipa resultados", () => {
  const plan = {
    ...emptyGoalPlan(),
    goals: [
      goal({
        measurements: [
          measurement(3, "2026-12-18"),
          measurement(12, "2028-01-10"),
        ],
      }),
    ],
  };
  assert.equal(goalPlanSchema.safeParse(plan).success, true);
  assert.equal(progressDatesValid(plan, "2027-12-31"), false);
  assert.equal(progressDatesValid(plan, "2028-01-10"), true);
  plan.goals[0].measurements[0].date = "2026-11-30";
  assert.equal(goalPlanSchema.safeParse(plan).success, false);
});
