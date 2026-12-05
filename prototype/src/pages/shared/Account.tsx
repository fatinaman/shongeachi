/* "Your account" for family members and for desk, care lead and office staff. Care managers have theirs on their profile. */
import { AccountPanel } from "../../components/AccountPanel";
import { PageHeader } from "../../components/ui";
import { StaffShell } from "../../layouts/StaffShell";
import { useStore } from "../../state/store";

export function FamilyAccount() {
  return (
    <>
      <PageHeader title="Your account">Your name, username and password.</PageHeader>
      <AccountPanel />
    </>
  );
}

export function StaffAccount() {
  const { user } = useStore();
  return (
    <StaffShell who={user?.name ?? ""}>
      <h1 tabIndex={-1} className="display mb-3 text-2xl">
        Your account
      </h1>
      <div className="max-w-3xl">
        <AccountPanel />
      </div>
    </StaffShell>
  );
}
