// app/page.tsx — Neuhaus Planner landing
// Previous version: git tag `landing-backup-2026-12-18` (branch `backup/landing-before-redesign`).

import Link from "next/link";
import Image from "next/image";
import { Oswald } from "next/font/google";
import { Share, SquarePlus, Bug, MessageSquare, HelpCircle, ArrowRight } from "lucide-react";
import { login } from "@/action/authentication";

const display = Oswald({
	subsets: ["latin"],
	weight: ["500", "600"],
	variable: "--font-display",
});

// Warm light ramp + one cacao panel + gold accent
// page #f6f1e8 · card #fdfbf7 · raised #eee6d8 · text #1f1b16 / #5e554a / #776e62
// cacao #2b1d15 · on-cacao #f3ebdf / #c4b6a4 · gold #d9b26f (on dark) / #8a6424 (on light)

const DISPLAY = "font-[family-name:var(--font-display)] uppercase";

export default function Home() {
	return (
		<div className={`${display.variable} min-h-svh w-full bg-[#f6f1e8] text-[#1f1b16]`}>
			<Header />

			<main>
				<Hero />
				<HowItWorks />
				<Install />
				<Support />
			</main>

			<footer className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-6 py-8 text-[13px] text-[#776e62] sm:flex-row sm:items-center sm:justify-between md:px-8">
				<span>© Plannez · Iliass Jdaoudi</span>
				<span>Built for the Neuhaus student team</span>
			</footer>
		</div>
	);
}

/* ------------------------------------------------------------------ */

function Header() {
	return (
		<header className="sticky top-0 z-50 border-b border-[#1f1b16]/[0.08] bg-[#f6f1e8]/90 backdrop-blur-sm">
			<div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6 md:px-8">
				<Link href="/" className="flex items-center gap-2.5">
					<Image src="/neuhausSmall.png" alt="" width={28} height={28} />
					<span className="text-[17px] font-medium">Neuhaus Planner</span>
				</Link>
				<nav className="flex items-center gap-6 text-[14px] text-[#5e554a]">
					<a href="#how" className="hidden transition-colors hover:text-[#1f1b16] sm:inline">
						How it works
					</a>
					<a href="#install" className="hidden transition-colors hover:text-[#1f1b16] sm:inline">
						Install
					</a>
					<a href="#support" className="hidden transition-colors hover:text-[#1f1b16] sm:inline">
						Support
					</a>
					<form action={login}>
						<button
							type="submit"
							className="h-9 rounded-[10px] bg-[#1f1b16] px-4 text-[14px] font-medium text-[#f6f1e8] transition-colors hover:bg-[#3a3128] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1b16]"
						>
							Sign in
						</button>
					</form>
				</nav>
			</div>
		</header>
	);
}

/* ------------------------------------------------------------------ */

function Hero() {
	return (
		<section className="px-3 pt-3 md:px-4 md:pt-4">
			<div className="mx-auto grid min-h-[calc(100svh-5rem)] w-full max-w-[1400px] items-center gap-12 overflow-hidden rounded-[28px] bg-[#2b1d15] px-6 py-16 text-[#f3ebdf] md:px-12 lg:grid-cols-[1fr_minmax(0,520px)] lg:gap-16 lg:px-16 lg:py-20">
				<div className="max-w-xl">
					<h1
						className={`${DISPLAY} text-[44px] leading-[1.02] font-semibold md:text-[76px] md:leading-[0.98]`}
					>
						Your availability in.
						<br />
						<span className="text-[#d9b26f]">Your shifts out.</span>
					</h1>
					<p className="mt-6 max-w-[36rem] text-[18px] leading-[28px] text-[#c4b6a4]">
						The weekly planner for Neuhaus student staff. Mark the days you can work, and once the
						week is published your store, dates and hours land in your inbox.
					</p>
					<div className="mt-10 flex flex-col items-start gap-3">
						<form action={login}>
							<button
								type="submit"
								className="inline-flex h-12 items-center gap-3 rounded-[10px] bg-[#f6f1e8] px-5 text-[15px] font-medium text-[#1f1b16] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6f1e8]"
							>
								<GoogleIcon />
								Continue with Google
							</button>
						</form>
						<span className="text-[13px] text-[#a89986]">
							Neuhaus staff only. Use your work Google account
						</span>
					</div>
				</div>

				<WeekPreview />
			</div>
		</section>
	);
}

type Avail = "am" | "pm" | "all" | "na";

const CHIP: Record<Avail, { label: string; dot: string; text: string; bg: string }> = {
	am: { label: "AM", dot: "bg-[#c98a1e]", text: "text-[#8a5a0b]", bg: "bg-[#f6e7c8]" },
	pm: { label: "PM", dot: "bg-[#4a73b5]", text: "text-[#2f4f86]", bg: "bg-[#dfe7f3]" },
	all: { label: "All", dot: "bg-[#4f8a5b]", text: "text-[#33663d]", bg: "bg-[#dcebdc]" },
	na: { label: "N/A", dot: "bg-[#9a9084]", text: "text-[#6f665b]", bg: "bg-[#ece6dc]" },
};

function Chip({ kind }: { kind: Avail }) {
	const c = CHIP[kind];
	return (
		<span
			className={`inline-flex h-6 w-[52px] items-center justify-center gap-1.5 rounded-md font-mono text-[12px] ${c.bg} ${c.text}`}
		>
			<span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
			{c.label}
		</span>
	);
}

const WEEK: { day: string; date: string; avail: Avail; store?: string; time?: string }[] = [
	{ day: "Mon", date: "21", avail: "am", store: "Galerie de la Reine", time: "09:30–13:30" },
	{ day: "Tue", date: "22", avail: "all", store: "Grand-Place", time: "10:00–18:00" },
	{ day: "Wed", date: "23", avail: "na" },
	{ day: "Thu", date: "24", avail: "pm", store: "Galerie de la Reine", time: "14:00–18:00" },
	{ day: "Fri", date: "25", avail: "na" },
	{ day: "Sat", date: "26", avail: "all", store: "Grand-Place", time: "10:00–18:00" },
	{ day: "Sun", date: "27", avail: "pm" },
];

function WeekPreview() {
	return (
		<div className="w-full rounded-[20px] bg-[#fdfbf7] p-2 text-[#1f1b16] shadow-[0_24px_48px_-24px_rgba(0,0,0,0.5)]">
			<div className="flex items-center justify-between px-4 pt-3 pb-4">
				<div>
					<div className="text-[15px] font-medium">Week 52</div>
					<div className="text-[13px] text-[#776e62]">21 – 27 December</div>
				</div>
				<span className="inline-flex items-center gap-1.5 rounded-md bg-[#eee6d8] px-2 py-1 text-[12px] text-[#5e554a]">
					<span className="h-1.5 w-1.5 rounded-full bg-[#4f8a5b]" />
					Published
				</span>
			</div>

			<div className="rounded-[12px] border border-[#1f1b16]/[0.08] bg-white">
				<div className="grid grid-cols-[56px_68px_1fr] items-center gap-3 border-b border-[#1f1b16]/[0.08] px-4 py-2 text-[12px] text-[#776e62]">
					<span>Day</span>
					<span>You said</span>
					<span>Your shift</span>
				</div>
				<ul>
					{WEEK.map((d) => (
						<li
							key={d.day}
							className="grid min-h-11 grid-cols-[56px_68px_1fr] items-center gap-3 border-b border-[#1f1b16]/[0.06] px-4 py-2 last:border-b-0 sm:py-0"
						>
							<span className="text-[14px]">
								{d.day} <span className="font-mono text-[12px] text-[#776e62]">{d.date}</span>
							</span>
							<Chip kind={d.avail} />
							{d.store ? (
								<span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
									<span className="truncate text-[14px]">{d.store}</span>
									<span className="font-mono text-[12px] whitespace-nowrap text-[#5e554a] tabular-nums">
										{d.time}
									</span>
								</span>
							) : (
								<span className="text-[13px] text-[#a39a8e]">—</span>
							)}
						</li>
					))}
				</ul>
			</div>

			<div className="flex items-center justify-between px-4 pt-3 pb-2 text-[13px]">
				<span className="text-[#776e62]">Target 24 h</span>
				<span className="font-mono tabular-nums">
					24 h <span className="text-[#776e62]">scheduled</span>
				</span>
			</div>
		</div>
	);
}

/* ------------------------------------------------------------------ */

function SectionTitle({ children }: { children: React.ReactNode }) {
	return (
		<h2 className={`${DISPLAY} text-[36px] leading-[1.05] font-semibold md:text-[48px]`}>{children}</h2>
	);
}

function HowItWorks() {
	const steps = [
		{
			title: "Sign in with Google",
			desc: "Use your Google work account. New team members are approved by a manager before their first week.",
		},
		{
			title: "Mark your availability",
			desc: "For each open week, pick morning, afternoon, whole day or not available, and set the hours you want to work.",
		},
		{
			title: "Get your shifts",
			desc: "When the planning is published, your store, dates and times arrive in your inbox and on your planning page.",
		},
	];
	return (
		<section id="how" className="scroll-mt-20">
			<div className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-24 md:px-8 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:py-32">
				<div>
					<SectionTitle>How a week works</SectionTitle>
					<p className="mt-4 max-w-sm text-[15px] leading-[24px] text-[#5e554a]">
						Three steps, once a week. Your availability stays editable until the week closes.
					</p>
					<div className="mt-6 flex flex-wrap gap-2">
						<Chip kind="am" />
						<Chip kind="pm" />
						<Chip kind="all" />
						<Chip kind="na" />
					</div>
				</div>
				<ol className="border-t border-[#1f1b16]/[0.12]">
					{steps.map((s, i) => (
						<li
							key={s.title}
							className="grid grid-cols-[40px_1fr] gap-4 border-b border-[#1f1b16]/[0.12] py-6"
						>
							<span className="font-mono text-[13px] text-[#8a6424] tabular-nums">
								{String(i + 1).padStart(2, "0")}
							</span>
							<div>
								<h3 className="text-[18px] font-medium">{s.title}</h3>
								<p className="mt-1 text-[15px] leading-[24px] text-[#5e554a]">{s.desc}</p>
							</div>
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}

/* ------------------------------------------------------------------ */

function Install() {
	const steps = [
		{ icon: Share, title: "Tap Share", desc: "The share icon at the bottom of Safari" },
		{ icon: SquarePlus, title: "Add to Home Screen", desc: "Scroll the share sheet to find it" },
		{ icon: null, title: "Tap Add", desc: "The Neuhaus icon appears on your Home Screen" },
	];
	return (
		<section id="install" className="scroll-mt-20 px-3 md:px-4">
			<div className="mx-auto grid w-full max-w-[1400px] items-center gap-10 rounded-[28px] bg-[#eee6d8] px-6 py-16 md:px-12 lg:grid-cols-2 lg:gap-16 lg:px-16 lg:py-20">
				<div className="max-w-md">
					<SectionTitle>Keep it on your Home Screen</SectionTitle>
					<p className="mt-4 text-[15px] leading-[24px] text-[#5e554a]">
						Open this page in Safari on your iPhone, then follow these three steps. The planner
						opens full screen, like an app.
					</p>
				</div>
				<ol className="flex flex-col gap-2">
					{steps.map((s, i) => (
						<li
							key={s.title}
							className="flex items-center gap-4 rounded-[14px] bg-[#fdfbf7] px-4 py-4"
						>
							<span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#1f1b16]/[0.08] bg-white">
								{s.icon ? (
									<s.icon className="h-[18px] w-[18px] text-[#5e554a]" strokeWidth={1.5} />
								) : (
									<Image src="/neuhausSmall.png" alt="" width={22} height={22} />
								)}
							</span>
							<div className="min-w-0">
								<div className="text-[15px] font-medium">
									<span className="mr-2 font-mono text-[12px] text-[#8a6424]">{i + 1}</span>
									{s.title}
								</div>
								<div className="text-[14px] text-[#5e554a]">{s.desc}</div>
							</div>
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}

/* ------------------------------------------------------------------ */

function Support() {
	const kinds = [
		{
			icon: Bug,
			title: "Report a bug",
			desc: "Something broke or showed the wrong thing. Say what you were doing just before.",
		},
		{
			icon: MessageSquare,
			title: "Share feedback",
			desc: "Anything that felt clumsy, confusing or slow. Small annoyances count.",
		},
		{
			icon: HelpCircle,
			title: "Ask a question",
			desc: "Not sure how something works? The answer stays where your team can find it.",
		},
	];
	return (
		<section id="support" className="scroll-mt-20">
			<div className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-24 md:px-8 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:py-32">
				<div>
					<SectionTitle>Something off?</SectionTitle>
					<p className="mt-4 max-w-sm text-[15px] leading-[24px] text-[#5e554a]">
						Send it straight from the app. Reports are shared with your team, so you can see what
						has already been raised, and replies land right under yours.
					</p>
					<div className="mt-8 flex flex-col items-start gap-2">
						<Link
							href="/support"
							className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#1f1b16] px-5 text-[15px] font-medium text-[#f6f1e8] transition-colors hover:bg-[#3a3128] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1b16]"
						>
							Open support
							<ArrowRight className="h-4 w-4" strokeWidth={1.5} />
						</Link>
						<span className="text-[13px] text-[#776e62]">
							Sign in first. Every report is tied to your account
						</span>
					</div>
				</div>
				<ul className="border-t border-[#1f1b16]/[0.12]">
					{kinds.map((k) => (
						<li
							key={k.title}
							className="grid grid-cols-[40px_1fr] gap-4 border-b border-[#1f1b16]/[0.12] py-6"
						>
							<k.icon className="mt-1 h-[18px] w-[18px] text-[#5e554a]" strokeWidth={1.5} />
							<div>
								<h3 className="text-[18px] font-medium">{k.title}</h3>
								<p className="mt-1 text-[15px] leading-[24px] text-[#5e554a]">{k.desc}</p>
							</div>
						</li>
					))}
				</ul>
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
