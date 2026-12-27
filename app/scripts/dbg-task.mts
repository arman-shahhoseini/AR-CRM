import { appRouter } from "../api/router";
const anon = appRouter.createCaller({ req: new Request("http://localhost:3000"), resHeaders: new Headers(), user: undefined });
const tasks = await anon.crm.listTasks({ orgId: 1, status: "todo" });
const t = (tasks as { id: number }[])[0];
console.log("task id", t?.id);
try {
  const r = await anon.crm.completeTask({ orgId: 1, taskId: t.id });
  console.log("OK", JSON.stringify(r).slice(0, 300));
} catch (e) {
  console.error("STACK:", (e as Error).stack);
}
process.exit(0);
