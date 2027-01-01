import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Meridian for funds: check the deck before the partner meeting',
  description: 'Compare a founder’s pitch deck with the accounts in about a minute. Files stay on your computer.',
};

const CONTACT = 'https://www.linkedin.com/in/piyush-sisondia';
const h2 = 'font-serif text-[30px] leading-tight sm:text-[34px]';
const body = 'mt-3 max-w-[66ch] text-[17px] leading-[1.65] text-[#4E5A54]';

export default function ForFunds() {
  return (
    <div className="min-h-screen bg-[#F7F7F3] text-[#111715]">
      <header className="mx-auto flex max-w-[1080px] items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" className="font-serif text-[22px]">Meridian</Link>
        <Link href="/" className="rounded-lg border border-[#CFD3C8] bg-white px-4 py-2.5 text-[15px] font-medium hover:border-[#0B3B2E]">Open the tool</Link>
      </header>
      <main className="mx-auto max-w-[1080px] space-y-20 px-5 pb-24 pt-10 sm:px-8 sm:pt-16">
        <section>
          <h1 className="max-w-[17ch] font-serif text-[42px] leading-[1.06] tracking-[-0.024em] sm:text-[60px]">Check the deck before the partner meeting</h1>
          <p className="mt-6 max-w-[56ch] text-[19px] leading-[1.6] text-[#4E5A54]">
            Meridian compares a founder’s pitch deck with the accounts and lists the numbers that disagree, where they appear, and what to ask. Add GST returns or bank statements and it checks the accounts too.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/" className="inline-flex min-h-[48px] items-center rounded-lg bg-[#0B3B2E] px-6 text-[16px] font-medium text-[#F7F7F3] hover:bg-[#082B21]">Try it on an example</Link>
            <a href={CONTACT} target="_blank" rel="noreferrer" className="inline-flex min-h-[48px] items-center rounded-lg border border-[#CFD3C8] bg-white px-6 text-[16px] font-medium hover:border-[#0B3B2E]">Ask for a trial</a>
          </div>
        </section>

        <section className="border-t border-[#CFD3C8] pt-12">
          <h2 className={h2}>What it catches</h2>
          <dl className="mt-6 grid gap-x-12 gap-y-7 md:grid-cols-2">
            {[
              ['Order value shown as revenue', 'A marketplace deck says ₹42 Cr revenue. The accounts show ₹28.7 Cr, and ₹42 Cr is the value of all orders.'],
              ['A good month shown as a year', 'A run rate is a recent month multiplied by twelve. Meridian says so when the year’s accounts are lower.'],
              ['Margins with costs left out', 'The deck’s gross margin is higher than the one the accounts give.'],
              ['Less cash than it seems', 'Burn or runway on the slide does not match the cash report.'],
              ['A deck that disagrees with itself', 'One page says ₹764 Cr, another says ₹640 Cr, for the same figure and year.'],
              ['Sales that were never declared', 'The accounts show more revenue than the GST returns add up to, or than ever reached the bank.'],
              ['A story that changed', 'In a deal room, each new deck is compared with the last one: what was restated, and what was quietly left out.'],
            ].map(([t, d]) => (
              <div key={t}><dt className="text-[17px] font-semibold">{t}</dt><dd className="mt-1 text-[17px] leading-[1.6] text-[#4E5A54]">{d}</dd></div>
            ))}
          </dl>
        </section>

        <section className="border-t border-[#CFD3C8] pt-12">
          <h2 className={h2}>Your files stay with you</h2>
          <p className={body}>
            Founders share accounts under confidentiality, and many agreements do not allow uploading them to outside tools. The deck check runs inside your browser. The files are opened on your computer and are not sent to us or to any AI company.
          </p>
          <p className={body}>
            Deal rooms, the pipeline and voting are different: they save what you put in them to your account, so your team can share it. You can use the deck check without them.
          </p>
        </section>

        <section className="border-t border-[#CFD3C8] pt-12">
          <h2 className={h2}>What it cannot do</h2>
          <ul className="mt-4 max-w-[66ch] list-disc space-y-2.5 pl-5 text-[17px] leading-[1.6] text-[#4E5A54]">
            <li>It does not replace an audit or a finance team’s review. Without GST returns or bank statements it cannot tell whether the accounts themselves are true, and those papers can be edited too. Ask for them straight from the GST site and the bank.</li>
            <li>Figures inside pictures are read by software and shown to you to confirm. Charts without printed numbers are not read.</li>
            <li>We also ran it on nine listed Indian companies. At first it did badly: on seven of them it raised five flags, all wrong, and on two kept aside for a second test it raised two more, also wrong. We fixed what caused them. Across all nine it now raises five flags, and each one checked out as a real difference. One company still gives it nothing to compare. Those nine were used to improve it, so your own past deals are the fair test.</li>
            <li>Reading GST returns and bank statements has been tested only on made-up files so far, laid out like the real ones.</li>
            <li>On ten made-up deals written before the check was run on them, it caught 7 of 8 planted mismatches and raised 1 false alarm.</li>
          </ul>
        </section>

        <section className="border-t border-[#CFD3C8] pt-12">
          <h2 className={h2}>How a trial works</h2>
          <ol className="mt-4 max-w-[66ch] list-decimal space-y-2.5 pl-5 text-[17px] leading-[1.6] text-[#4E5A54] marker:font-semibold marker:text-[#0B3B2E]">
            <li>Pick five deals you have already decided on, so you know what was wrong with them.</li>
            <li>Run each one yourself. We never need to see the files.</li>
            <li>Tell us what it found, what it missed and what it got wrong. If it found nothing you cared about, do not buy it.</li>
          </ol>
          <a href={CONTACT} target="_blank" rel="noreferrer" className="mt-7 inline-flex min-h-[48px] items-center rounded-lg bg-[#0B3B2E] px-6 text-[16px] font-medium text-[#F7F7F3] hover:bg-[#082B21]">Ask for a trial</a>
        </section>
      </main>
    </div>
  );
}
