import { KeyRound } from "lucide-react";
import { Alert } from "@/components/ui/alert";

/** Shown wherever AI actions live when GEMINI_API_KEY is not set on the server. */
export function AiConfigAlert() {
  return (
    <Alert tone="warning" title="AI is not configured" action={<KeyRound className="size-4 text-warning-ink" aria-hidden />}>
      Add <code className="font-mono text-xs">GEMINI_API_KEY</code> (and optionally <code className="font-mono text-xs">GEMINI_MODEL</code>) to the server environment, then restart the app. Existing results stay viewable.
    </Alert>
  );
}
