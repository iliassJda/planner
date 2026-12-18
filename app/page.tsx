// app/page.tsx — Neuhaus Planner landing (direction "Ember")
// Previous versions: tag `landing-backup-2026-12-18` (original), commit 35911f9 (cream/cacao).

import Link from "next/link";
import Image from "next/image";
import { Inter_Tight } from "next/font/google";
import { Share, SquarePlus, ArrowUpRight, Mail } from "lucide-react";
import { login } from "@/action/authentication";

const tight = Inter_Tight({
	subsets: ["latin"],
	weight: ["400", "500", "600"],
	variable: "--font-tight",
});

// Ember hero + warm light page
// page #f3efe9 · card #fdfbf8 · ink #1a120d / #5f544b / #7d7166
// ember deep #2a0e06 · rust #7a2410 · ember #c4471b · on-ember #fff4ec / #f6c3a4

const HERO_BG =
	"radial-gradient(70% 80% at 50% 70%, #c4471b 0%, #8a2b11 42%, #3a1308 78%, #240b05 100%)";

export default function Home() {
	return (
		<div
			className={`${tight.variable} min-h-svh w-full bg-[#f3efe9] font-[family-name:var(--font-tight)] text-[#1a120d]`}
		>
			<Hero />
			<main>
				<HowItWorks />
				<Install />
				<Support />
			</main>
			<footer className="mx-auto flex w-full max-w-[1400px] flex-col gap-2 px-6 py-8 text-[13px] text-[#7d7166] sm:flex-row sm:justify-between md:px-10">
				<span>© Plannez · Iliass Jdaoudi</span>
				<span>Built for the Neuhaus student team</span>
			</footer>
		</div>
	);
}

/* ------------------------------------------------------------------ */
/* Hero                                                               */
/* ------------------------------------------------------------------ */

function Hero() {
	return (
		<section className="p-2 md:p-3">
			<div
				className="relative mx-auto w-full max-w-[1400px] overflow-hidden rounded-[28px] text-[#fff4ec]"
				style={{ background: HERO_BG }}
			>
				<Nav />

				<div className="grid gap-y-10 px-6 pt-10 md:px-10 lg:min-h-[calc(100svh-6.5rem)] lg:grid-cols-[1fr_300px_1fr] lg:grid-rows-[auto_1fr_auto] lg:gap-x-10 lg:pt-6">
					{/* top-left: subhead */}
					<p className="max-w-[300px] text-[16px] leading-[24px] text-[#f6c3a4] lg:col-start-1 lg:row-start-1">
						The weekly planner for Neuhaus student staff. Mark when you can work, get your shifts
						back.
					</p>

					{/* top-right: week stat */}
					<div className="hidden lg:col-start-3 lg:row-start-1 lg:block lg:justify-self-end">
						<div className="w-[200px] rounded-[16px] bg-[#fdfbf8] p-4 text-[#1a120d]">
							<div className="text-[13px] text-[#7d7166]">Week 52 · published</div>
							<div className="mt-2 text-[32px] leading-none font-medium tabular-nums">24 h</div>
							<div className="mt-1 text-[13px] text-[#5f544b]">scheduled of 24 h target</div>
						</div>
					</div>

					{/* middle: headline split around the phone */}
					<h1 className="text-[56px] leading-[0.95] font-medium tracking-[-0.04em] whitespace-nowrap sm:text-[80px] lg:col-start-1 lg:row-start-2 lg:self-center lg:justify-self-end lg:text-[clamp(64px,7vw,128px)]">
						<span className="text-[#f6c3a4]">Shifts,</span>
						<span className="lg:hidden"> sorted.</span>
					</h1>
					<div
						aria-hidden="true"
						className="hidden text-[clamp(64px,7vw,128px)] leading-[0.95] font-medium tracking-[-0.04em] whitespace-nowrap lg:col-start-3 lg:row-start-2 lg:block lg:self-center"
					>
						sorted.
					</div>

					{/* bottom-left: CTA */}
					<div className="flex flex-col items-start gap-3 lg:col-start-1 lg:row-start-3 lg:pb-10">
						<form action={login}>
							<button
								type="submit"
								className="inline-flex h-12 items-center gap-3 rounded-full bg-[#fff4ec] pr-6 pl-5 text-[15px] font-medium text-[#1a120d] transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff4ec]"
							>
								<GoogleIcon />
								Continue with Google
							</button>
						</form>
						<span className="text-[13px] text-[#f6c3a4]/80">
							Neuhaus staff only. Use your work Google account
						</span>
					</div>

					{/* bottom-right: next shift */}
					<div className="hidden lg:col-start-3 lg:row-start-3 lg:block lg:justify-self-end lg:pb-10">
						<div className="w-[260px] rounded-[16px] border border-white/10 bg-[#1a0904] p-4">
							<div className="flex items-center justify-between">
								<span className="rounded-full bg-[#c4471b] px-2.5 py-1 text-[12px] font-medium">
									Next shift
								</span>
								<span className="text-[13px] text-[#f6c3a4]">Tomorrow</span>
							</div>
							<div className="mt-4 text-[18px] font-medium">Grand-Place</div>
							<div className="mt-1 flex items-center justify-between text-[13px] text-[#f6c3a4]">
								<span>Sat 26 December</span>
								<span className="tabular-nums">10:00–18:00</span>
							</div>
						</div>
					</div>

					{/* phone, rising from the bottom edge */}
					<div className="-mb-24 justify-self-center lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:-mb-28 lg:self-end">
						<Phone />
					</div>
				</div>
			</div>
		</section>
	);
}

function Nav() {
	return (
		<header className="relative z-10 flex h-16 items-center justify-between px-6 md:px-10">
			<Link href="/" className="flex items-center gap-2.5">
				<span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#fff4ec]">
					<Image src="/neuhausSmall.png" alt="" width={22} height={22} />
				</span>
				<span className="text-[16px] font-medium">Neuhaus Planner</span>
			</Link>
			<nav className="flex items-center gap-1 text-[14px]">
				<div className="mr-2 hidden items-center gap-1 rounded-full bg-black/20 p-1 md:flex">
					<a href="#how" className="rounded-full px-3.5 py-1.5 text-[#f6c3a4] transition-colors hover:bg-white/10 hover:text-[#fff4ec]">
						How it works
					</a>
					<a href="#install" className="rounded-full px-3.5 py-1.5 text-[#f6c3a4] transition-colors hover:bg-white/10 hover:text-[#fff4ec]">
						Install
					</a>
					<a href="#support" className="rounded-full px-3.5 py-1.5 text-[#f6c3a4] transition-colors hover:bg-white/10 hover:text-[#fff4ec]">
						Support
					</a>
				</div>
				<form action={login}>
					<button
						type="submit"
						className="h-9 rounded-full border border-white/25 px-4 font-medium transition-colors hover:bg-white/10"
					>
						Sign in
					</button>
				</form>
			</nav>
		</header>
	);
}

/* ------------------------------------------------------------------ */
/* Phone mock: the student planning screen                            */
/* ------------------------------------------------------------------ */

type Avail = "am" | "pm" | "all" | "na";

const CHIP: Record<Avail, { label: string; cls: string; dot: string }> = {
	am: { label: "AM", cls: "bg-[#f8e8cc] text-[#8a5a0b]", dot: "bg-[#c98a1e]" },
	pm: { label: "PM", cls: "bg-[#e1e8f3] text-[#2f4f86]", dot: "bg-[#4a73b5]" },
	all: { label: "All", cls: "bg-[#dfecdf] text-[#33663d]", dot: "bg-[#4f8a5b]" },
	na: { label: "N/A", cls: "bg-[#ece6dd] text-[#6f665b]", dot: "bg-[#9a9084]" },
};

function Chip({ kind, size = "sm" }: { kind: Avail; size?: "sm" | "md" }) {
	const c = CHIP[kind];
	return (
		<span
			className={`inline-flex items-center justify-center gap-1.5 rounded-full font-medium ${c.cls} ${
				size === "md" ? "h-7 px-3 text-[13px]" : "h-5 px-2 text-[11px]"
			}`}
		>
			<span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
			{c.label}
		</span>
	);
}

const SHIFTS = [
	{ day: "Mon", date: "21", store: "Galerie de la Reine", time: "09:30–13:30", h: "4 h", kind: "am" as Avail },
	{ day: "Tue", date: "22", store: "Grand-Place", time: "10:00–18:00", h: "8 h", kind: "all" as Avail },
	{ day: "Thu", date: "24", store: "Galerie de la Reine", time: "14:00–18:00", h: "4 h", kind: "pm" as Avail },
	{ day: "Sat", date: "26", store: "Grand-Place", time: "10:00–18:00", h: "8 h", kind: "all" as Avail },
];

function Phone() {
	return (
		<div className="w-[300px] rounded-[48px] bg-[#0c0806] p-2.5 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7)]">
			<div className="h-[600px] overflow-hidden rounded-[38px] bg-[#f7f4ef] text-[#1a120d]">
				<div className="flex items-center justify-between px-7 pt-4 text-[12px] font-medium">
					<span className="tabular-nums">9:41</span>
					<span className="h-5 w-20 rounded-full bg-[#0c0806]" />
					<span className="w-8" />
				</div>
				<div className="px-5 pt-6">
					<div className="text-[13px] text-[#7d7166]">My planning</div>
					<div className="mt-0.5 flex items-end justify-between">
						<div className="text-[24px] leading-tight font-medium tracking-[-0.02em]">Week 52</div>
						<div className="pb-1 text-[12px] text-[#7d7166]">21 – 27 Dec</div>
					</div>
				</div>
				<ul className="mt-4 flex flex-col gap-2 px-3">
					{SHIFTS.map((s) => (
						<li key={s.day} className="flex gap-3 rounded-[16px] bg-white p-3">
							<div className="flex w-10 flex-col items-center justify-center rounded-[10px] bg-[#f3efe9] py-1.5">
								<span className="text-[11px] text-[#7d7166]">{s.day}</span>
								<span className="text-[16px] leading-tight font-medium tabular-nums">{s.date}</span>
							</div>
							<div className="min-w-0 flex-1">
								<div className="truncate text-[14px] font-medium">{s.store}</div>
								<div className="mt-0.5 text-[12px] text-[#5f544b] tabular-nums">{s.time}</div>
								<div className="mt-1.5 flex items-center justify-between">
									<Chip kind={s.kind} />
									<span className="text-[12px] text-[#7d7166] tabular-nums">{s.h}</span>
								</div>
							</div>
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}

/* ------------------------------------------------------------------ */
/* How it works: bento                                                */
/* ------------------------------------------------------------------ */

const PICKER: { day: string; pick: Avail }[] = [
	{ day: "Mon 21", pick: "am" },
	{ day: "Tue 22", pick: "all" },
	{ day: "Wed 23", pick: "na" },
	{ day: "Thu 24", pick: "pm" },
	{ day: "Fri 25", pick: "na" },
];

function HowItWorks() {
	return (
		<section id="how" className="scroll-mt-6">
			<div className="mx-auto w-full max-w-[1400px] px-6 pt-40 pb-24 md:px-10 lg:pt-44">
				<div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
					<h2 className="max-w-xl text-[40px] leading-[1.02] font-medium tracking-[-0.03em] md:text-[56px]">
						How a week works
					</h2>
					<p className="max-w-sm text-[16px] leading-[24px] text-[#5f544b]">
						Three steps, once a week. Your availability stays editable until the manager closes the
						week.
					</p>
				</div>

				<div className="mt-12 grid gap-3 lg:grid-cols-3 lg:grid-rows-2">
					{/* 02 big ember card */}
					<article
						className="flex flex-col justify-between gap-10 rounded-[24px] p-6 text-[#fff4ec] md:p-8 lg:col-span-2 lg:row-span-2"
						style={{ background: "linear-gradient(135deg, #7a2410 0%, #b13d17 55%, #c4471b 100%)" }}
					>
						<div className="max-w-md">
							<span className="text-[13px] text-[#f6c3a4] tabular-nums">02</span>
							<h3 className="mt-2 text-[28px] leading-tight font-medium tracking-[-0.02em]">
								Mark your availability
							</h3>
							<p className="mt-2 text-[15px] leading-[24px] text-[#f6c3a4]">
								For each open week, pick morning, afternoon, whole day or not available, and set
								the hours you want to work.
							</p>
						</div>
						<div className="rounded-[16px] bg-[#fdfbf8] p-2 text-[#1a120d]">
							<div className="flex items-center justify-between px-3 py-2 text-[13px]">
								<span className="font-medium">Week 52</span>
								<span className="text-[#7d7166]">Target 24 h</span>
							</div>
							<ul>
								{PICKER.map((r) => (
									<li
										key={r.day}
										className="flex items-center justify-between gap-3 border-t border-[#1a120d]/[0.06] px-3 py-2.5"
									>
										<span className="text-[14px] tabular-nums">{r.day}</span>
										<div className="flex gap-1.5">
											{(["am", "pm", "all", "na"] as Avail[]).map((k) =>
												k === r.pick ? (
													<Chip key={k} kind={k} size="md" />
												) : (
													<span
														key={k}
														className="hidden h-7 items-center rounded-full px-3 text-[13px] text-[#9a9084] sm:inline-flex"
													>
														{CHIP[k].label}
													</span>
												)
											)}
										</div>
									</li>
								))}
							</ul>
						</div>
					</article>

					{/* 01 */}
					<article className="flex flex-col justify-between gap-8 rounded-[24px] bg-[#fdfbf8] p-6 md:p-8">
						<span className="text-[13px] text-[#a0401a] tabular-nums">01</span>
						<div>
							<h3 className="text-[22px] leading-tight font-medium tracking-[-0.02em]">
								Sign in with Google
							</h3>
							<p className="mt-2 text-[15px] leading-[24px] text-[#5f544b]">
								Use your work account. New team members are approved by a manager before their
								first week.
							</p>
						</div>
					</article>

					{/* 03 */}
					<article className="flex flex-col justify-between gap-8 rounded-[24px] bg-[#1a120d] p-6 text-[#fff4ec] md:p-8">
						<div className="flex items-center gap-3 rounded-[12px] bg-white/[0.06] p-3">
							<Mail className="h-[18px] w-[18px] shrink-0 text-[#f6c3a4]" strokeWidth={1.5} />
							<div className="min-w-0 text-[13px]">
								<div className="truncate font-medium">Your planning for week 52</div>
								<div className="truncate text-[#b3a597]">4 shifts · 24 h · Galerie de la Reine, Grand-Place</div>
							</div>
						</div>
						<div>
							<span className="text-[13px] text-[#f6c3a4] tabular-nums">03</span>
							<h3 className="mt-2 text-[22px] leading-tight font-medium tracking-[-0.02em]">
								Get your shifts
							</h3>
							<p className="mt-2 text-[15px] leading-[24px] text-[#b3a597]">
								When the planning is published, your store, dates and times arrive in your inbox.
							</p>
						</div>
					</article>
				</div>
			</div>
		</section>
	);
}

/* ------------------------------------------------------------------ */
/* Install                                                            */
/* ------------------------------------------------------------------ */

function Install() {
	const steps = [
		{ icon: Share, title: "Tap Share", desc: "The share icon at the bottom of Safari" },
		{ icon: SquarePlus, title: "Add to Home Screen", desc: "Scroll the share sheet to find it" },
		{ icon: null, title: "Tap Add", desc: "The Neuhaus icon lands on your Home Screen" },
	];
	return (
		<section id="install" className="scroll-mt-6">
			<div className="mx-auto w-full max-w-[1400px] px-6 md:px-10">
				<div className="grid gap-10 rounded-[28px] bg-[#fdfbf8] p-6 md:p-10 lg:grid-cols-[1fr_1.2fr] lg:gap-16 lg:p-14">
					<div>
						<h2 className="text-[40px] leading-[1.02] font-medium tracking-[-0.03em] md:text-[56px]">
							One tap away
						</h2>
						<p className="mt-4 max-w-sm text-[16px] leading-[24px] text-[#5f544b]">
							Open this page in Safari on your iPhone and add it to your Home Screen. It opens full
							screen, like an app.
						</p>
					</div>
					<ol className="flex flex-col">
						{steps.map((s, i) => (
							<li
								key={s.title}
								className="flex items-center gap-4 border-b border-[#1a120d]/[0.08] py-5 first:pt-0 last:border-b-0 last:pb-0"
							>
								<span className="w-6 text-[13px] text-[#a0401a] tabular-nums">0{i + 1}</span>
								<span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f3efe9]">
									{s.icon ? (
										<s.icon className="h-[18px] w-[18px] text-[#5f544b]" strokeWidth={1.5} />
									) : (
										<Image src="/neuhausSmall.png" alt="" width={22} height={22} />
									)}
								</span>
								<div className="min-w-0">
									<div className="text-[17px] font-medium">{s.title}</div>
									<div className="text-[14px] text-[#5f544b]">{s.desc}</div>
								</div>
							</li>
						))}
					</ol>
				</div>
			</div>
		</section>
	);
}

/* ------------------------------------------------------------------ */
/* Support: editorial paragraph with inline links                     */
/* ------------------------------------------------------------------ */

function InlineLink({ children }: { children: React.ReactNode }) {
	return (
		<Link
			href="/support"
			className="rounded-[10px] px-1 underline decoration-[#a0401a] decoration-2 underline-offset-[6px] transition-colors hover:bg-[#1a120d] hover:text-[#fff4ec] hover:decoration-transparent"
		>
			{children}
		</Link>
	);
}

function Support() {
	return (
		<section id="support" className="scroll-mt-6">
			<div className="mx-auto w-full max-w-[1400px] px-6 py-28 md:px-10 lg:py-36">
				<p className="max-w-4xl text-[28px] leading-[1.3] font-normal tracking-[-0.02em] md:text-[40px]">
					Something broke? <InlineLink>Report a bug</InlineLink>. Something felt clumsy?{" "}
					<InlineLink>Share feedback</InlineLink>. Not sure how it works?{" "}
					<InlineLink>Ask a question</InlineLink>. Reports are shared with your team, and replies land
					right under yours.
				</p>
				<div className="mt-10 flex flex-wrap items-center gap-4">
					<Link
						href="/support"
						className="inline-flex h-12 items-center gap-2 rounded-full bg-[#1a120d] pr-5 pl-6 text-[15px] font-medium text-[#fff4ec] transition-colors hover:bg-[#3a2a20]"
					>
						Open support
						<ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
					</Link>
					<span className="text-[13px] text-[#7d7166]">
						Sign in first. Every report is tied to your account
					</span>
				</div>
			</div>
		</section>
	);
}

/* ------------------------------------------------------------------ */

function GoogleIcon() {
	return (
		<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
			<path
				fill="#4285F4"
				d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
			/>
			<path
				fill="#34A853"
				d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
			/>
			<path
				fill="#FBBC05"
				d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
			/>
			<path
				fill="#EA4335"
				d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
			/>
		</svg>
	);
}
