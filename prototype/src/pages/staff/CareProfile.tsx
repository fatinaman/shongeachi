/* The care manager's own profile. */
import { AccountPanel } from "../../components/AccountPanel";

export function CareProfile() {
  return (
    <>
      <h1 tabIndex={-1} className="display mb-3 text-2xl">
        Your profile
      </h1>
      <AccountPanel />
    </>
  );
}
