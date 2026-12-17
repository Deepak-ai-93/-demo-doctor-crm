import { fail, ok, parseId, readJson } from "@/lib/http";
import { HttpError } from "@/lib/errors";
import { deleteLead, getLead, updateLead } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const lead = await getLead(parseId(id));
    if (!lead) throw new HttpError(404, "Lead not found");
    return ok(lead);
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson(req);
    return ok(await updateLead(parseId(id), body));
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    await deleteLead(parseId(id));
    return ok({ id: parseId(id) });
  } catch (e) {
    return fail(e);
  }
}
