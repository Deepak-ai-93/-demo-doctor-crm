import { fail, ok, parseId } from "@/lib/http";
import { convertLead } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    return ok(await convertLead(parseId(id)), 201);
  } catch (e) {
    return fail(e);
  }
}
