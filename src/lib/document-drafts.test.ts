import { beforeEach, describe, expect, it } from "vitest";
import { blankDocument, DEFAULT_SETTINGS } from "./defaults";
import {
  clearDocumentDraft,
  documentDraftKey,
  readDocumentDraft,
  writeDocumentDraft,
} from "./document-drafts";

class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length() {
    return this.values.size;
  }
  clear() {
    this.values.clear();
  }
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  setItem(key: string, value: string) {
    this.values.set(key, String(value));
  }
}

describe("local document drafts", () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it("persists incomplete edits and scopes each draft to its account", () => {
    const document = blankDocument("quotation", DEFAULT_SETTINGS);
    document.customer.company_name = "Acme";
    document.items[0]!.description = "Partially entered item";

    writeDocumentDraft("account-a", "create:quotation:new", document, storage);

    expect(
      readDocumentDraft("account-a", "create:quotation:new", "quotation", undefined, storage)
        ?.document,
    ).toEqual(document);
    expect(
      readDocumentDraft("account-b", "create:quotation:new", "quotation", undefined, storage),
    ).toBeNull();
  });

  it("rejects a draft of another type or existing document", () => {
    const document = blankDocument("delivery_note", DEFAULT_SETTINGS);
    writeDocumentDraft("account-a", "edit:document-1", document, storage);

    expect(() =>
      readDocumentDraft("account-a", "edit:document-1", "tax_invoice", undefined, storage),
    ).toThrow(/does not match/);
    expect(() =>
      readDocumentDraft("account-a", "edit:document-1", "delivery_note", "document-2", storage),
    ).toThrow(/does not match/);
  });

  it("leaves unreadable local data unchanged and removes a draft after save", () => {
    const key = documentDraftKey("account-a", "edit:document-1");
    storage.setItem(key, "{bad json");

    expect(() =>
      readDocumentDraft("account-a", "edit:document-1", "tax_invoice", undefined, storage),
    ).toThrow(/unreadable/);
    expect(storage.getItem(key)).toBe("{bad json");

    const document = blankDocument("tax_invoice", DEFAULT_SETTINGS);
    writeDocumentDraft("account-a", "edit:document-1", document, storage);
    clearDocumentDraft("account-a", "edit:document-1", storage);
    expect(storage.getItem(key)).toBeNull();
  });
});
