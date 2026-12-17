import { fail, ok, parseId, readJson } from "@/lib/http";
import { HttpError } from "@/lib/errors";
import { deletePatient, getPatientDetail, updatePatient } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const detail = await getPatientDetail(parseId(id));
    if (!detail) throw new HttpError(404, "Patient not found");
    return ok(detail);
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await readJson(req);
    return ok(await updatePatient(parseId(id), body));
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    await deletePatient(parseId(id));
    return ok({ id: parseId(id) });
  } catch (e) {
    return fail(e);
  }
}
