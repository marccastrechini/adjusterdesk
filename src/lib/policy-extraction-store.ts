import { parseClientExtraction, parseStoredExtraction, policyExtractionForClient, type PolicyExtractionMeta } from "@/lib/policy-details";
import { readPolicyModelSidecar, resolveStoredUploadPath } from "@/lib/storage";

export async function resolvePolicyExtractionForSave(json: string | undefined, filePaths: Array<string | null | undefined>) {
  const posted = parseStoredExtraction(json);
  const client = parseClientExtraction(json);
  const base = client ?? (posted ? policyExtractionForClient(posted) : null);
  if (!base) return null;

  let stagedModel: string | null = null;
  for (const filePath of filePaths) {
    if (!filePath || !resolveStoredUploadPath(filePath)) continue;
    stagedModel = await readPolicyModelSidecar(filePath);
    if (stagedModel) break;
  }

  const model = (stagedModel || posted?.model || "").trim().slice(0, 80);
  if (!model) return null;
  const extraction: PolicyExtractionMeta = { ...base, model };
  return extraction;
}
