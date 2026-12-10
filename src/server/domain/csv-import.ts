/**
 * Pure CSV import parse + preview plan (no I/O).
 * German export: Titel, Beschreibung, Betrag, Kategorie, Datum, Wer, Account, Geteilt
 */

export const REQUIRED_HEADERS = [
  "Titel",
  "Beschreibung",
  "Betrag",
  "Kategorie",
  "Datum",
  "Wer",
  "Account",
  "Geteilt",
] as const;

export type CsvDelimiter = "," | ";";

export type RowStatus =
  | "create_transaction"
  | "create_transfer"
  | "skipped"
  | "failed"
  | "created";

export type CsvImportRowResult = {
  lineNumber: number;
  status: RowStatus;
  message: string;
  title?: string;
  amountMinor?: string;
  pairedLineNumber?: number;
  householdTagged?: boolean;
};

export type CsvImportReport = {
  delimiter: CsvDelimiter;
  createdCount: number;
  skippedCount: number;
  failedCount: number;
  accountsToCreate: string[];
  categoriesToCreate: { name: string; kind: "income" | "expense" }[];
  rows: CsvImportRowResult[];
};

/** Internal row after parse, before plan classification. */
export type ParsedCsvRow = {
  lineNumber: number;
  title: string;
  description: string | null;
  signedMinor: bigint;
  categoryName: string;
  effectiveAt: Date;
  who: string;
  accountName: string;
  shared: boolean;
};

export type PlannedAction =
  | {
      kind: "create_transaction";
      row: ParsedCsvRow;
      type: "income" | "expense";
      householdTagged: boolean;
    }
  | {
      kind: "create_transfer";
      outflow: ParsedCsvRow;
      inflow: ParsedCsvRow;
      amountMinor: bigint;
    }
  | { kind: "skip"; row: ParsedCsvRow; message: string }
  | { kind: "fail"; lineNumber: number; title?: string; message: string };

export type ImportPlan = {
  delimiter: CsvDelimiter;
  actions: PlannedAction[];
  accountsToCreate: string[];
  categoriesToCreate: { name: string; kind: "income" | "expense" }[];
  report: CsvImportReport;
};

const MAX_ROWS = 5000;

export function importerIdentity(
  displayName: string | null | undefined,
  email: string | null | undefined,
): string | null {
  const name = displayName?.trim();
  if (name) return name;
  const mail = email?.trim();
  if (mail) return mail;
  return null;
}

export function identitiesMatch(who: string, identity: string): boolean {
  return who.trim().toLowerCase() === identity.trim().toLowerCase();
}

/** Detect `,` or `;` by which delimiter yields all required headers. */
export function detectDelimiter(text: string): CsvDelimiter {
  const firstLine = text.replace(/^\uFEFF/, "").split(/\r?\n/).find((l) => l.trim()) ?? "";
  for (const d of [",", ";"] as const) {
    const cells = splitCsvLine(firstLine, d).map(normalizeHeader);
    if (REQUIRED_HEADERS.every((h) => cells.includes(h))) {
      return d;
    }
  }
  throw new Error(
    "CSV header must include Titel, Beschreibung, Betrag, Kategorie, Datum, Wer, Account, Geteilt (comma or semicolon delimited)",
  );
}

export function normalizeHeader(h: string): string {
  return h.trim();
}

export function splitCsvLine(line: string, delimiter: CsvDelimiter): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && c === delimiter) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

/**
 * Parse German euro amount e.g. "  2.800,00 € " / "- 90,87 € " → signed minor units.
 */
export function parseGermanBetragToSignedMinor(raw: string): bigint {
  let s = raw.trim().replace(/\u00a0/g, " ");
  s = s.replace(/€/gi, "").replace(/\s+/g, "");
  if (!s) {
    throw new Error("Betrag is empty");
  }
  let neg = false;
  if (s.startsWith("-")) {
    neg = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  if (!s.includes(",")) {
    throw new Error("Betrag must use German decimal comma");
  }
  const [wholeRaw, fracRaw] = s.split(",");
  if (fracRaw === undefined || s.split(",").length !== 2) {
    throw new Error("Betrag format invalid");
  }
  const whole = (wholeRaw ?? "").replace(/\./g, "");
  if (!/^\d+$/.test(whole) || !/^\d{1,2}$/.test(fracRaw)) {
    throw new Error("Betrag format invalid");
  }
  const frac = fracRaw.padEnd(2, "0").slice(0, 2);
  const minor = BigInt(whole) * 100n + BigInt(frac);
  if (minor === 0n) {
    throw new Error("Betrag must not be zero");
  }
  return neg ? -minor : minor;
}

/** DD.MM.YYYY → UTC midnight that calendar day. */
export function parseGermanDate(raw: string): Date {
  const s = raw.trim();
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s);
  if (!m) {
    throw new Error("Datum must be DD.MM.YYYY");
  }
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const dt = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new Error("Datum is not a valid calendar day");
  }
  return dt;
}

function parseShared(raw: string): boolean {
  const v = raw.trim().toUpperCase();
  if (v === "TRUE" || v === "1" || v === "YES" || v === "JA") return true;
  if (v === "FALSE" || v === "0" || v === "NO" || v === "NEIN" || v === "") {
    return false;
  }
  throw new Error("Geteilt must be TRUE or FALSE");
}

export function parseCsvRows(text: string): {
  delimiter: CsvDelimiter;
  rows: ParsedCsvRow[];
  parseFails: PlannedAction[];
} {
  const delimiter = detectDelimiter(text);
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error("CSV has no data rows");
  }
  if (lines.length - 1 > MAX_ROWS) {
    throw new Error(`CSV exceeds maximum of ${MAX_ROWS} data rows`);
  }

  const headerCells = splitCsvLine(lines[0]!, delimiter).map(normalizeHeader);
  const idx = (name: string) => {
    const i = headerCells.indexOf(name);
    if (i < 0) throw new Error(`Missing column ${name}`);
    return i;
  };
  const col = {
    title: idx("Titel"),
    description: idx("Beschreibung"),
    amount: idx("Betrag"),
    category: idx("Kategorie"),
    date: idx("Datum"),
    who: idx("Wer"),
    account: idx("Account"),
    shared: idx("Geteilt"),
  };

  const rows: ParsedCsvRow[] = [];
  const parseFails: PlannedAction[] = [];

  for (let li = 1; li < lines.length; li++) {
    const lineNumber = li + 1;
    const cells = splitCsvLine(lines[li]!, delimiter);
    const get = (i: number) => (cells[i] ?? "").trim();
    const title = get(col.title);
    try {
      if (!title) {
        throw new Error("Titel is required");
      }
      const descriptionRaw = get(col.description);
      const signedMinor = parseGermanBetragToSignedMinor(get(col.amount));
      const categoryName = get(col.category);
      if (!categoryName) {
        throw new Error("Kategorie is required");
      }
      const accountName = get(col.account);
      if (!accountName) {
        throw new Error("Account is required");
      }
      const who = get(col.who);
      if (!who) {
        throw new Error("Wer is required");
      }
      rows.push({
        lineNumber,
        title,
        description: descriptionRaw ? descriptionRaw : null,
        signedMinor,
        categoryName,
        effectiveAt: parseGermanDate(get(col.date)),
        who,
        accountName,
        shared: parseShared(get(col.shared)),
      });
    } catch (e) {
      parseFails.push({
        kind: "fail",
        lineNumber,
        title: title || undefined,
        message: e instanceof Error ? e.message : "Invalid row",
      });
    }
  }

  return { delimiter, rows, parseFails };
}

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function buildImportPlan(
  text: string,
  options: {
    identity: string | null;
    householdId?: string | null;
    /** Existing account names (lower) for projection; empty = assume none */
    existingAccountNames?: Set<string>;
    /** Existing categories as "name\\0kind" lower */
    existingCategoryKeys?: Set<string>;
  },
): ImportPlan {
  if (!options.identity) {
    throw new Error(
      "Set a display name or email on your profile before importing (needed to match Wer)",
    );
  }

  const { delimiter, rows, parseFails } = parseCsvRows(text);
  const actions: PlannedAction[] = [...parseFails];
  const eligible: ParsedCsvRow[] = [];

  for (const row of rows) {
    if (!identitiesMatch(row.who, options.identity)) {
      actions.push({
        kind: "skip",
        row,
        message: `Wer "${row.who}" does not match importer`,
      });
      continue;
    }
    eligible.push(row);
  }

  const used = new Set<number>();
  const byKey = new Map<string, ParsedCsvRow[]>();
  for (const row of eligible) {
    const abs = row.signedMinor < 0n ? -row.signedMinor : row.signedMinor;
    const key = `${row.title.toLowerCase()}|${dateKey(row.effectiveAt)}|${abs.toString()}`;
    const list = byKey.get(key) ?? [];
    list.push(row);
    byKey.set(key, list);
  }

  for (const group of byKey.values()) {
    const negatives = group.filter((r) => r.signedMinor < 0n && !used.has(r.lineNumber));
    const positives = group.filter((r) => r.signedMinor > 0n && !used.has(r.lineNumber));
    while (negatives.length && positives.length) {
      const outflow = negatives[0]!;
      const candidates = positives
        .map((p, idx) => ({ p, idx }))
        .filter(
          ({ p }) =>
            p.accountName.trim().toLowerCase() !==
            outflow.accountName.trim().toLowerCase(),
        );
      if (candidates.length === 0) {
        break;
      }
      if (candidates.length > 1) {
        // Ambiguous: multiple opposite-sign rows on distinct accounts — do not guess.
        for (const row of [...negatives, ...positives]) {
          if (used.has(row.lineNumber)) continue;
          used.add(row.lineNumber);
          actions.push({
            kind: "fail",
            lineNumber: row.lineNumber,
            title: row.title,
            message:
              "Ambiguous transfer pair; edit the CSV or import rows separately",
          });
        }
        negatives.length = 0;
        positives.length = 0;
        break;
      }
      negatives.shift();
      const { p: inflow, idx: inflowIdx } = candidates[0]!;
      positives.splice(inflowIdx, 1);
      used.add(outflow.lineNumber);
      used.add(inflow.lineNumber);
      const amountMinor =
        outflow.signedMinor < 0n ? -outflow.signedMinor : outflow.signedMinor;
      actions.push({
        kind: "create_transfer",
        outflow,
        inflow,
        amountMinor,
      });
    }
  }

  for (const row of eligible) {
    if (used.has(row.lineNumber)) continue;
    const type = row.signedMinor > 0n ? "income" : "expense";
    if (row.shared) {
      if (!options.householdId) {
        actions.push({
          kind: "fail",
          lineNumber: row.lineNumber,
          title: row.title,
          message: "Geteilt=TRUE requires a household selection",
        });
        continue;
      }
      actions.push({
        kind: "create_transaction",
        row,
        type,
        householdTagged: true,
      });
    } else {
      actions.push({
        kind: "create_transaction",
        row,
        type,
        householdTagged: false,
      });
    }
  }

  const existingAccounts = options.existingAccountNames ?? new Set<string>();
  const existingCats = options.existingCategoryKeys ?? new Set<string>();
  const accountsNeeded = new Set<string>();
  const categoriesNeeded = new Map<string, { name: string; kind: "income" | "expense" }>();

  for (const a of actions) {
    if (a.kind === "create_transaction") {
      accountsNeeded.add(a.row.accountName);
      const ck = `${a.row.categoryName.trim().toLowerCase()}\0${a.type}`;
      categoriesNeeded.set(ck, { name: a.row.categoryName, kind: a.type });
    } else if (a.kind === "create_transfer") {
      accountsNeeded.add(a.outflow.accountName);
      accountsNeeded.add(a.inflow.accountName);
    }
  }

  const accountsToCreate = [...accountsNeeded].filter(
    (n) => !existingAccounts.has(n.trim().toLowerCase()),
  );
  const categoriesToCreate: { name: string; kind: "income" | "expense" }[] = [];
  for (const [key, meta] of categoriesNeeded) {
    if (!existingCats.has(key)) {
      categoriesToCreate.push(meta);
    }
  }

  const report = planToReport(delimiter, actions, accountsToCreate, categoriesToCreate);
  return {
    delimiter,
    actions,
    accountsToCreate,
    categoriesToCreate,
    report,
  };
}

export function planToReport(
  delimiter: CsvDelimiter,
  actions: PlannedAction[],
  accountsToCreate: string[],
  categoriesToCreate: { name: string; kind: "income" | "expense" }[],
): CsvImportReport {
  const rows: CsvImportRowResult[] = [];
  let createdCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const a of actions) {
    if (a.kind === "create_transaction") {
      createdCount++;
      rows.push({
        lineNumber: a.row.lineNumber,
        status: "create_transaction",
        message: a.householdTagged
          ? "Will create household-tagged transaction"
          : "Will create transaction",
        title: a.row.title,
        amountMinor: a.row.signedMinor.toString(),
        householdTagged: a.householdTagged,
      });
    } else if (a.kind === "create_transfer") {
      createdCount++;
      rows.push({
        lineNumber: a.outflow.lineNumber,
        status: "create_transfer",
        message: `Will create transfer with line ${a.inflow.lineNumber}`,
        title: a.outflow.title,
        amountMinor: (-a.amountMinor).toString(),
        pairedLineNumber: a.inflow.lineNumber,
        householdTagged: false,
      });
      rows.push({
        lineNumber: a.inflow.lineNumber,
        status: "create_transfer",
        message: `Paired with line ${a.outflow.lineNumber}`,
        title: a.inflow.title,
        amountMinor: a.amountMinor.toString(),
        pairedLineNumber: a.outflow.lineNumber,
        householdTagged: false,
      });
    } else if (a.kind === "skip") {
      skippedCount++;
      rows.push({
        lineNumber: a.row.lineNumber,
        status: "skipped",
        message: a.message,
        title: a.row.title,
      });
    } else {
      failedCount++;
      rows.push({
        lineNumber: a.lineNumber,
        status: "failed",
        message: a.message,
        title: a.title,
      });
    }
  }

  rows.sort((x, y) => x.lineNumber - y.lineNumber);

  return {
    delimiter,
    createdCount,
    skippedCount,
    failedCount,
    accountsToCreate,
    categoriesToCreate,
    rows,
  };
}

export { MAX_ROWS };
