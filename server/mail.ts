/*
  Email through Brevo (https://www.brevo.com): sign-in links, sign-in codes and notices.
  Set BREVO_API_KEY and MAIL_FROM ("Shongeachi <signin@your-domain.com>", a sender verified in Brevo).
  There is no SMS service yet.
*/

export interface MailConfig {
  brevoKey: string;
  /** The sender, such as "Shongeachi <signin@your-domain.com>". */
  from: string;
}

export const canMail = (mail: MailConfig) => Boolean(mail.brevoKey && mail.from);
export const isEmail = (contact: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact);

/** "Shongeachi <signin@x.com>" → { name: "Shongeachi", email: "signin@x.com" }. */
export function sender(from: string) {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return match ? { name: match[1] || "Shongeachi", email: match[2] } : { name: "Shongeachi", email: from.trim() };
}

const SIGNATURE = "\n\nShongeachi (সঙ্গে আছি)";

/**
 * Sends one email. True if the mail service took it. Never throws: callers answer the same either way.
 * Without a mail service (local use only: production needs one) the message goes to the server log.
 */
export async function sendMail(mail: MailConfig, to: string, subject: string, body: string): Promise<boolean> {
  if (!isEmail(to)) return false;
  if (!canMail(mail)) {
    console.log(`[mail, not sent] to ${to}: ${subject}\n${body}`);
    return false;
  }
  // FR-64: a failed message is tried again, three times in all, waiting longer each time.
  // A refusal (a bad address or key) fails the same way every time, so it is not retried.
  for (let attempt = 1; attempt <= RETRIES.length + 1; attempt++) {
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": mail.brevoKey, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ sender: sender(mail.from), to: [{ email: to }], subject, textContent: body + SIGNATURE }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return true;
      console.error(`[mail] the mail service answered ${res.status} (try ${attempt})`);
      if (res.status < 500 && res.status !== 429) return false;
    } catch (error) {
      console.error(`[mail] ${(error as Error).message} (try ${attempt})`);
    }
    if (attempt <= RETRIES.length) await new Promise((r) => setTimeout(r, RETRIES[attempt - 1]));
  }
  return false;
}

/** Waits before the second and third tries. */
const RETRIES = [2_000, 10_000];

export const sendSignInCode = (mail: MailConfig, to: string, code: string) =>
  sendMail(
    mail,
    to,
    `Your Shongeachi sign-in code: ${code}`,
    `Your sign-in code is ${code}.\n\nIt works once, for 10 minutes. If you did not ask for it, someone may know your password: change it after you sign in.`,
  );

export const sendSignInLink = (mail: MailConfig, to: string, link: string) =>
  sendMail(
    mail,
    to,
    "Your Shongeachi sign-in link",
    `Open this link to sign in to Shongeachi:\n\n${link}\n\nIt works once, for 15 minutes. If you did not ask for it, you can ignore this email.`,
  );
