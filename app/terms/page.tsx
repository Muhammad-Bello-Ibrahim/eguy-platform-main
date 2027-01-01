import Link from "next/link";

const sections = [
  {
    title: "Using eGuy",
    paragraphs: [
      "These Terms of Service govern your access to and use of eGuy, including account, wallet, payment, bill-payment, referral, and related features made available through the platform.",
      "By creating an account or using the platform, you agree to these terms. If you do not agree, do not create an account or use the services.",
    ],
  },
  {
    title: "Your account",
    paragraphs: [
      "Provide accurate, current information when registering and keep it up to date. You are responsible for activity carried out through your account and for keeping your password, transaction PIN, and verification codes confidential.",
      "Notify eGuy promptly through the available support channels if you believe someone has accessed your account without permission. We may restrict or suspend access where reasonably necessary to protect you, other users, or the platform.",
    ],
  },
  {
    title: "Transactions and third-party services",
    paragraphs: [
      "Review transaction details before confirming an instruction. Some transactions are processed by banks, payment providers, mobile network operators, or other third parties and may be subject to their terms, limits, processing times, and availability.",
      "Once a transaction has been submitted for processing, it may not be possible to cancel or reverse it. Contact support as soon as possible if a transaction appears incorrect or incomplete.",
    ],
  },
  {
    title: "Acceptable use",
    paragraphs: [
      "Use the platform only for lawful purposes and in accordance with these terms. Do not misuse the services, interfere with their operation, attempt unauthorized access, provide false information, or use an account to facilitate fraud or other unlawful activity.",
    ],
  },
  {
    title: "Availability and changes",
    paragraphs: [
      "We may update, suspend, or discontinue features to maintain or improve the platform, meet legal requirements, or address security and operational needs. We aim to provide notice of material changes where practicable.",
    ],
  },
  {
    title: "Liability",
    paragraphs: [
      "To the extent permitted by applicable law, eGuy is not responsible for losses caused by events outside its reasonable control, including third-party provider outages, network interruptions, or a user's failure to protect account credentials. Nothing in these terms limits liability where applicable law does not allow it to be limited.",
    ],
  },
  {
    title: "Contact and updates",
    paragraphs: [
      "For questions or complaints about these terms or a service, contact eGuy through the support channels provided in the platform. We may revise these terms from time to time; the current version will be published on this page.",
    ],
  },
];

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#131321] sm:p-10">
        <Link
          href="/register/secure"
          className="text-sm font-semibold text-teal-700 hover:underline dark:text-[#47f0d1]"
        >
          Back to registration
        </Link>
        <h1 className="mt-6 text-3xl font-black tracking-tight sm:text-4xl">Terms of Service</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-zinc-400">Last updated: January 1, 2027</p>
        <p className="mt-6 leading-7 text-slate-600 dark:text-zinc-300">
          These terms explain the basic rules for using eGuy. Please read them before completing your registration.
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
          Review our <Link href="/security" className="font-semibold text-teal-700 underline dark:text-[#47f0d1]">Security Policy</Link> for information about account and platform security.
        </p>
      </article>
    </main>
  );
}
