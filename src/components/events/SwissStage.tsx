import slugify from 'slugify';
import type { Event, Match, TeamInfo } from '../../types/types.ts';
import { matches as allMatches } from '../../stores/matches.ts';
import { standings as allStandings } from '../../stores/standings.ts';
import { teams as allTeams } from '../../stores/teams.ts';
import { cx } from '../../utils/cx.ts';

const TARGET = 4; // wins to qualify, losses to be eliminated

type WinLoss = { w: number; l: number };
const recordText = ({ w, l }: WinLoss) => `${w}-${l}`;
const byRecord = (a: WinLoss, b: WinLoss) => b.w - a.w || a.l - b.l;

// The GSL groups before this stage
const groupsOf = (event: Event) => event.stages.find((stage) => stage.format?.type === 'gsl')?.format?.groupNames ?? [];

// Each team's starting record, from its group: 2 wins (2-0 or 2-1) start 1-0, 2 losses start 0-1, and null while
// the group is still undecided for them
const startRecords = (event: Event) => {
	const start: { [abbr: string]: WinLoss | null } = {};
	for (const group of groupsOf(event)) {
		for (const row of allStandings[event.id][group] ?? []) {
			start[row.abbr] = row.matchW >= 2 ? { w: 1, l: 0 } : row.matchL >= 2 ? { w: 0, l: 1 } : null;
		}
	}
	return start;
};

// One side of a game: a team, or a group finish nobody has yet (abbr null, e.g. label "Group A 2-1")
type Side = { abbr: string | null; label: string; before: WinLoss };
type Game = { round: number; sides: [Side, Side]; match?: Match }; // no match: a confirmed pairing, not scheduled

// A pairing's side (see Format.pairings) -> its team, once known
const resolveSide = (event: Event, side: string) => {
	const ref = side.match(/^(.+) ([0-2])-([0-2])$/);
	if (!ref) return { abbr: side, label: side };
	const row = allStandings[event.id][ref[1]]?.find((r) => r.matchW === +ref[2] && r.matchL === +ref[3]);
	return {
		abbr: row?.abbr ?? null,
		label: row?.abbr ?? side,
		start: ref[2] === '2' ? { w: 1, l: 0 } : { w: 0, l: 1 },
	};
};

// Plays the stage's matches in date order, then the pairings without a match: each game's round (the teams' n-th
// Swiss game) and the teams' records going into it, then everyone's record now
const playSwiss = (event: Event, matches: Match[], pairings: string[][]) => {
	const start = startRecords(event);
	const records: { [abbr: string]: WinLoss } = {};
	const played: { [abbr: string]: number } = {};
	const record = (abbr: string) => (records[abbr] ??= { ...(start[abbr] ?? { w: 0, l: 0 }) });

	const games: Game[] = [...matches]
		.sort((a, b) => a.date.localeCompare(b.date))
		.map((match) => {
			const { team1, team2 } = match;
			const round = Math.max(played[team1] ?? 0, played[team2] ?? 0) + 1;
			played[team1] = played[team2] = round;
			const sides: Game['sides'] = [
				{ abbr: team1, label: team1, before: { ...record(team1) } },
				{ abbr: team2, label: team2, before: { ...record(team2) } },
			];
			if (match.completed) {
				const team1Won = match.score1 > match.score2;
				record(team1)[team1Won ? 'w' : 'l']++;
				record(team2)[team1Won ? 'l' : 'w']++;
			}
			return { match, round, sides };
		});

	for (const pairing of pairings) {
		const [a, b] = pairing.map((side) => resolveSide(event, side));
		if (matches.some((m) => [m.team1, m.team2].every((abbr) => abbr === a.abbr || abbr === b.abbr))) continue;
		const round = Math.max(...[a, b].map(({ abbr }) => (abbr && played[abbr]) || 0)) + 1;
		const side = ({ abbr, label, start }: ReturnType<typeof resolveSide>): Side => {
			if (abbr) played[abbr] = round;
			return { abbr, label, before: abbr ? { ...record(abbr) } : (start ?? { w: 0, l: 0 }) };
		};
		games.push({ round, sides: [side(a), side(b)] });
	}

	for (const abbr of Object.keys(start)) if (start[abbr]) record(abbr);
	const undecided = Object.keys(start).filter((abbr) => !start[abbr] && !records[abbr]);
	return { games, records, start, undecided };
};

// A game's pool: the record both teams share, or both records for a game between different records (e.g. "3-2 vs 2-3")
const poolName = ({ sides }: Game) => {
	const [a, b] = sides
		.map((side) => side.before)
		.sort(byRecord)
		.map(recordText);
	return a === b ? a : `${a} vs ${b}`;
};

// A small match box, like the bracket's: both teams and the score once played. Links to the match, if there is one
const SwissMatch: React.FC<{ event: Event; game: Game; teams: { [abbr: string]: TeamInfo } }> = ({
	event,
	game: { match, sides },
	teams,
}) => {
	const className = 'border-line flex w-40 flex-col border-t first:border-t-0';
	const rows = sides.map(({ abbr, label }, idx) => {
		const scores = match?.completed ? [match.score1, match.score2] : null;
		const won = scores !== null && scores[idx] > scores[1 - idx];
		return (
			<div className="flex h-7 items-center gap-2 px-2 text-xs" key={idx}>
				<img
					src={(abbr && teams[abbr]?.logo) || '/icons/vlr_team.png'}
					alt=""
					className="h-4 w-4 object-contain"
				/>
				<span className={cx('flex-1 truncate', won ? 'text-main font-bold' : 'text-muted')}>{label}</span>
				<span className={cx(won && 'text-main font-bold')}>{scores ? scores[idx] : '-'}</span>
			</div>
		);
	});
	return match ? (
		<a
			href={`/events/${event.id}/${slugify(match.id)}`}
			className={cx(className, 'hover:bg-vlr-gray-150 dark:hover:bg-vlr-gray-500')}
		>
			{rows}
		</a>
	) : (
		<div className={className}>{rows}</div>
	);
};

// The whole stage: each round's pools as [record, matches, extra matches only played sometimes]. Slots without a
// known game are drawn blank. 16 teams starting 1-0 or 0-1, to 4 wins or losses - round 5 has five teams on 3-2 and five on 2-3, so
// one 3-2 team plays a 2-3 team. If the 2-3 team wins, both end on 3-3 and round 6 needs a third 3-3 match
const SKELETON: [string, number, number?][][] = [
	[
		['1-0', 4],
		['0-1', 4],
	],
	[
		['2-0', 2],
		['1-1', 4],
		['0-2', 2],
	],
	[
		['3-0', 1],
		['2-1', 3],
		['1-2', 3],
		['0-3', 1],
	],
	[
		['3-1', 2],
		['2-2', 3],
		['1-3', 2],
	],
	[
		['3-2', 2],
		['3-2 vs 2-3', 1],
		['2-3', 2],
	],
	[['3-3', 2, 1]],
];
// round 1's pairings come from the group results; later rounds stay blank until they're known
const OPENING_SIDES: { [pool: string]: string[] } = {
	'1-0': ['Group 2-0', 'Group 2-1'],
	'0-1': ['Group 1-2', 'Group 0-2'],
};

// A match box for a pairing that isn't known yet, like the bracket's TBD rows
const PlaceholderMatch: React.FC<{ sides: string[]; faded?: boolean }> = ({ sides, faded }) => (
	<div className={cx('border-line flex w-40 flex-col border-t first:border-t-0', faded && 'opacity-50')}>
		{sides.map((side, idx) => (
			<div className="text-muted flex h-7 items-center gap-2 px-2 text-xs" key={idx}>
				<img src="/icons/vlr_team.png" alt="" className="h-4 w-4 object-contain" />
				{/* '' while the team depends on earlier results: just the icon and the dash */}
				<span className="flex-1 truncate">{side}</span>-
			</div>
		))}
	</div>
);

// A Swiss stage, like a Counter-Strike major's: each round's matches in pools by record, then the standings
// with every team's results round by round. Records start from the GSL groups
const SwissStage: React.FC<{ event: Event; stageName: string }> = ({ event, stageName }) => {
	const teams = allTeams[event.id];
	const { games, records, start, undecided } = playSwiss(
		event,
		allMatches[event.id].filter((match) => match.stage === stageName),
		event.stages.find((stage) => stage.name === stageName)?.format?.pairings ?? []
	);

	// Round 6's third match: null until round 5's 3-2 vs 2-3 is played, then whether the 2-3 team won it
	const crossMatch = games.find((game) => poolName(game) === '3-2 vs 2-3');
	const upset = crossMatch?.match?.completed
		? crossMatch.sides[0].before.w < crossMatch.sides[1].before.w ===
			crossMatch.match.score1 > crossMatch.match.score2
		: null;

	const rounds = SKELETON.map((pools, idx) => {
		const roundGames = games.filter((game) => game.round === idx + 1);
		const slots = pools.map(([name, count, ifNeeded = 0]) => ({
			name,
			games: roundGames.filter((game) => poolName(game) === name),
			count: count + (upset === false ? 0 : ifNeeded),
			sure: upset ? count + ifNeeded : count, // slots past this one are faded: maybe not played
		}));
		// games in a pool the skeleton doesn't have (e.g. an unusual pairing) still show
		const extra = [...new Set(roundGames.map(poolName))].filter((name) => !pools.some(([pool]) => pool === name));
		return [
			...slots,
			...extra.map((name) => {
				const poolGames = roundGames.filter((game) => poolName(game) === name);
				return { name, games: poolGames, count: poolGames.length, sure: poolGames.length };
			}),
		];
	});
	const shownRounds = Math.max(0, ...games.map((game) => game.round)); // columns in the standings

	const standings = Object.entries(records).sort(([, a], [, b]) => byRecord(a, b));
	const rows: [string, WinLoss | null][] = [...standings, ...undecided.map((abbr): [string, null] => [abbr, null])];
	const finished = (status: 'w' | 'l') => standings.filter(([, record]) => record[status] >= TARGET);
	const teamLink = (abbr: string) =>
		`/events/${event.id}/teams/${slugify(teams[abbr]?.name ?? abbr, { lower: true })}`;

	return (
		<div className="flex flex-col">
			<h2 className="section-label mb-3 ml-3">Swiss</h2>
			<div className="bg-vlr-gray-200 dark:bg-vlr-gray-600 overflow-x-auto p-4">
				<div className="flex w-max gap-6">
					{rounds.map((pools, idx) => (
						<div className="flex flex-col gap-3" key={idx}>
							<p className="text-center text-xs font-bold">Round {idx + 1}</p>
							{pools.map(({ name, games: poolGames, count, sure }) => (
								<div className="vlr-box-shadow bg-shade-100" key={name}>
									<p className="border-line text-subtle border-b px-2 py-1 text-center text-[11px] font-bold">
										{name}
									</p>
									{poolGames.map((game) => (
										<SwissMatch
											event={event}
											game={game}
											teams={teams}
											key={game.match?.id ?? game.sides.map((side) => side.label).join()}
										/>
									))}
									{Array.from({ length: Math.max(0, count - poolGames.length) }, (_, n) => (
										<PlaceholderMatch
											sides={(idx === 0 && OPENING_SIDES[name]) || ['', '']}
											faded={poolGames.length + n >= sure}
											key={n}
										/>
									))}
									{count > sure && (
										<p className="border-line text-muted w-40 border-t px-2 py-1 text-[10px] leading-tight">
											The last match is only played if the 2-3 team wins round 5's 3-2 vs 2-3
										</p>
									)}
								</div>
							))}
						</div>
					))}
					{/* teams that are out of the stage, either way */}
					{(['w', 'l'] as const).map((status) => (
						<div className="flex w-40 flex-col gap-3" key={status}>
							<p className="text-center text-xs font-bold">
								{status === 'w' ? 'Qualified' : 'Eliminated'}
							</p>
							<div
								className={cx(
									'vlr-box-shadow bg-shade-100 border-l-3',
									status === 'w' ? 'border-green-400' : 'border-red-400'
								)}
							>
								{finished(status).map(([abbr, record]) => (
									<a
										href={teamLink(abbr)}
										className="border-line flex h-7 items-center gap-2 border-t px-2 text-xs first:border-t-0"
										key={abbr}
									>
										<img src={teams[abbr]?.logo} alt="" className="h-4 w-4 object-contain" />
										<span className="flex-1 truncate">{abbr}</span>
										<span className="text-muted">{recordText(record)}</span>
									</a>
								))}
								{/* an empty row for each of the 8 places still open */}
								{Array.from({ length: Math.max(0, 8 - finished(status).length) }, (_, n) => (
									<PlaceholderMatch sides={['']} key={n} />
								))}
							</div>
						</div>
					))}
				</div>
			</div>
			<p className="text-muted mt-2 ml-3 text-xs">
				Teams start 1-0 (two wins in their group) or 0-1, and each round play a team on the same record.{' '}
				{TARGET} wins and you make the playoffs, {TARGET} losses and you're eliminated.
			</p>

			{/* the standings, once there are games to show - styled like GroupStandingsBox */}
			{games.length > 0 && (
				<>
					<h2 className="section-label mt-6 mb-3 ml-3">Standings</h2>
					<div className="vlr-box-shadow max-w-full self-start overflow-x-auto">
						<table className="[&_th]:border-line [&_td]:border-line border-hidden [&_td]:border [&_th]:border">
							<thead className="dark:bg-vlr-gray-700 text-subtle h-9 bg-neutral-200 text-[10px]">
								<tr>
									<th className="h-9 px-3 text-left text-[11px] font-bold">{stageName}</th>
									<th className="px-3 font-normal uppercase">REC</th>
									<th className="px-3 font-normal uppercase">Start</th>
									{Array.from({ length: shownRounds }, (_, idx) => (
										<th className="px-3 font-normal uppercase" key={idx}>
											R{idx + 1}
										</th>
									))}
								</tr>
							</thead>
							<tbody className="bg-shade-100 text-subtle text-[11px]">
								{rows.map(([abbr, record]) => (
									<tr key={abbr}>
										<td className="h-13">
											<div
												className={cx(
													'flex h-full items-center gap-3 border-l-3 px-3',
													record && record.w >= TARGET
														? 'border-green-400'
														: record && record.l >= TARGET
															? 'border-red-400'
															: 'border-transparent'
												)}
											>
												<img
													className="h-6.25 w-6.25 object-contain"
													src={teams[abbr]?.logo}
													alt=""
												/>
												<div className="whitespace-nowrap">
													<a href={teamLink(abbr)} className="text-pb text-xs font-bold">
														{teams[abbr]?.name ?? abbr}
													</a>
													<p className="text-[10px] uppercase">{event.region}</p>
												</div>
											</div>
										</td>
										<td className="px-3 text-center whitespace-nowrap">
											{record ? (
												<>
													<span className="text-main font-bold">{record.w}</span> -{' '}
													<span className="text-main font-bold">{record.l}</span>
												</>
											) : (
												'TBD'
											)}
										</td>
										<td className="px-3 text-center whitespace-nowrap">
											{start[abbr] ? `${start[abbr].w} - ${start[abbr].l}` : 'TBD'}
										</td>
										{/* each round: the opponent, green for a win and red for a loss */}
										{Array.from({ length: shownRounds }, (_, idx) => {
											const game = games.find(
												({ round, sides }) =>
													round === idx + 1 && sides.some((side) => side.abbr === abbr)
											);
											if (!game) return <td key={idx} />;
											const { match, sides } = game;
											const opponent = sides[sides[0].abbr === abbr ? 1 : 0];
											const won = match && (match.team1 === abbr) === match.score1 > match.score2;
											const logo = (
												<img
													src={
														(opponent.abbr && teams[opponent.abbr]?.logo) ||
														'/icons/vlr_team.png'
													}
													alt={opponent.label}
													title={`vs ${opponent.label}`}
													className="mx-auto h-5 w-5 object-contain"
												/>
											);
											return (
												<td
													key={idx}
													className={cx(
														'px-2 text-center',
														match?.completed && (won ? 'bg-green-500/20' : 'bg-red-500/20')
													)}
												>
													{match ? (
														<a href={`/events/${event.id}/${slugify(match.id)}`}>{logo}</a>
													) : (
														logo
													)}
												</td>
											);
										})}
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</>
			)}
		</div>
	);
};

export default SwissStage;
