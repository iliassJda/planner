// Landing variant C — "Night shift" (dark, the full week grid as the hero object)
// Preview route only: /preview/c. Remove the app/preview folder before merging.

import Link from "next/link";
import Image from "next/image";
import { Share, SquarePlus, Bug, MessageSquare, HelpCircle, ArrowRight } from "lucide-react";
import { login } from "@/action/authentication";

// bg #0c0b0a · surface #141311 · raised #1c1a17 · hairline white/8
// text #eeeae4 / #a8a197 / #827b71 · gold #e3b25c (accent, rare)

export default function PreviewC() {
	return (
		<div className="min-h-svh bg-[#0c0b0a] font-sans text-[#eeeae4]">
			<Header />
			<Hero />
			<How />
			<InstallAndSupport />
			<footer className="mx-auto flex max-w-[1240px] flex-col gap-2 border-t border-white/[0.08] px-6 py-8 text-[13px] text-[#827b71] sm:flex-row sm:justify-between md:px-8">
				<span>© Plannez · Iliass Jdaoudi</span>
				<span>Built for the Neuhaus student team</span>
			</footer>
		</div>
	);
}

function Header() {
	return (
		<header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#0c0b0a]/85 backdrop-blur-sm">
			<div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between px-6 md:px-8">
				<Link href="/" className="flex items-center gap-2.5">
					<Image src="/neuhausSmall.png" alt="" width={24} height={24} />
					<span className="text-[15px] font-medium">Neuhaus Planner</span>
				</Link>
				<nav className="flex items-center gap-6 text-[14px] text-[#a8a197]">
					<a href="#how" className="hidden transition-colors hover:text-[#eeeae4] sm:inline">How it works</a>
					<a href="#install" className="hidden transition-colors hover:text-[#eeeae4] sm:inline">Install</a>
					<a href="#support" className="hidden transition-colors hover:text-[#eeeae4] sm:inline">Support</a>
					<form action={login}>
						<button type="submit" className="text-[#eeeae4] transition-colors hover:text-[#e3b25c]">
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
		<section className="relative overflow-hidden">
			<div className="mx-auto max-w-[1240px] px-6 pt-20 md:px-8 md:pt-28">
				<div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:items-end">
					<h1 className="text-[44px] leading-[1.02] font-medium tracking-[-0.035em] md:text-[64px]">
						Your week at Neuhaus,
						<br />
						<span className="text-[#827b71]">already planned.</span>
					</h1>
					<div className="lg:pb-3">
						<p className="max-w-md text-[17px] leading-[27px] text-[#a8a197]">
							Mark the days you can work. The manager builds the week across every Brussels store,
							and your shifts arrive in your inbox once it is published.
						</p>
						<div className="mt-6 flex flex-wrap items-center gap-4">
							<form action={login}>
								<button
									type="submit"
									className="inline-flex h-11 items-center gap-3 rounded-[10px] bg-[#eeeae4] px-5 text-[15px] font-medium text-[#0c0b0a] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98]"
								>
									<GoogleIcon />
									Continue with Google
								</button>
							</form>
							<span className="text-[13px] text-[#827b71]">Neuhaus staff only</span>
						</div>
					</div>
				</div>

				<div className="relative mt-16 -mb-24 md:mt-20">
					<WeekWindow />
				</div>
			</div>
			<div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#0c0b0a]" />
		</section>
	);
}

type Cell = { name: string; time: string; you?: boolean };
const DAYS = ["Mon 21", "Tue 22", "Wed 23", "Thu 24", "Fri 25", "Sat 26", "Sun 27"];
const CLOSED = 4; // Fri 25, Christmas

const GRID: { store: string; cells: (Cell[] | null)[] }[] = [
	{
		store: "Galerie de la Reine",
		cells: [
			[{ name: "You", time: "09:30–13:30", you: true }, { name: "Yanis", time: "13:30–18:00" }],
			[{ name: "Imane", time: "10:00–18:00" }],
			[{ name: "Tom", time: "10:00–14:00" }, { name: "Sara", time: "14:00–18:00" }],
			[{ name: "You", time: "14:00–18:00", you: true }, { name: "Imane", time: "10:00–14:00" }],
			null,
			[{ name: "Yanis", time: "10:00–18:00" }, { name: "Sara", time: "12:00–19:00" }],
			[{ name: "Tom", time: "11:00–17:00" }],
		],
	},
	{
		store: "Grand-Place",
		cells: [
			[{ name: "Lotte", time: "10:00–18:00" }],
			[{ name: "You", time: "10:00–18:00", you: true }],
			[{ name: "Imane", time: "10:00–18:00" }, { name: "Yanis", time: "16:00–20:00" }],
			[{ name: "Lotte", time: "10:00–18:00" }],
			null,
			[{ name: "You", time: "10:00–18:00", you: true }, { name: "Tom", time: "12:00–20:00" }],
			[{ name: "Lotte", time: "11:00–19:00" }],
		],
	},
	{
		store: "Avenue Louise",
		cells: [
			[{ name: "Sara", time: "10:00–18:00" }],
			[{ name: "Tom", time: "10:00–14:00" }],
			[{ name: "Lotte", time: "10:00–18:00" }],
			[{ name: "Sara", time: "10:00–18:00" }],
			null,
			[{ name: "Imane", time: "10:00–18:00" }],
			[],
		],
	},
];

function WeekWindow() {
	return (
		<div className="overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#141311] shadow-[0_40px_80px_-40px_rgba(0,0,0,0.8)]">
			{/* window bar */}
			<div className="flex h-12 items-center justify-between border-b border-white/[0.06] px-4">
				<div className="flex items-center gap-3">
					<div className="flex gap-1.5">
						<span className="h-2.5 w-2.5 rounded-full bg-white/15" />
						<span className="h-2.5 w-2.5 rounded-full bg-white/15" />
						<span className="h-2.5 w-2.5 rounded-full bg-white/15" />
					</div>
					<span className="text-[13px] font-medium whitespace-nowrap">Week 52</span>
					<span className="hidden text-[13px] whitespace-nowrap text-[#827b71] sm:inline">21 – 27 December</span>
				</div>
				<span className="inline-flex items-center gap-1.5 rounded-md bg-[#1c1a17] px-2 py-1 text-[12px] text-[#a8a197]">
					<span className="h-1.5 w-1.5 rounded-full bg-[#4cc38a]" />
					Published
				</span>
			</div>

			<div className="overflow-x-auto">
				<table className="w-full min-w-[920px] table-fixed border-collapse text-left">
					<thead>
						<tr className="text-[12px] text-[#827b71]">
							<th className="w-[160px] px-4 py-3 font-normal">Store</th>
							{DAYS.map((d, i) => (
								<th key={d} className={`px-2 py-3 font-normal ${i === CLOSED ? "text-[#5f5951]" : ""}`}>
									{d}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{GRID.map((row) => (
							<tr key={row.store} className="border-t border-white/[0.06] align-top">
								<td className="px-4 py-3 text-[13px] font-medium">{row.store}</td>
								{row.cells.map((cell, i) => (
									<td key={i} className="px-1.5 py-2">
										{cell === null ? (
											<div className="flex h-full min-h-[52px] items-center justify-center rounded-[8px] border border-dashed border-white/[0.08] text-[12px] text-[#5f5951]">
												Closed
											</div>
										) : (
											<div className="flex flex-col gap-1">
												{cell.map((c) => (
													<div
														key={c.name + c.time}
														className={`rounded-[8px] px-2 py-1.5 ${
															c.you
																? "bg-[#e3b25c] text-[#1a1408]"
																: "bg-[#1c1a17] text-[#eeeae4]"
														}`}
													>
														<div className="text-[12px] font-medium">{c.name}</div>
														<div
															className={`font-mono text-[11px] tabular-nums ${
																c.you ? "text-[#3d2f12]" : "text-[#827b71]"
															}`}
														>
															{c.time}
														</div>
													</div>
												))}
											</div>
										)}
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>

			<div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-3 text-[12px] text-[#827b71]">
				<span>3 stores · 6 students</span>
				<span className="font-mono tabular-nums">
					You: <span className="text-[#e3b25c]">24 h</span> of 24 h target
				</span>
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
	na: { label: "N/A", cls: "bg-[#22201d] text-[#827b71]" },
};

function How() {
	return (
		<section id="how" className="scroll-mt-16">
			<div className="mx-auto max-w-[1240px] px-6 pt-48 pb-24 md:px-8">
				<h2 className="text-[36px] leading-[1.05] font-medium tracking-[-0.03em] md:text-[48px]">
					How a week works
				</h2>
				<ol className="mt-12 flex flex-col">
					<Step n="01" title="Sign in with Google" desc="Use your work account. A manager approves new team members before their first week.">
						<div className="inline-flex h-10 items-center gap-3 rounded-[10px] bg-[#eeeae4] px-4 text-[14px] font-medium text-[#0c0b0a]">
							<GoogleIcon />
							Continue with Google
						</div>
					</Step>
					<Step n="02" title="Mark your availability" desc="For each open week, pick morning, afternoon, whole day or not available, and set your target hours.">
						<div className="flex flex-wrap gap-1.5">
							{(["am", "pm", "all", "na"] as Avail[]).map((k) => (
								<span key={k} className={`inline-flex h-8 items-center rounded-[8px] px-3 font-mono text-[13px] ${CHIP[k].cls}`}>
									{CHIP[k].label}
								</span>
							))}
						</div>
					</Step>
					<Step n="03" title="Get your shifts" desc="When the planning is published, your store, dates and times arrive in your inbox.">
						<div className="w-full max-w-[320px] rounded-[10px] border border-white/[0.08] bg-[#141311] px-3 py-2.5 text-[13px]">
							<div className="font-medium">Your planning for week 52</div>
							<div className="text-[#827b71]">4 shifts · 24 h · 2 stores</div>
						</div>
					</Step>
				</ol>
			</div>
		</section>
	);
}

function Step({ n, title, desc, children }: { n: string; title: string; desc: string; children: React.ReactNode }) {
	return (
		<li className="grid gap-6 border-t border-white/[0.08] py-8 md:grid-cols-[64px_1fr_1fr] md:items-center">
			<span className="font-mono text-[13px] text-[#e3b25c] tabular-nums">{n}</span>
			<div>
				<h3 className="text-[20px] font-medium">{title}</h3>
				<p className="mt-1 max-w-md text-[15px] leading-[24px] text-[#a8a197]">{desc}</p>
			</div>
			<div className="md:justify-self-end">{children}</div>
		</li>
	);
}

/* ------------------------------------------------------------------ */

function InstallAndSupport() {
	return (
		<section className="mx-auto grid max-w-[1240px] gap-3 px-6 pb-24 md:px-8 lg:grid-cols-2">
			<div id="install" className="scroll-mt-16 rounded-[16px] border border-white/[0.08] bg-[#141311] p-6 md:p-8">
				<h2 className="text-[28px] leading-tight font-medium tracking-[-0.02em]">Add it to your Home Screen</h2>
				<p className="mt-2 text-[15px] leading-[24px] text-[#a8a197]">In Safari on your iPhone. It then opens full screen, like an app.</p>
				<ol className="mt-8 flex flex-col gap-1">
					{[
						{ icon: Share, t: "Tap Share at the bottom of Safari" },
						{ icon: SquarePlus, t: "Choose Add to Home Screen" },
						{ icon: null, t: "Tap Add, the Neuhaus icon appears" },
					].map((s, i) => (
						<li key={s.t} className="flex h-12 items-center gap-3 rounded-[10px] px-3 odd:bg-[#1c1a17]">
							<span className="w-4 font-mono text-[12px] text-[#827b71]">{i + 1}</span>
							{s.icon ? (
								<s.icon className="h-4 w-4 text-[#a8a197]" strokeWidth={1.5} />
							) : (
								<Image src="/neuhausSmall.png" alt="" width={16} height={16} />
							)}
							<span className="text-[14px]">{s.t}</span>
						</li>
					))}
				</ol>
			</div>

			<div id="support" className="scroll-mt-16 flex flex-col rounded-[16px] border border-white/[0.08] bg-[#141311] p-6 md:p-8">
				<h2 className="text-[28px] leading-tight font-medium tracking-[-0.02em]">Something off?</h2>
				<p className="mt-2 text-[15px] leading-[24px] text-[#a8a197]">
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
							className="group flex h-12 items-center gap-3 rounded-[10px] px-3 transition-colors odd:bg-[#1c1a17] hover:bg-[#24211d]"
						>
							<s.icon className="h-4 w-4 text-[#a8a197]" strokeWidth={1.5} />
							<span className="flex-1 text-[14px]">{s.t}</span>
							<ArrowRight className="h-4 w-4 text-[#827b71] transition-colors group-hover:text-[#e3b25c]" strokeWidth={1.5} />
						</Link>
					))}
				</div>
				<p className="mt-auto pt-6 text-[13px] text-[#827b71]">Sign in first. Every report is tied to your account</p>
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
