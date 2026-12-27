import { appRouter } from "../api/router";
const procs = (appRouter as unknown as { _def: { procedures: Record<string, { _def: { type: string; inputs: unknown[] } }> } })._def.procedures;
for (const [path, proc] of Object.entries(procs).sort()) {
  if (path === "ping" || path === "health") continue;
  const inputs = proc._def.inputs || [];
  let desc = "";
  if (inputs.length) {
    const s = inputs[inputs.length - 1] as { shape?: Record<string, { _zod?: { def?: { type?: string } } }>; _zod?: { def?: { shape?: () => Record<string, unknown> } } };
    let shape: Record<string, unknown> | undefined = s.shape;
    if (!shape && s._zod?.def?.shape) shape = s._zod.def.shape() as Record<string, unknown>;
    if (shape) {
      const parts: string[] = [];
      for (const [k, field] of Object.entries(shape)) {
        const def = (field as { _zod?: { def?: { type?: string; innerType?: { _zod?: { def?: { type?: string } } } } } })._zod?.def;
        let t = def?.type ?? "?";
        if (t === "optional" || t === "default") {
          t = (def?.innerType?._zod?.def?.type ?? "any") + "?";
        }
        if (k === "orgId" || k === "asMemberId") continue;
        parts.push(`${k}:${t}`);
      }
      desc = parts.join(", ");
    }
  }
  console.log(`${path} [${proc._def.type}] (${desc})`);
}
