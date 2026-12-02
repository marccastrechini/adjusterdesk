import { normalizePolicyModel, policyExtractionJsonSchema, policyExtractionPrompt } from "@/lib/policy-extraction";
import { slicePdfToPageRange } from "@/lib/policy-pdf";
import type { PolicyExtractionMeta } from "@/lib/policy-details";

const openAiFilesUrl = "https://api.openai.com/v1/files";
const openAiResponsesUrl = "https://api.openai.com/v1/responses";
const defaultPolicyModel = "gpt-4o-mini";

export function resolvePolicyModel(env: Record<string, string | undefined> = process.env) {
  return env.OPENAI_POLICY_MODEL?.trim() || defaultPolicyModel;
}

export function missingPolicyApiKeyMessage() {
  return "Policy reading is not configured on this server. The file stays with this form and will attach when you save. Enter the claim details by hand.";
}

export function policyReadinessError(env: Record<string, string | undefined> = process.env) {
  return env.OPENAI_API_KEY?.trim() ? null : missingPolicyApiKeyMessage();
}

export function policyExtractionFilePart(mimeType: string, fileId: string) {
  if (mimeType === "application/pdf") return { type: "input_file" as const, file_id: fileId };
  return { type: "input_image" as const, file_id: fileId };
}

export function buildPolicyResponseBody(input: { model: string; fileId: string; mimeType: string; prompt: string }) {
  return {
    model: input.model,
    store: false as const,
    input: [
      {
        role: "user" as const,
        content: [
          { type: "input_text" as const, text: input.prompt },
          policyExtractionFilePart(input.mimeType, input.fileId),
        ],
      },
    ],
    text: {
      format: {
        type: "json_schema" as const,
        name: "policy_declarations_extraction",
        strict: true,
        schema: policyExtractionJsonSchema,
      },
    },
  };
}

function logPolicyEvent(event: string, details: Record<string, string | number | boolean | null>) {
  console.info(JSON.stringify({ source: "policy-extract", event, ...details }));
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function errorCode(response: Response) {
  try {
    const body = (await response.json()) as { error?: { code?: unknown; type?: unknown } };
    const code = body.error?.code;
    const type = body.error?.type;
    if (typeof code === "string" && code) return code;
    if (typeof type === "string" && type) return type;
  } catch {
    return null;
  }
  return null;
}

function outputText(payload: unknown) {
  if (!payload || typeof payload !== "object") return null;
  const output = (payload as { output?: unknown }).output;
  if (!Array.isArray(output)) return null;
  const chunks: string[] = [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const content = (item as { content?: unknown }).content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!part || typeof part !== "object") continue;
      const text = (part as { text?: unknown }).text;
      const refusal = (part as { refusal?: unknown }).refusal;
      if (typeof text === "string" && text.trim()) chunks.push(text);
      if (typeof refusal === "string" && refusal.trim()) return null;
    }
  }
  const combined = chunks.join("").trim();
  return combined || null;
}

async function uploadProviderFile(apiKey: string, bytes: Uint8Array, filename: string, mimeType: string) {
  const body = new FormData();
  body.set("purpose", "user_data");
  body.set("file", new File([Buffer.from(bytes)], filename, { type: mimeType }));
  const response = await fetchWithTimeout(openAiFilesUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body,
  }, 60_000);
  if (!response.ok) {
    logPolicyEvent("upload-failed", { status: response.status, code: await errorCode(response) });
    throw new Error("upload-failed");
  }
  const payload = (await response.json()) as { id?: unknown };
  if (typeof payload.id !== "string" || !payload.id) throw new Error("upload-failed");
  return payload.id;
}

async function deleteProviderFile(apiKey: string, fileId: string) {
  const response = await fetchWithTimeout(`${openAiFilesUrl}/${fileId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${apiKey}` },
  }, 20_000);
  if (!response.ok) logPolicyEvent("file-cleanup-failed", { status: response.status });
}

export async function extractPolicyDocument(input: {
  bytes: Uint8Array;
  mimeType: string;
  start: number;
  end: number;
  capped: boolean;
}): Promise<
  | { ok: true; proposed: Record<string, string>; extraction: PolicyExtractionMeta; sourcePages: string; pageCount: number | null }
  | { ok: false; error: string; pageCount: number | null }
> {
  const readiness = policyReadinessError();
  if (readiness) return { ok: false, error: readiness, pageCount: null };

  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  const model = resolvePolicyModel();
  const started = Date.now();
  let fileId: string | undefined;
  let pageCount: number | null = null;
  const fail = (error: string) => ({ ok: false as const, error, pageCount });
  let usedStart = input.start;
  let usedEnd = input.end;
  let payloadBytes = input.bytes;
  const mimeType = input.mimeType;

  try {
    if (mimeType === "application/pdf") {
      const sliced = await slicePdfToPageRange(input.bytes, input.start, input.end);
      payloadBytes = sliced.bytes;
      pageCount = sliced.pageCount;
      usedStart = sliced.usedStart;
      usedEnd = sliced.usedEnd;
    }

    const sourcePages = `${usedStart}-${usedEnd}`;
    fileId = await uploadProviderFile(apiKey, payloadBytes, mimeType === "application/pdf" ? "declarations.pdf" : "declarations-page", mimeType);
    const response = await fetchWithTimeout(openAiResponsesUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildPolicyResponseBody({
        model,
        fileId,
        mimeType,
        prompt: policyExtractionPrompt(sourcePages),
      })),
    }, 90_000);

    if (!response.ok) {
      logPolicyEvent("response-failed", { status: response.status, code: await errorCode(response), model });
      return fail("The policy could not be read. The file stays with this form. Enter the claim details by hand, or try again.");
    }

    const payload = await response.json();
    const text = outputText(payload);
    if (!text) {
      logPolicyEvent("empty-output", { model, sourcePages });
      return fail("The policy reading came back empty. The file stays with this form. Enter the claim details by hand.");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text.trim());
    } catch {
      logPolicyEvent("invalid-json", { model, sourcePages });
      return fail("The policy reading did not come back in a usable shape. Enter the claim details by hand.");
    }

    const normalized = normalizePolicyModel(parsed, { model, sourcePages, pageOffset: usedStart - 1 });
    if (!normalized.ok) {
      logPolicyEvent("schema-rejected", { model, sourcePages });
      return fail(normalized.error);
    }

    if (input.capped) {
      normalized.extraction.warnings.unshift({
        code: "PAGE_RANGE_CAPPED",
        message: `Only ${usedEnd - usedStart + 1} pages were read (${sourcePages}) so this stays fast. Enter a later range if the declarations start after that.`,
      });
    }

    logPolicyEvent("completed", {
      model,
      sourcePages,
      warningCount: normalized.extraction.warnings.length,
      durationMs: Date.now() - started,
    });

    return { ok: true, proposed: normalized.proposed, extraction: normalized.extraction, sourcePages, pageCount };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    logPolicyEvent("failed", { model, aborted, durationMs: Date.now() - started });
    if (mimeType === "application/pdf" && error instanceof Error && /PDF has/.test(error.message)) {
      return fail(error.message);
    }
    return fail("The policy could not be read. The file stays with this form. Enter the claim details by hand, or try again.");
  } finally {
    if (fileId) {
      await deleteProviderFile(apiKey, fileId).catch(() => {
        logPolicyEvent("file-cleanup-failed", { status: 0 });
      });
    }
  }
}
