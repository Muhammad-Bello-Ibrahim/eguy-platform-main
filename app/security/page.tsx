import Link from "next/link";

const sections = [
  {
    title: "Protecting account credentials",
    paragraphs: [
      "Passwords and transaction PINs are hashed before they are stored, rather than stored as readable values. Session cookies are configured as HTTP-only and use same-site protections; they are marked secure in production.",
      "Never share your password, transaction PIN, one-time verification code, or access to your device with anyone. eGuy support will not ask you to disclose your password or PIN.",
    ],
  },
  {
    title: "Your part in keeping your account safe",
    paragraphs: [
      "Choose a unique, hard-to-guess password and keep your device and email account secure. Sign out on shared devices, keep your browser and operating system updated, and contact support promptly if you notice activity you did not authorize.",
      "Check transaction details before confirming them. Do not follow unexpected links or provide credentials in response to unsolicited messages claiming to be from eGuy.",
    ],
  },
  {
    title: "Third-party services",
    paragraphs: [
      "Some platform features rely on third-party payment, banking, communications, or other service providers. Those providers may process information needed to deliver their services and operate under their own security practices and terms.",
    ],
  },
  {
    title: "Reporting a security concern",
    paragraphs: [
      "If you suspect an account compromise, unauthorized transaction, or security weakness, contact eGuy through the support channels available in the platform as soon as possible. Include enough detail to help us investigate, but do not send passwords, PINs, or verification codes.",
    ],
  },
  {
    title: "Scope and updates",
    paragraphs: [
      "We use safeguards intended to protect accounts and platform information, and we review this policy as our services evolve. No online service can guarantee absolute security. This policy describes general safeguards and does not promise that unauthorized access or service interruptions can never occur.",
      "This page describes security practices and is not a privacy notice. The current version will be published here when this policy is updated.",
    ],
  },
];

export default function SecurityPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#131321] sm:p-10">
        <Link
          href="/register/secure"
          className="text-sm font-semibold text-teal-700 hover:underline dark:text-[#47f0d1]"
        >
          Back to registration
        </Link>
        <h1 className="mt-6 text-3xl font-black tracking-tight sm:text-4xl">Security Policy</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-zinc-400">Last updated: January 1, 2027</p>
        <p className="mt-6 leading-7 text-slate-600 dark:text-zinc-300">
          This policy summarizes how eGuy approaches account security and what you can do to help protect your account.
        </p>

        <div className="mt-8 space-y-8">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-lg font-bold">{section.title}</h2>
              <div className="mt-2 space-y-3 text-sm leading-7 text-slate-600 dark:text-zinc-300">
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-10 border-t border-slate-200 pt-5 text-sm text-slate-500 dark:border-white/10 dark:text-zinc-400">
          See our <Link href="/terms" className="font-semibold text-teal-700 underline dark:text-[#47f0d1]">Terms of Service</Link> for the rules governing use of eGuy.
        </p>
      </article>
    </main>
  );
}
