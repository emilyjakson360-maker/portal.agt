import { parseProfitLossRecords, type ProfitLossRecord } from "./profit-loss";

const CACHE_PREFIX = "ain-profit-loss-session-cache:v1";

export interface ProfitLossSessionCache {
  records: ProfitLossRecord[];
  cachedAt: string;
}

function getStorage(storage?: Storage): Storage {
  const availableStorage = storage ?? globalThis.sessionStorage;
  if (!availableStorage) throw new Error("Session storage is unavailable in this browser.");
  return availableStorage;
}

export function profitLossSessionCacheKey(userId: string): string {
  return `${CACHE_PREFIX}:${encodeURIComponent(userId)}`;
}

export function readProfitLossSessionCache(
  userId: string,
  storage?: Storage,
): ProfitLossSessionCache | null {
  const raw = getStorage(storage).getItem(profitLossSessionCacheKey(userId));
  if (raw === null) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("The cached financial records are unreadable.");
  }
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    !("version" in value) ||
    value.version !== 1 ||
    !("cachedAt" in value) ||
    typeof value.cachedAt !== "string" ||
    !Number.isFinite(Date.parse(value.cachedAt)) ||
    !("records" in value)
  ) {
    throw new Error("The cached financial records have an unsupported format.");
  }

  try {
    return { records: parseProfitLossRecords(value.records), cachedAt: value.cachedAt };
  } catch {
    throw new Error("The cached financial records failed validation.");
  }
}

export function writeProfitLossSessionCache(
  userId: string,
  records: readonly ProfitLossRecord[],
  storage?: Storage,
): void {
  const validatedRecords = parseProfitLossRecords(records);
  getStorage(storage).setItem(
    profitLossSessionCacheKey(userId),
    JSON.stringify({
      version: 1,
      cachedAt: new Date().toISOString(),
      records: validatedRecords,
    }),
  );
}

export function clearProfitLossSessionCache(userId: string, storage?: Storage): void {
  getStorage(storage).removeItem(profitLossSessionCacheKey(userId));
}
