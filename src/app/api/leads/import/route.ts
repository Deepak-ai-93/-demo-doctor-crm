import { fail, ok } from "@/lib/http";
import { HttpError } from "@/lib/errors";
import { importLeads } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    let csv = "";
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (file && typeof file === "object" && "text" in file) {
        csv = await (file as File).text();
      } else {
        csv = String(form.get("csv") ?? "");
      }
    } else if (contentType.includes("application/json")) {
      const body = (await req.json().catch(() => ({}))) as { csv?: unknown };
      csv = typeof body.csv === "string" ? body.csv : "";
    } else {
      csv = await req.text();
    }
    if (!csv.trim()) throw new HttpError(400, "Upload a CSV file to import leads");
    return ok(await importLeads(csv));
  } catch (e) {
    return fail(e);
  }
}
