import { NewClaimForm } from "@/components/new-claim-form";
import { PageHeader } from "@/components/ui";
import { getDemoContext } from "@/lib/app-context";

export default async function NewClaimPage() {
  const { firm, user, users } = await getDemoContext();
  const assignedUserId = users.some((candidate) => candidate.id === user.id) ? user.id : "";

  return (
    <>
      <PageHeader
        title="New claim"
        description="Start with the basics. Add the rest when you have it."
      />
      <NewClaimForm
        firmId={firm.id}
        userId={user.id}
        users={users.map((candidate) => ({ id: candidate.id, name: candidate.name }))}
        defaultAssignedUserId={assignedUserId}
      />
    </>
  );
}
