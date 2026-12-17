import { fail, ok, parseId, readJson } from "@/lib/http";
import { deleteFollowUp, updateFollowUp } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson(req);
    return ok(await updateFollowUp(parseId(id), body));
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    await deleteFollowUp(parseId(id));
    return ok({ id: parseId(id) });
  } catch (e) {
    return fail(e);
  }
}
