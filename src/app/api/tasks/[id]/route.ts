import { fail, ok, parseId, readJson } from "@/lib/http";
import { deleteTask, updateTask } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson(req);
    return ok(await updateTask(parseId(id), body));
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    await deleteTask(parseId(id));
    return ok({ id: parseId(id) });
  } catch (e) {
    return fail(e);
  }
}
