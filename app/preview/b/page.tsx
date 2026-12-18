// Landing variant B — "Poster" (light, forest green, giant word behind the phone)
// Preview route only: /preview/b. Remove the app/preview folder before merging.

import Link from "next/link";
import Image from "next/image";
import { Anton, Inter_Tight } from "next/font/google";
import { ArrowRight, Share, SquarePlus } from "lucide-react";
import { login } from "@/action/authentication";

const anton = Anton({ subsets: ["latin"], weight: "400", variable: "--font-anton" });
const tight = Inter_Tight({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-tight" });

// page #f4f2ee · card #ffffff · ink #121a15 / #4d5a52 / #6f7a73
// green #1f3d2b · green-light #2f5a40 · mint #dce8df · gold #b88a3e

const POSTER = "font-[family-name:var(--font-anton)] uppercase";
const OUTLINE: React.CSSProperties = { WebkitTextStroke: "2px #1f3d2b", color: "transparent" };

export default function PreviewB() {
	return (
		<div
			className={`${anton.variable} ${tight.variable} min-h-svh bg-[#f4f2ee] font-[family-name:var(--font-tight)] text-[#121a15]`}
		>
			<Header />
			<Hero />
			<How />
			<Install />
			<Support />
			<footer className="mx-auto flex max-w-[1400px] flex-col gap-2 px-6 py-8 text-[13px] text-[#6f7a73] sm:flex-row sm:justify-between md:px-10">
				<span>© Plannez · Iliass Jdaoudi</span>
				<span>Built for the Neuhaus student team</span>
			</footer>
		</div>
	);
}

function Header() {
	return (
		<header className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-6 md:px-10">
			<Link href="/" className="flex items-center gap-3">
				<span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#1f3d2b]">
					<Image src="/neuhausSmall.png" alt="" width={22} height={22} className="brightness-0 invert" />
				</span>
				<span className="leading-tight">
					<span className="block text-[15px] font-semibold">Neuhaus Planner</span>
					<span className="block text-[12px] text-[#6f7a73]">Student staff · Brussels</span>
				</span>
			</Link>
			<nav className="flex items-center gap-6 text-[14px] text-[#4d5a52]">
				<a href="#how" className="hidden hover:text-[#121a15] md:inline">How it works</a>
				<a href="#install" className="hidden hover:text-[#121a15] md:inline">Install</a>
				<a href="#support" className="hidden hover:text-[#121a15] md:inline">Support</a>
				<form action={login}>
					<button type="submit" className="h-9 rounded-full bg-[#1f3d2b] px-4 font-medium text-white transition-colors hover:bg-[#2f5a40]">
						Sign in
					</button>
				</form>
			</nav>
		</header>
	);
}

/* ------------------------------------------------------------------ */

function Hero() {
	return (
		<section className="px-2 md:px-3">
			<div className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[28px] bg-white">
				{/* top row */}
				<div className="relative z-10 flex items-start justify-between gap-6 px-6 pt-8 md:px-10 md:pt-10">
					<div className="max-w-[320px]">
						<p className="text-[20px] leading-[1.25] font-semibold tracking-[-0.01em] uppercase md:text-[22px]">
							Tell us when you can work. We plan the rest.
						</p>
						<p className="mt-3 text-[14px] leading-[22px] text-[#4d5a52]">
							The weekly planner for Neuhaus student staff. Your store, dates and hours land in
							your inbox.
						</p>
					</div>
					<div className="hidden text-right sm:block">
						<div className={`${POSTER} text-[96px] leading-[0.85] md:text-[128px]`} style={OUTLINE}>
							52
						</div>
						<div className="mt-2 text-[13px] text-[#6f7a73]">Week · 21–27 Dec</div>
					</div>
				</div>

				{/* giant word + phone */}
				<div className="relative mt-6 md:mt-4">
					<div
						className={`${POSTER} pointer-events-none text-center text-[22vw] leading-[0.85] text-[#1f3d2b] select-none lg:text-[min(19vw,270px)]`}
					>
						Your week
					</div>
					<div className="relative z-10 -mt-[12vw] flex justify-center lg:-mt-[150px]">
						<div className="h-[420px] overflow-hidden md:-mb-40 md:h-auto md:overflow-visible">
							<Phone />
						</div>
					</div>

					{/* bottom-left CTA */}
					<div className="relative z-20 px-6 pb-8 md:absolute md:bottom-10 md:left-10 md:p-0">
						<div className="w-full rounded-[20px] bg-[#f4f2ee] p-4 md:w-[280px]">
							<form action={login}>
								<button
									type="submit"
									className="inline-flex h-12 w-full items-center justify-center gap-3 rounded-full bg-[#1f3d2b] text-[15px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#2f5a40] active:scale-[0.98]"
								>
									<span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white">
										<GoogleIcon />
									</span>
									Continue with Google
								</button>
							</form>
							<p className="mt-3 text-center text-[12px] text-[#6f7a73]">
								Neuhaus staff only. Use your work Google account
							</p>
						</div>
					</div>

					{/* bottom-right next shift */}
					<div className="absolute right-10 bottom-10 z-20 hidden w-[260px] rounded-[20px] bg-[#1f3d2b] p-4 text-white md:block">
						<div className="flex items-center justify-between text-[12px]">
							<span className="rounded-full bg-[#b88a3e] px-2.5 py-1 font-medium text-[#121a15]">Next shift</span>
							<span className="text-[#b9cdbf]">Sat 26 Dec</span>
						</div>
						<div className="mt-4 flex items-end justify-between">
							<div>
								<div className="text-[18px] font-medium">Grand-Place</div>
								<div className="text-[13px] text-[#b9cdbf]">8 h with break</div>
							</div>
							<div className={`${POSTER} text-[28px] leading-none`}>10–18</div>
						</div>
					</div>
				</div>
			</div>
		</section>
	);
}

type Avail = "am" | "pm" | "all";
const CHIP: Record<Avail, { label: string; cls: string }> = {
	am: { label: "AM", cls: "bg-[#f6e7c8] text-[#8a5a0b]" },
	pm: { label: "PM", cls: "bg-[#e1e8f3] text-[#2f4f86]" },
	all: { label: "All", cls: "bg-[#dce8df] text-[#1f3d2b]" },
};

const SHIFTS: { day: string; date: string; store: string; time: string; kind: Avail }[] = [
	{ day: "Mon", date: "21", store: "Galerie de la Reine", time: "09:30–13:30", kind: "am" },
	{ day: "Tue", date: "22", store: "Grand-Place", time: "10:00–18:00", kind: "all" },
	{ day: "Thu", date: "24", store: "Galerie de la Reine", time: "14:00–18:00", kind: "pm" },
	{ day: "Sat", date: "26", store: "Grand-Place", time: "10:00–18:00", kind: "all" },
];

function Phone() {
	return (
		<div className="w-[280px] rounded-[46px] bg-[#121a15] p-2.5 shadow-[0_30px_60px_-30px_rgba(18,26,21,0.6)]">
			<div className="h-[560px] overflow-hidden rounded-[36px] bg-[#f4f2ee]">
				<div className="flex justify-center pt-3">
					<span className="h-5 w-20 rounded-full bg-[#121a15]" />
				</div>
				<div className="px-5 pt-5">
					<div className="text-[12px] text-[#6f7a73]">My planning</div>
					<div className={`${POSTER} mt-1 text-[34px] leading-none text-[#1f3d2b]`}>Week 52</div>
				</div>
				<ul className="mt-4 flex flex-col gap-2 px-3">
					{SHIFTS.map((s) => (
						<li key={s.day} className="flex items-center gap-3 rounded-[16px] bg-white p-3">
							<div className="w-9 text-center">
								<div className="text-[11px] text-[#6f7a73]">{s.day}</div>
								<div className={`${POSTER} text-[22px] leading-none`}>{s.date}</div>
							</div>
							<div className="min-w-0 flex-1">
								<div className="truncate text-[14px] font-medium">{s.store}</div>
								<div className="text-[12px] text-[#4d5a52] tabular-nums">{s.time}</div>
							</div>
							<span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${CHIP[s.kind].cls}`}>
								{CHIP[s.kind].label}
							</span>
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}

/* ------------------------------------------------------------------ */

function How() {
	const steps = [
		{ t: "Sign in", d: "One tap with your Google work account. A manager approves new team members." },
		{ t: "Pick your days", d: "Morning, afternoon, whole day or not available, plus the hours you want to work." },
		{ t: "Get your shifts", d: "Once the planning is published, your store, dates and times arrive by email." },
	];
	return (
		<section id="how" className="scroll-mt-6">
			<div className="mx-auto max-w-[1400px] px-6 pt-32 pb-24 md:px-10">
				<h2 className={`${POSTER} text-[56px] leading-[0.9] text-[#1f3d2b] md:text-[96px]`}>How a week works</h2>
				<div className="mt-12 grid border-t-2 border-[#1f3d2b] md:grid-cols-3">
					{steps.map((s, i) => (
						<div
							key={s.t}
							className="border-b border-[#121a15]/10 py-8 md:border-r md:border-b-0 md:px-8 md:first:pl-0 md:last:border-r-0"
						>
							<div className={`${POSTER} text-[88px] leading-[0.85]`} style={OUTLINE}>
								0{i + 1}
							</div>
							<h3 className="mt-6 text-[20px] font-semibold">{s.t}</h3>
							<p className="mt-2 text-[15px] leading-[24px] text-[#4d5a52]">{s.d}</p>
						</div>
					))}
				</div>
			</div>
		</section>
	);
}

function Install() {
	const steps = [
		{ icon: Share, t: "Tap Share", d: "Bottom of Safari" },
		{ icon: SquarePlus, t: "Add to Home Screen", d: "In the share sheet" },
		{ icon: null, t: "Tap Add", d: "The icon lands on your Home Screen" },
	];
	return (
		<section id="install" className="scroll-mt-6 px-2 md:px-3">
			<div className="mx-auto grid max-w-[1400px] gap-10 rounded-[28px] bg-[#1f3d2b] px-6 py-14 text-white md:px-10 lg:grid-cols-[1fr_1.3fr] lg:items-center lg:py-20">
				<div>
					<h2 className={`${POSTER} text-[48px] leading-[0.9] md:text-[72px]`}>On your Home Screen</h2>
					<p className="mt-4 max-w-sm text-[15px] leading-[24px] text-[#b9cdbf]">
						Open this page in Safari on your iPhone. The planner then opens full screen, like an app.
					</p>
				</div>
				<ol className="grid gap-2 sm:grid-cols-3">
					{steps.map((s, i) => (
						<li key={s.t} className="rounded-[20px] bg-white/[0.06] p-5">
							<div className="flex items-center justify-between">
								<span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white">
									{s.icon ? (
										<s.icon className="h-[18px] w-[18px] text-[#1f3d2b]" strokeWidth={1.5} />
									) : (
										<Image src="/neuhausSmall.png" alt="" width={22} height={22} />
									)}
								</span>
								<span className={`${POSTER} text-[32px] leading-none text-[#b88a3e]`}>{i + 1}</span>
							</div>
							<div className="mt-6 text-[16px] font-medium">{s.t}</div>
							<div className="text-[13px] text-[#b9cdbf]">{s.d}</div>
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}

function Support() {
	const rows = [
		{ t: "Report a bug", d: "Something broke or showed the wrong thing" },
		{ t: "Share feedback", d: "Anything clumsy, confusing or slow" },
		{ t: "Ask a question", d: "The answer stays where your team can find it" },
	];
	return (
		<section id="support" className="scroll-mt-6">
			<div className="mx-auto grid max-w-[1400px] gap-10 px-6 py-28 md:px-10 lg:grid-cols-[1fr_1.3fr]">
				<div>
					<h2 className={`${POSTER} text-[56px] leading-[0.9] text-[#1f3d2b] md:text-[96px]`}>Need help?</h2>
					<p className="mt-4 max-w-sm text-[15px] leading-[24px] text-[#4d5a52]">
						Reports are shared with your team, and replies land right under yours. Sign in first,
						every report is tied to your account.
					</p>
				</div>
				<ul className="border-t-2 border-[#1f3d2b]">
					{rows.map((r) => (
						<li key={r.t}>
							<Link
								href="/support"
								className="group flex items-center justify-between gap-6 border-b border-[#121a15]/10 py-6 transition-colors hover:text-[#1f3d2b]"
							>
								<div>
									<div className="text-[22px] font-semibold tracking-[-0.01em]">{r.t}</div>
									<div className="text-[14px] text-[#4d5a52]">{r.d}</div>
								</div>
								<span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#121a15]/15 transition-colors group-hover:border-[#1f3d2b] group-hover:bg-[#1f3d2b] group-hover:text-white">
									<ArrowRight className="h-4 w-4" strokeWidth={1.5} />
								</span>
							</Link>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}

function GoogleIcon() {
	return (
		<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
			<path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
			<path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
			<path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
			<path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
		</svg>
	);
}
