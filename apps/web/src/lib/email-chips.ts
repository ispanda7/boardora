import { parseEmails } from "./workspace";

export type EmailChip = {
  value: string;
  error?: "invalid" | "duplicate" | "member";
};

/** Parse paste/comma/Enter chip input into chips with validation. */
export function parseEmailChips(raw: string, existingMembers: string[] = []): EmailChip[] {
  const memberSet = new Set(existingMembers.map((e) => e.toLowerCase()));
  const parsed = parseEmails(raw);
  const chips: EmailChip[] = [];
  for (const e of parsed.valid) {
    chips.push({ value: e, error: memberSet.has(e) ? "member" : undefined });
  }
  for (const e of parsed.duplicates) {
    if (!chips.some((c) => c.value === e)) chips.push({ value: e, error: "duplicate" });
  }
  for (const e of parsed.invalid) {
    chips.push({ value: e, error: "invalid" });
  }
  return chips;
}

/** Append tokens from a keystroke (comma/Enter) or paste. */
export function appendChipInput(
  current: EmailChip[],
  incoming: string,
  existingMembers: string[] = [],
): EmailChip[] {
  const next = parseEmailChips(incoming, existingMembers);
  const seen = new Set(current.map((c) => c.value.toLowerCase()));
  const out = [...current];
  for (const c of next) {
    const key = c.value.toLowerCase();
    if (seen.has(key) && !c.error) {
      out.push({ ...c, error: "duplicate" });
    } else {
      seen.add(key);
      out.push(c);
    }
  }
  return out;
}

export function chipsHaveErrors(chips: EmailChip[]): boolean {
  return chips.some((c) => !!c.error);
}

export function validChipEmails(chips: EmailChip[]): string[] {
  return chips.filter((c) => !c.error).map((c) => c.value);
}
