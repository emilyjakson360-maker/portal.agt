import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Braces, Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { importDocumentJson, jsonTemplateText } from "@/lib/json-import";
import { DOC_LABEL, type DocumentRecord } from "@/lib/types";

export function JsonImportDialog({ doc, onImport }: { doc: DocumentRecord; onImport: (next: DocumentRecord) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const label = DOC_LABEL[doc.type];
  // Built when the dialog opens so the template matches the current document type.
  const template = useMemo(() => (open ? jsonTemplateText(doc.type, doc) : ""), [open, doc.type]); // eslint-disable-line react-hooks/exhaustive-deps

  function downloadTemplate() {
    const blob = new Blob([template], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${doc.type.replaceAll("_", "-")}-template.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`${label} template downloaded.`);
  }

  async function loadJsonFile(file: File) {
    try {
      const content = await file.text();
      setText(content);
      setFileName(file.name);
      setErrors([]);
      toast.success(`${file.name} loaded.`);
    } catch {
      toast.error("Could not read the selected JSON file.");
    }
  }

  function submit() {
    const res = importDocumentJson(text, doc);
    if (!res.ok) {
      setErrors(res.errors);
      return;
    }
    onImport(res.doc);
    setErrors([]);
    setText("");
    setFileName("");
    setOpen(false);
    toast.success(`${label} form filled from JSON.`, res.warnings.length ? { description: res.warnings.join(" ") } : undefined);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setErrors([]);
          setText("");
          setFileName("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Braces className="h-4 w-4" /> Import Data
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import {label} data</DialogTitle>
          <DialogDescription>
            Download the template, give it to ChatGPT or fill it locally, then import the completed JSON file to fill this form.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="json-template" className="text-xs font-medium text-muted-foreground">
              {label} JSON template
            </Label>
            <Button size="sm" variant="secondary" onClick={downloadTemplate}>
              <Download className="h-4 w-4" /> Download Template
            </Button>
          </div>
          <Textarea id="json-template" readOnly value={template} rows={9} className="bg-surface font-mono text-xs" />
          <p className="text-[11px] text-muted-foreground">
            Empty fields keep what is already in the form. Totals and VAT are calculated automatically. Dates use the form 2026-11-16.
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="json-paste" className="text-xs font-medium text-muted-foreground">
              Completed JSON
            </Label>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-xs font-medium shadow-xs hover:bg-accent hover:text-accent-foreground">
              <Upload className="h-4 w-4" />
              {fileName ? "Change JSON file" : "Choose JSON file"}
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void loadJsonFile(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          {fileName && (
            <p className="text-[11px] text-muted-foreground">
              Loaded file: <span className="font-medium">{fileName}</span>
            </p>
          )}
          <Textarea
            id="json-paste"
            rows={9}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (errors.length) setErrors([]);
            }}
            placeholder='{ "type": "…", "customer": { … }, "items": [ … ] }'
            className="font-mono text-xs"
          />
        </div>

        {errors.length > 0 && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Please fix the JSON</AlertTitle>
            <AlertDescription>
              <ul className="list-disc space-y-0.5 pl-4">
                {errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit}>Import &amp; Fill Form</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
