import { z } from "zod";
import {
  authorizedOwner,
  requireOrigin,
  AccessError,
} from "@/lib/server/access";
import { boundedJson, errorResponse, json } from "@/lib/server/http";
import { databaseFailure } from "@/lib/server/workspace";
import {
  goalYearSchema,
  planSnapshotSchema,
  planSaveSchema,
  emptyGoalPlan,
  PLAN_MAX_BYTES,
  progressDatesValid,
} from "@/lib/domain/goals";

import { todayDate } from "@/lib/domain/dates";

function failure(error: { code?: string; message?: string }) {
  if (error.code === "PGRST202")
    return new AccessError(
      "A área de metas aguarda a migração de ativação no Supabase.",
      503,
    );
  return databaseFailure(error);
}
function snapshot(data: unknown, year: number) {
  if (data === null) return { revision: 0, plan: emptyGoalPlan(year) };
  const parsed = planSnapshotSchema.safeParse(data);
  if (!parsed.success || parsed.data.plan.year !== year)
    throw new AccessError(
      "Não foi possível conferir o plano salvo. Seus dados foram preservados.",
      503,
    );
  return parsed.data;
}
export async function GET(request: Request) {
  try {
    const { supabase } = await authorizedOwner(false);
    const year = goalYearSchema.parse(
      z.coerce.number().parse(new URL(request.url).searchParams.get("year")),
    );
    const result = await supabase.rpc("pomar_annual_plan", { p_year: year });
    if (result.error) throw failure(result.error);
    return json(snapshot(result.data, year));
  } catch (error) {
    return errorResponse(error);
  }
}
export async function POST(request: Request) {
  try {
    const { supabase, config } = await authorizedOwner(false);
    requireOrigin(request, config.appUrl);
    const input = planSaveSchema.parse(
      await boundedJson(request, PLAN_MAX_BYTES),
    );
    if (!progressDatesValid(input.plan, todayDate()))
      throw new AccessError(
        "As datas de execução não podem estar no futuro.",
        400,
      );
    const result = await supabase.rpc("pomar_save_annual_plan", {
      p_year: input.plan.year,
      p_expected: input.expectedRevision,
      p_command: input.commandId,
      p_document: input.plan,
    });
    if (result.error) throw failure(result.error);
    return json(snapshot(result.data, input.plan.year));
  } catch (error) {
    return errorResponse(error);
  }
}
