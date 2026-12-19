import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pomarFixture } from "./helpers/pomar-fixture.mjs";
import { emptyGoalPlan, planSnapshotSchema } from "../src/lib/domain/goals.ts";
test("plano privado no PostgreSQL 17: versão, repetição, isolamento, guarda e restauração por backup", async () => {
  const { db, owner, other, admin, actor, worker } = await pomarFixture();
  try {
    const sid = crypto.randomUUID();
    await admin();
    await db.query(
      "insert into auth.sessions(id,user_id,created_at) values($1,$2,now()-interval '50 days')",
      [sid, owner],
    );
    async function setActor(uid = owner, session = sid, aal = "aal1") {
      await admin();
      await db.query(
        "select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",
        [
          uid,
          JSON.stringify({
            sub: uid,
            aal,
            session_id: session,
            amr: [
              { method: "password", timestamp: Math.floor(Date.now() / 1000) },
            ],
          }),
        ],
      );
      await db.exec("set role authenticated");
    }
    async function touch() {
      return (await db.query("select pomar_touch_session_v3() r")).rows[0].r;
    }
    async function read(year = 2027) {
      return (await db.query("select pomar_annual_plan($1) r", [year])).rows[0]
        .r;
    }
    async function save(plan, expected = 0, key = crypto.randomUUID()) {
      return (
        await db.query("select pomar_save_annual_plan($1,$2,$3,$4::jsonb) r", [
          plan.year,
          expected,
          key,
          JSON.stringify(plan),
        ])
      ).rows[0].r;
    }
    await setActor();
    await assert.rejects(read(), /POMAR_ACCESS/);
    assert.equal((await touch()).status, "granted");
    assert.equal(await read(), null);
    const plan = {
      ...emptyGoalPlan(),
      vision: "Visão fictícia",
      prayer: "Oração fictícia",
    };
    const key = crypto.randomUUID();
    const first = await save(plan, 0, key);
    assert.deepEqual(planSnapshotSchema.parse(first), { revision: 1, plan });
    assert.deepEqual(await save(plan, 0, key), first);
    await assert.rejects(
      save({ ...plan, vision: "Mudou" }, 0, key),
      /POMAR_KEY_REUSED/,
    );
    await assert.rejects(
      save({ ...plan, vision: "Mudou" }, 0),
      /POMAR_CONFLICT/,
    );
    const next = { ...plan, vision: "Segunda versão" };
    assert.equal((await save(next, 1)).revision, 2);
    assert.deepEqual((await read()).plan, next);
    assert.equal(await read(2028), null);
    await save(emptyGoalPlan(2028));
    assert.equal((await read(2028)).revision, 1);
    await assert.rejects(
      db.query("update pomar_private.annual_plans set document='{}'"),
      /permission denied/,
    );
    await assert.rejects(
      save({ ...plan, goals: null }, 2),
      /POMAR_BAD_COMMAND/,
    );
    const workspace = (
      await db.query("select pomar_workspace_project_updates() r")
    ).rows[0].r;
    assert.ok(!JSON.stringify(workspace).includes("Oração fictícia"));
    await setActor(other);
    assert.equal((await touch()).status, "denied");
    await assert.rejects(read(), /POMAR_ACCESS/);
    await assert.rejects(save(plan), /POMAR_ACCESS/);
    assert.equal(
      (await db.query("select count(*)::int n from pomar_private.annual_plans"))
        .rows[0].n,
      0,
    );
    await worker();
    await assert.rejects(read(), /permission denied/);
    await admin();
    await db.exec("set role anon");
    await assert.rejects(read(), /permission denied/);
    await setActor();
    await db.query("select pomar_lock_session()");
    assert.equal((await touch()).status, "denied");
    await assert.rejects(read(), /POMAR_ACCESS/);
    await admin();
    await db.query("delete from auth.sessions where id=$1", [sid]);
    await setActor();
    assert.equal((await touch()).status, "denied");
    await actor();
    assert.deepEqual((await read()).plan, next);
    // Reversão da política de acesso preserva as metas.
    await admin();
    await db.exec(
      await readFile(
        new URL("../supabase/rollback/sessao_continua.sql", import.meta.url),
        "utf8",
      ),
    );
    assert.equal(
      (
        await db.query(
          "select to_regprocedure('public.pomar_touch_session_v3()') is null ok",
        )
      ).rows[0].ok,
      true,
    );
    const fresh = crypto.randomUUID();
    await db.query("insert into auth.sessions(id,user_id) values($1,$2)", [
      fresh,
      owner,
    ]);
    await setActor(owner, fresh, "aal1");
    assert.equal(
      (await db.query("select pomar_touch_session() r")).rows[0].r,
      "denied",
    );
    await assert.rejects(read(), /POMAR_ACCESS/);
    await actor();
    assert.deepEqual((await read()).plan, next);
  } finally {
    await db.close();
  }
});
