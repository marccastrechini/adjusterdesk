import { NewClaimForm } from "@/components/new-claim-form";
import { PageHeader } from "@/components/ui";
import { getDemoContext } from "@/lib/app-context";

export default async function NewClaimPage() {
  const { users } = await getDemoContext();

  return (
    <>
      <PageHeader
        title="New claim"
        description="Open a claim directly when the office already has the client and loss details. You can drop a policy or declarations file at the top, then review the form before saving."
      />
      <NewClaimForm users={users.map((user) => ({ id: user.id, name: user.name }))} />
    </>
  );
}
