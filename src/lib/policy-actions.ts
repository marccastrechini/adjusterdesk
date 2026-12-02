"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ActivityType } from "@/generated/prisma/client";
import { getDemoContext } from "@/lib/app-context";
import { formError, type ActionFormState } from "@/lib/form-state";
import { withNotice } from "@/lib/notices";
import { extractPolicyDocument } from "@/lib/policy-openai";
import { loadPolicyDetails, parsePolicyPageRange, policyExtractionForClient, policyMimeType, policyWriteFromFields, textFields } from "@/lib/policy-details";
import { prisma } from "@/lib/prisma";
import { savePolicyModelSidecar, saveUploadBuffer, validateUploadFile } from "@/lib/storage";

export async function extractPolicyForNewClaim(formData: FormData) {
  await getDemoContext();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size <= 0) {
    return { ok: false as const, error: "Choose a PDF or photo of the declarations page." };
  }

  const uploadError = validateUploadFile(file);
  if (uploadError) return { ok: false as const, error: uploadError };

  const mimeType = policyMimeType(file.name, file.type);
  if (!mimeType) return { ok: false as const, error: "Use a PDF, JPG, PNG, or WEBP file up to 25 MB." };

  const range = parsePolicyPageRange(formData.get("pageRange")?.toString());
  if (!range.ok) return { ok: false as const, error: range.error };

  const bytes = new Uint8Array(await file.arrayBuffer());
  let staged: { filePath: string; fileName: string; mimeType: string; sizeBytes: number };
  try {
    staged = await saveUploadBuffer({ fileName: file.name, mimeType, bytes });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The file could not be saved.";
    return { ok: false as const, error: message };
  }

  const extracted = await extractPolicyDocument({
    bytes,
    mimeType,
    start: range.start,
    end: range.end,
    capped: range.capped,
  });

  if (!extracted.ok) return { ok: false as const, error: extracted.error, staged, pageCount: extracted.pageCount };
  try {
    await savePolicyModelSidecar(staged.filePath, extracted.extraction.model);
  } catch {
    console.info(JSON.stringify({ source: "policy-extract", event: "model-sidecar-failed" }));
  }
  return {
    ok: true as const,
    staged,
    proposed: extracted.proposed,
    extraction: policyExtractionForClient(extracted.extraction),
    sourcePages: extracted.sourcePages,
    pageCount: extracted.pageCount,
  };
}

export async function updateClaimPolicyWithState(claimId: string, _state: ActionFormState, formData: FormData): Promise<ActionFormState> {
  const { firm, user } = await getDemoContext();
  const claim = await prisma.claim.findFirst({
    where: { id: claimId, firmId: firm.id },
    include: { policy: true },
  });
  if (!claim) throw new Error("Claim not found.");

  const fields = textFields(formData);
  const existing = loadPolicyDetails(claim.policy);
  const policyResult = policyWriteFromFields(fields, {
    extraction: existing.extraction,
    markReviewed: Boolean(existing.extraction),
    fallbackPolicyNumber: claim.policy?.policyNumber,
  });
  if (!policyResult.write) {
    return formError("Check the policy amounts before saving. Leave a limit blank when the page does not show a dollar amount.", policyResult.errors);
  }
  if (!claim.policy && !policyResult.write.shouldSave) {
    return formError("Add a policy number, date, limit, deductible, or other party before saving.", {});
  }

  const write = policyResult.write;

  await prisma.$transaction(async (tx) => {
    const carrierName = fields.carrierName?.trim();
    const existingCarrier = carrierName ? await tx.carrier.findFirst({ where: { firmId: firm.id, name: carrierName } }) : null;
    const carrier = carrierName && !existingCarrier ? await tx.carrier.create({ data: { firmId: firm.id, name: carrierName } }) : existingCarrier;
    const policyData = {
      carrierId: carrier?.id ?? claim.policy?.carrierId,
      policyNumber: write.policyNumber,
      claimNumber: write.claimNumber,
      effectiveDate: write.effectiveDate,
      expirationDate: write.expirationDate,
      deductibleCents: write.deductibleCents,
      coverageACents: write.coverageACents,
      coverageBCents: write.coverageBCents,
      coverageCCents: write.coverageCCents,
      coverageDCents: write.coverageDCents,
      detailsJson: write.detailsJson,
    };
    const policy = claim.policy
      ? await tx.policy.update({ where: { id: claim.policy.id }, data: policyData })
      : await tx.policy.create({ data: { firmId: firm.id, ...policyData } });

    await tx.claim.update({
      where: { id: claim.id },
      data: {
        policyId: policy.id,
        claimNumber: write.claimNumber,
        carrierId: carrier?.id ?? claim.carrierId,
      },
    });

    await tx.activity.create({
      data: {
        firmId: firm.id,
        claimId: claim.id,
        contactId: claim.contactId,
        userId: user.id,
        type: ActivityType.NOTE,
        subject: "Policy details updated",
        body: "Updated policy dates, limits, deductibles, or other parties.",
      },
    });
  });

  revalidatePath(`/claims/${claim.id}`);
  revalidatePath("/claims");
  redirect(withNotice(`/claims/${claim.id}`, "policy-saved"));
}
