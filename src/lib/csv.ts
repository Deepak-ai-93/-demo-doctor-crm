export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows
    .map((r) => r.map((c) => c.trim()))
    .filter((r) => r.some((c) => c.length > 0));
}

export function normalizePhone(phone: string) {
  return phone.replace(/[^\d]/g, "");
}

export const SAMPLE_CSV = `name,phone,whatsapp,email,department,source,status,notes
Aarav Kapoor,9811122233,9811122233,aarav.kapoor@example.com,Dental,Meta Lead Ads,new,Filled Meta lead form for dental cleaning
Isha Malhotra,9822233344,9822233344,isha.malhotra@example.com,Dermatology,Google Ads,contacted,Asked about acne treatment
Vikrant Chauhan,9833344455,9833344455,vikrant.chauhan@example.com,Orthopaedics,Camp,new,Knee pain after cricket match
Nandini Rao,9844455566,9844455566,nandini.rao@example.com,Physiotherapy,WhatsApp,qualified,Wants physiotherapy consultation
`;
