// app/page.tsx — Neuhaus Planner landing ("Night shift" in Neuhaus cacao + copper)
// Earlier versions: tag landing-backup-2026-12-18 (original), 35911f9 (cream), 031322a (ember), a74851f (poster + dark variants).

import Link from "next/link";
import Image from "next/image";
import { Share, SquarePlus, Bug, MessageSquare, HelpCircle, ArrowRight, Mail, SquarePen, CalendarCheck, CalendarPlus, ChevronLeft, ChevronRight, FileSpreadsheet, Link2, Bell, CalendarRange } from "lucide-react";
import { login } from "@/action/authentication";
import "./landing.css";
import LandingReveal from "./landing-reveal";

// bg #1a110c · surface #22170f · raised #2c1f16 · hairline white/8
// text #f3ebe3 / #b8a698 / #927f70 · Neuhaus copper #cd7e5f (accent, rare)
// Colours taken from the Neuhaus app icon (public/icon-512.png)

const HERO_LIGHT = "radial-gradient(70% 55% at 50% 0%, #34241a 0%, rgba(26,17,12,0) 100%)";

export default function Home() {
	return (
		<div className="lp-root min-h-svh bg-[#1a110c] font-sans text-[#f3ebe3]">
			<Header />
			<Hero />
			<LandingReveal />
			<How />
			<BothSides />
			<InstallAndSupport />
			<footer className="mx-auto flex max-w-[1240px] flex-col gap-2 border-t border-white/[0.08] px-6 py-8 text-[13px] text-[#927f70] sm:flex-row sm:justify-between md:px-8">
				<span>© Plannez · Iliass Jdaoudi</span>
				<span>Built for the Neuhaus student team</span>
			</footer>
		</div>
	);
}

function Header() {
	return (
		<header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#1a110c]/85 backdrop-blur-sm">
			<div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between px-6 md:px-8">
				<Link href="/" className="flex items-center gap-2.5">
					<Image src="/icon-192.png" alt="" width={28} height={28} className="rounded-[8px]" />
					<span className="text-[15px] font-medium">Neuhaus Planner</span>
				</Link>
				<nav className="flex items-center gap-6 text-[14px] text-[#b8a698]">
					<a href="#how" className="hidden transition-colors hover:text-[#f3ebe3] sm:inline">How it works</a>
					<a href="#install" className="hidden transition-colors hover:text-[#f3ebe3] sm:inline">Install</a>
					<a href="#support" className="hidden transition-colors hover:text-[#f3ebe3] sm:inline">Support</a>
					<form action={login}>
						<button type="submit" className="text-[#f3ebe3] transition-colors hover:text-[#cd7e5f]">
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
		<section className="relative overflow-hidden" style={{ background: HERO_LIGHT }}>
			<div className="mx-auto max-w-[1240px] px-6 pt-20 md:px-8 md:pt-28">
				<div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:items-end">
					<h1 className="lp-rise text-[44px] leading-[1.02] font-medium tracking-[-0.035em] md:text-[64px]">
						Your week at Neuhaus,
						<br />
						<span className="text-[#cd7e5f]">already planned.</span>
					</h1>
					<div className="lg:pb-3">
						<p style={{ "--d": "80ms" } as React.CSSProperties} className="lp-rise max-w-md text-[17px] leading-[27px] text-[#b8a698]">
							Tell us when you can work each week. The manager plans the Brussels stores from it,
							and your shifts appear in the app, ready to add to your phone&apos;s calendar.
						</p>
						<div style={{ "--d": "160ms" } as React.CSSProperties} className="lp-rise mt-6 flex flex-wrap items-center gap-4">
							<form action={login}>
								<button
									type="submit"
									className="inline-flex h-11 items-center gap-3 rounded-[10px] bg-[#f3ebe3] px-5 text-[15px] font-medium text-[#1a110c] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98]"
								>
									<GoogleIcon />
									Continue with Google
								</button>
							</form>
							<span className="text-[13px] text-[#927f70]">Neuhaus staff only</span>
						</div>
					</div>
				</div>

				<div className="lp-window relative mt-16 -mb-24 md:mt-20">
					<WeekWindow />
				</div>
			</div>
			<div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#1a110c]" />
		</section>
	);
}

// Mirrors /planning/[weekLabel]: one card per person, your own first,
// each day showing store and times, with the week's total on the right.
const DAYS = ["Mon 21", "Tue 22", "Wed 23", "Thu 24", "Fri 25", "Sat 26", "Sun 27"];
const CLOSED = 4; // Fri 25, Christmas: nobody is planned

// store colours, after the planning page's own (rose, green, blue), darkened for this page
type StoreKey = "galerie" | "grand" | "louise";
const STORE: Record<StoreKey, { name: string; cls: string; time: string }> = {
	galerie: { name: "Galerie de la Reine", cls: "bg-[#3a2024] text-[#f2c4cb]", time: "text-[#c98f98]" },
	grand: { name: "Grand-Place", cls: "bg-[#1d2e22] text-[#b5e3c3]", time: "text-[#7fb593]" },
	louise: { name: "Avenue Louise", cls: "bg-[#1b2a36] text-[#b3d6ee]", time: "text-[#7fa6c2]" },
};

type Day = { s: StoreKey; t: string } | null;
const TEAM_WEEK: { name: string; you?: boolean; total: string; days: Day[] }[] = [
	{
		name: "You",
		you: true,
		total: "24h",
		days: [{ s: "galerie", t: "09:30–13:30" }, { s: "grand", t: "10:00–18:00" }, null, { s: "galerie", t: "14:00–18:00" }, null, { s: "grand", t: "10:00–18:00" }, null],
	},
	{
		name: "Imane",
		total: "28h",
		days: [null, { s: "galerie", t: "10:00–18:00" }, { s: "grand", t: "10:00–18:00" }, { s: "galerie", t: "10:00–14:00" }, null, { s: "louise", t: "10:00–18:00" }, null],
	},
	{
		name: "Lotte",
		total: "32h",
		days: [{ s: "grand", t: "10:00–18:00" }, null, { s: "louise", t: "10:00–18:00" }, { s: "grand", t: "10:00–18:00" }, null, null, { s: "grand", t: "11:00–19:00" }],
	},
	{
		name: "Tom",
		total: "22h",
		days: [null, { s: "louise", t: "10:00–14:00" }, { s: "galerie", t: "10:00–14:00" }, null, null, { s: "grand", t: "12:00–20:00" }, { s: "galerie", t: "11:00–17:00" }],
	},
];

// wave: left to right by day, rows slightly offset
function cellDelay(row: number, col: number) {
	return 520 + col * 60 + row * 30;
}

function WeekWindow() {
	return (
		<div className="lp-tilt overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#22170f] shadow-[0_40px_80px_-40px_rgba(0,0,0,0.8)]">
			{/* window bar, like the planning page header */}
			<div className="flex h-14 items-center justify-between border-b border-white/[0.06] px-4">
				<div className="flex items-center gap-3">
					<div className="hidden gap-1.5 sm:flex">
						<span className="h-2.5 w-2.5 rounded-full bg-white/15" />
						<span className="h-2.5 w-2.5 rounded-full bg-white/15" />
						<span className="h-2.5 w-2.5 rounded-full bg-white/15" />
					</div>
					<span className="text-[14px] font-medium whitespace-nowrap">Week 52</span>
					<span className="hidden text-[13px] whitespace-nowrap text-[#927f70] sm:inline">21 – 27 December</span>
				</div>
				<div className="flex items-center gap-2">
					<span className="lp-late inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-white/[0.08] px-2.5 text-[12px] text-[#b8a698]">
						<CalendarPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
						Subscribe
					</span>
					<span className="hidden h-8 items-center gap-1 rounded-[8px] border border-white/[0.08] px-2 text-[12px] text-[#927f70] md:inline-flex">
						<ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
						Week 51
					</span>
					<span className="hidden h-8 items-center gap-1 rounded-[8px] border border-white/[0.08] px-2 text-[12px] text-[#927f70] md:inline-flex">
						Week 1
						<ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
					</span>
				</div>
			</div>

			<div className="overflow-x-auto">
				<div className="flex min-w-[920px] flex-col gap-2 p-3">
					<div className="grid grid-cols-[140px_repeat(7,1fr)_64px] gap-1.5 px-1 text-[12px] text-[#927f70]">
						<span />
						{DAYS.map((d, i) => (
							<span key={d} className={`px-1 ${i === CLOSED ? "text-[#7d6a5b]" : ""}`}>
								{d}
							</span>
						))}
						<span className="text-right">Total</span>
					</div>
					{TEAM_WEEK.map((p, r) => (
						<div
							key={p.name}
							className={`grid grid-cols-[140px_repeat(7,1fr)_64px] items-center gap-1.5 rounded-[10px] border p-1.5 ${
								p.you ? "border-[#cd7e5f]/50 bg-[#2a1b13]" : "border-white/[0.06]"
							}`}
						>
							<span className="flex items-center gap-2 px-1.5 text-[13px] font-medium">
								<span
									className={`grid h-6 w-6 place-items-center rounded-full text-[10px] ${
										p.you ? "bg-[#cd7e5f] text-[#1f140e]" : "bg-[#35261b] text-[#b8a698]"
									}`}
								>
									{p.name.slice(0, 2)}
								</span>
								{p.name}
							</span>
							{p.days.map((d, i) => (
								<div
									key={i}
									style={{ "--d": `${cellDelay(r, i)}ms` } as React.CSSProperties}
									className={`lp-cell min-h-[44px] rounded-[8px] px-2 py-1.5 ${d ? STORE[d.s].cls : "bg-white/[0.02]"}`}
								>
									{d && (
										<>
											<div className="font-mono text-[11px] font-medium tabular-nums">{d.t}</div>
											<div className={`truncate text-[11px] ${STORE[d.s].time}`}>{STORE[d.s].name}</div>
										</>
									)}
								</div>
							))}
							<span className={`pr-2 text-right font-mono text-[12px] tabular-nums ${p.you ? "text-[#cd7e5f]" : "text-[#b8a698]"}`}>
								{p.total}
							</span>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}

/* ------------------------------------------------------------------ */

type Avail = "am" | "pm" | "all" | "na";
const CHIP: Record<Avail, { label: string; cls: string }> = {
	am: { label: "AM", cls: "bg-[#3a2e17] text-[#e8c27a]" },
	pm: { label: "PM", cls: "bg-[#1c2a3d] text-[#9fbbe3]" },
	all: { label: "All", cls: "bg-[#1b2e22] text-[#8fcfa2]" },
	na: { label: "N/A", cls: "bg-[#2c1f16] text-[#927f70]" },
};

function How() {
	return (
		<section id="how" className="scroll-mt-16">
			<div className="mx-auto max-w-[1240px] px-6 pt-36 pb-20 md:px-8">
				<h2 data-reveal className="text-[36px] leading-[1.05] font-medium tracking-[-0.03em] md:text-[48px]">
					How a week works
				</h2>
				<ol className="mt-12 flex flex-col">
					<Step i={0} n="01" title="Sign in with Google" desc="Use your Google account. A manager approves new accounts before you can see the planning.">
						<form action={login}>
							<button
								type="submit"
								className="inline-flex h-10 items-center gap-3 rounded-[10px] bg-[#f3ebe3] px-4 text-[14px] font-medium text-[#1a110c] transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98]"
							>
								<GoogleIcon />
								Continue with Google
							</button>
						</form>
					</Step>
					<Step i={1} n="02" title="Mark your availability" desc="For each week the manager opens, pick morning, afternoon, whole day or not available, and say how many hours you would like.">
						<div className="flex flex-wrap gap-1.5">
							{(["am", "pm", "all", "na"] as Avail[]).map((k) => (
								<span key={k} className={`inline-flex h-8 items-center rounded-[8px] px-3 font-mono text-[13px] ${CHIP[k].cls}`}>
									{CHIP[k].label}
								</span>
							))}
						</div>
					</Step>
					<Step i={2} n="03" title="Get your shifts" desc="Once the manager saves the week, you see the whole team's planning, yours first. Subscribe once to get your shifts in your calendar.">
						<div className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-white/[0.08] bg-[#22170f] px-4 text-[14px]">
							<CalendarPlus className="h-4 w-4 text-[#b8a698]" strokeWidth={1.5} />
							Subscribe to your calendar
						</div>
					</Step>
				</ol>
			</div>
		</section>
	);
}

function Step({ i, n, title, desc, children }: { i: number; n: string; title: string; desc: string; children: React.ReactNode }) {
	return (
		<li data-reveal style={{ "--d": `${i * 90}ms` } as React.CSSProperties} className="grid gap-6 border-t border-white/[0.08] py-8 md:grid-cols-[64px_1fr_1fr] md:items-center">
			<span className="font-mono text-[13px] text-[#cd7e5f] tabular-nums">{n}</span>
			<div>
				<h3 className="text-[20px] font-medium">{title}</h3>
				<p className="mt-1 max-w-md text-[15px] leading-[24px] text-[#b8a698]">{desc}</p>
			</div>
			<div className="md:justify-self-end">{children}</div>
		</li>
	);
}

/* ------------------------------------------------------------------ */

// the dashboard's weekly template: it fits the "You" row in the hero
const TEMPLATE: { day: string; a: Avail }[] = [
	{ day: "Monday", a: "all" },
	{ day: "Tuesday", a: "all" },
	{ day: "Wednesday", a: "na" },
	{ day: "Thursday", a: "pm" },
	{ day: "Friday", a: "na" },
	{ day: "Saturday", a: "all" },
	{ day: "Sunday", a: "na" },
];

const TEAM: { name: string; days: (Avail | null)[] }[] = [
	{ name: "Imane", days: ["am", "all", "all", "am", null, "all", "na"] },
	{ name: "Lotte", days: ["all", "na", "all", "all", null, "pm", "all"] },
	{ name: "Sara", days: ["all", "na", "pm", "all", null, "all", "na"] },
	{ name: "Tom", days: ["na", "am", "am", "na", null, "pm", "all"] },
	{ name: "Yanis", days: ["pm", "na", "pm", "na", null, "all", "na"] },
];

function BothSides() {
	return (
		<section className="mx-auto max-w-[1240px] px-6 pb-24 md:px-8">
			<div data-reveal className="max-w-2xl">
				<h2 className="text-[36px] leading-[1.05] font-medium tracking-[-0.03em] md:text-[48px]">
					Both sides of the counter
				</h2>
				<p className="mt-3 text-[17px] leading-[27px] text-[#b8a698]">
					Everyone sees the same planning, with their own row first. Managers also see who is available and build the week from it.
				</p>
			</div>

			<div className="mt-12 grid gap-3 lg:grid-cols-[1fr_1.35fr]">
				{/* student */}
				<div data-reveal className="flex flex-col rounded-[16px] border border-white/[0.08] bg-[#22170f] p-6 md:p-8">
					<span className="text-[13px] text-[#927f70]">For students</span>
					<h3 className="mt-1 text-[24px] leading-tight font-medium tracking-[-0.02em]">Fill in once, reuse every week</h3>

					<div className="mt-6 flex items-center gap-3 rounded-[10px] border border-white/[0.08] bg-[#2c1f16] px-3 py-2.5">
						<Mail className="h-4 w-4 shrink-0 text-[#cd7e5f]" strokeWidth={1.5} />
						<div className="min-w-0 flex-1 text-[13px]">
							<div className="truncate font-medium">Availability filled in for Week 52</div>
							<div className="truncate text-[#927f70]">Your weekly template was applied. Review it if needed</div>
						</div>
					</div>

					<div className="mt-3 rounded-[10px] border border-white/[0.08]">
						<div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-2.5 text-[13px]">
							<span className="font-medium">Weekly template</span>
							<span className="font-mono text-[#b8a698] tabular-nums">24h / week</span>
						</div>
						<ul className="grid grid-cols-7 gap-1 p-2">
							{TEMPLATE.map((t) => (
								<li key={t.day} className="flex flex-col items-center gap-1.5">
									<span className="text-[11px] text-[#927f70]">{t.day.slice(0, 2)}</span>
									<span className={`inline-flex h-7 w-full max-w-10 items-center justify-center rounded-[6px] font-mono text-[10px] ${CHIP[t.a].cls}`}>
										{CHIP[t.a].label}
									</span>
								</li>
							))}
						</ul>
					</div>
					<div className="mt-auto flex items-center justify-between gap-4 pt-6 text-[13px]">
						<span className="text-[#b8a698]">Auto-fill new weeks</span>
						<span aria-hidden className="relative h-5 w-9 rounded-full bg-[#cd7e5f]">
							<span className="absolute top-0.5 right-0.5 h-4 w-4 rounded-full bg-[#1f140e]" />
						</span>
					</div>
				</div>

				{/* manager */}
				<div data-reveal style={{ "--d": "120ms" } as React.CSSProperties} className="flex flex-col rounded-[16px] border border-white/[0.08] bg-[#22170f] p-6 md:p-8">
					<span className="text-[13px] text-[#927f70]">For managers</span>
					<h3 className="mt-1 text-[24px] leading-tight font-medium tracking-[-0.02em]">Everyone&apos;s week at a glance</h3>

					<div className="mt-6 overflow-x-auto rounded-[10px] border border-white/[0.08]">
						<table className="w-full min-w-[300px] border-collapse text-left">
							<thead>
								<tr className="text-[11px] text-[#927f70]">
									<th className="px-3 py-2 font-normal">Week 52</th>
									{DAYS.map((d, i) => (
										<th key={d} className={`px-0.5 py-2 text-center font-normal ${i === CLOSED ? "text-[#6b594b]" : ""}`}>
											{d.slice(0, 2)}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{TEAM.map((m) => (
									<tr key={m.name} className="border-t border-white/[0.06]">
										<td className="px-3 py-1.5 text-[13px]">{m.name}</td>
										{m.days.map((a, i) => (
											<td key={i} className="px-0.5 py-1.5 text-center">
												{a === null ? (
													<span className="text-[11px] text-[#6b594b]">–</span>
												) : (
													<span className={`inline-flex h-6 w-8 items-center justify-center rounded-[6px] font-mono text-[10px] ${CHIP[a].cls}`}>
														{CHIP[a].label}
													</span>
												)}
											</td>
										))}
									</tr>
								))}
							</tbody>
						</table>
					</div>

					<ul className="mt-6 grid gap-x-6 gap-y-3 text-[14px] sm:grid-cols-2">
						{[
							{ icon: CalendarRange, t: "Open a week for availability" },
							{ icon: CalendarCheck, t: "Draft the week from availability" },
							{ icon: SquarePen, t: "Edit any day: shift or absence" },
							{ icon: Bell, t: "See when someone changes their availability" },
							{ icon: FileSpreadsheet, t: "Export the week to Excel" },
							{ icon: Link2, t: "Copy a link to the week" },
						].map((f) => (
							<li key={f.t} className="flex items-center gap-2.5">
								<f.icon className="h-4 w-4 shrink-0 text-[#b8a698]" strokeWidth={1.5} />
								<span>{f.t}</span>
							</li>
						))}
					</ul>
				</div>
			</div>
		</section>
	);
}

/* ------------------------------------------------------------------ */

function InstallAndSupport() {
	return (
		<section className="mx-auto grid max-w-[1240px] gap-3 px-6 pb-24 md:px-8 lg:grid-cols-2">
			<div id="install" data-reveal className="scroll-mt-16 rounded-[16px] border border-white/[0.08] bg-[#22170f] p-6 md:p-8">
				<h2 className="text-[28px] leading-tight font-medium tracking-[-0.02em]">Add it to your Home Screen</h2>
				<p className="mt-2 text-[15px] leading-[24px] text-[#b8a698]">In Safari on your iPhone. It then opens full screen, like an app.</p>
				<ol className="mt-8 flex flex-col gap-1">
					{[
						{ icon: Share, t: "Tap Share at the bottom of Safari" },
						{ icon: SquarePlus, t: "Choose Add to Home Screen" },
						{ icon: null, t: "Tap Add, the Neuhaus icon appears" },
					].map((s, i) => (
						<li key={s.t} className="flex h-12 items-center gap-3 rounded-[10px] bg-[#2c1f16] px-3">
							<span className="w-4 font-mono text-[12px] text-[#927f70]">{i + 1}</span>
							{s.icon ? (
								<s.icon className="h-4 w-4 text-[#b8a698]" strokeWidth={1.5} />
							) : (
								<Image src="/neuhausSmall.png" alt="" width={16} height={16} />
							)}
							<span className="text-[14px]">{s.t}</span>
						</li>
					))}
				</ol>
			</div>

			<div id="support" data-reveal style={{ "--d": "120ms" } as React.CSSProperties} className="scroll-mt-16 flex flex-col rounded-[16px] border border-white/[0.08] bg-[#22170f] p-6 md:p-8">
				<h2 className="text-[28px] leading-tight font-medium tracking-[-0.02em]">Something off?</h2>
				<p className="mt-2 text-[15px] leading-[24px] text-[#b8a698]">
					Reports are shared with your team, and replies land right under yours.
				</p>
				<div className="mt-8 flex flex-col gap-1">
					{[
						{ icon: Bug, t: "Report a bug" },
						{ icon: MessageSquare, t: "Share feedback" },
						{ icon: HelpCircle, t: "Ask a question" },
					].map((s) => (
						<Link
							key={s.t}
							href="/support"
							className="group flex h-12 items-center gap-3 rounded-[10px] bg-[#2c1f16] px-3 transition-colors hover:bg-[#35261b]"
						>
							<s.icon className="h-4 w-4 text-[#b8a698]" strokeWidth={1.5} />
							<span className="flex-1 text-[14px]">{s.t}</span>
							<ArrowRight className="h-4 w-4 text-[#927f70] transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-[#cd7e5f]" strokeWidth={1.5} />
						</Link>
					))}
				</div>
				<p className="mt-auto pt-6 text-[13px] text-[#927f70]">Sign in first. Every report is tied to your account</p>
			</div>
		</section>
	);
}

function GoogleIcon() {
	return (
		<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
			<path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
			<path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
			<path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
			<path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
		</svg>
	);
}
