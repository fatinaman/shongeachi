/* Sends sign-in codes by email through Resend (https://resend.com). There is no SMS service yet. */

export interface MailConfig {
  resendKey: string;
  /** The sender, such as "Shongeachi <signin@your-domain.com>", on a domain verified with Resend. */
  from: string;
}

export const canMail = (mail: MailConfig) => Boolean(mail.resendKey && mail.from);
const isEmail = (contact: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact);

/** True if the code was handed to the mail service. Never throws: sign in answers the same either way. */
export async function sendSignInCode(mail: MailConfig, to: string, code: string): Promise<boolean> {
  if (!canMail(mail) || !isEmail(to)) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${mail.resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: mail.from,
        to: [to],
        subject: `Your Shongeachi sign-in code: ${code}`,
        text: `Your sign-in code is ${code}.\n\nIt works once, for 10 minutes. If you did not ask for it, you can ignore this email.\n\nShongeachi (সঙ্গে আছি)`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("[mail] the mail service refused the message:", res.status);
    return res.ok;
  } catch (error) {
    console.error("[mail]", (error as Error).message);
    return false;
  }
}
