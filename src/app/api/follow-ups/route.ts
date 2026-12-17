import { fail, ok, readJson } from "@/lib/http";
import { createFollowUp, listFollowUps } from "@/lib/repo";

export const dynamic = "force-dynamic";

function num(v: string | null): number | null {
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(req: Request) {
  try {
    const sp = new URL(req.url).searchParams;
    return ok(
      await listFollowUps({
        status: sp.get("status") ?? undefined,
        scope: sp.get("scope") ?? undefined,
        assigned_to: num(sp.get("assigned_to")),
        patient_id: num(sp.get("patient_id")),
        lead_id: num(sp.get("lead_id")),
      })
    );
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    return ok(await createFollowUp(body), 201);
  } catch (e) {
    return fail(e);
  }
}
