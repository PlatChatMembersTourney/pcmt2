import type { Match, Event, TeamInfo } from '../../types/types.ts';
import slugify from 'slugify';
import { timeUntil } from '../../utils/datetime.ts';
import { eventLogo } from '../../utils/images.ts';
import { cx } from '../../utils/cx.ts';
import { useNow } from '../../utils/useNow.ts';
import { useTimezone } from '../../utils/useTimezone.ts';
import FantasyLink from '../FantasyLink.tsx';

interface MatchHeaderProps {
	match: Match;
	event: Event;
	teams: Record<string, TeamInfo>;
	round?: string | null; // the bracket round, e.g. "Elimination" - shown after the stage
}

const MatchHeader: React.FC<MatchHeaderProps> = (props) => {
	const { match, event, teams, round } = props;
	// In the visitor's timezone, and the countdown only once loaded - see useTimezone and useNow
	const timezone = useTimezone();
	const now = useNow();
	const date = new Date(match.date);
	const dateText = date.toLocaleDateString('en-US', {
		timeZone: timezone,
		month: 'long',
		day: 'numeric',
		weekday: 'short',
		year: 'numeric',
	});
	const timeText = date.toLocaleTimeString('en-US', {
		timeZone: timezone,
		hour: 'numeric',
		minute: '2-digit',
		timeZoneName: 'short',
	});

	const team1Winner = match.completed && match.score1 > match.score2;

	// Whole percentages that always add up to 100 (rounding both separately can give 101%, e.g. 50.5% and 49.5%)
	const chance = match.winChance;
	const pct1 = chance && Math.round((chance.team1 / (chance.team1 + chance.team2)) * 100);
	const winPct = pct1 === undefined ? undefined : [pct1, 100 - pct1];

	return (
		<div
			className={cx(
				event.showmatch ? 'cool-border-pb' : `cool-border-${event.region}`,
				'vlr-box-shadow bg-shade-100 cool-border-top text-vlr-text-darker dark:text-vlr-text-white relative p-4 sm:p-5'
			)}
		>
			<div className="flex h-9 items-center gap-2">
				<img src={eventLogo(event.showmatch, event.region)} className="h-8 w-8" />
				<div className="flex flex-col">
					<a href={`/events/${event.id}`} className="text-pb flex-1 text-xs leading-4.5 font-bold">
						PCMT: {event.name}
					</a>
					<p className="flex-1 text-xs leading-4.5">{round ? `${match.stage}: ${round}` : match.stage}</p>
				</div>
				<div className="ml-auto flex flex-col text-right">
					<p className="flex-1 text-xs leading-4.5">{dateText}</p>
					<p className="flex-1 text-xs leading-4.5">{timeText}</p>
				</div>
			</div>
			<div className="mt-10 mb-15 flex items-center justify-center">
				<a
					href={`/events/${event.id}/teams/${slugify(match.team1Name, { lower: true })}`}
					className="text-plat-blue-dark dark:text-vlr-text-white w-30 text-right text-base leading-tight font-black md:w-37.5 md:text-xl"
				>
					{match.team1Name}
				</a>
				<div className="ml-3 h-12 w-12 md:ml-5 md:h-18 md:w-18">
					<img src={teams[match.team1].logo} className="h-full w-full object-contain" alt={match.team1Name} />
				</div>
				<div className="flex w-20 flex-col items-center md:w-25">
					{match.completed ? (
						<p className="text-vlr-text-gray text-[10px] uppercase">Final</p>
					) : (
						<p className="text-[10px] text-green-400 uppercase">{now && timeUntil(match.date, now)}</p>
					)}

					<p className="text-base font-medium md:text-3xl">
						{!match.completed ? (
							<span className="text-vlr-text-gray font-normal">–</span>
						) : (
							<>
								<span className={cx(team1Winner && 'text-green-500 dark:text-green-400')}>
									{match.score1}
								</span>
								{' : '}
								<span className={cx(!team1Winner && 'text-green-500 dark:text-green-400')}>
									{match.score2}
								</span>
							</>
						)}
					</p>

					<p className="text-vlr-text-gray text-[10px] uppercase">BO{match.bestOf}</p>
				</div>

				<div className="mr-3 h-12 w-12 md:mr-5 md:h-18 md:w-18">
					<img src={teams[match.team2].logo} className="h-full w-full object-contain" alt={match.team2Name} />
				</div>
				<a
					href={`/events/${event.id}/teams/${slugify(match.team2Name, { lower: true })}`}
					className="text-plat-blue-dark dark:text-vlr-text-white w-30 text-base leading-tight font-black md:w-37.5 md:text-xl"
				>
					{match.team2Name}
				</a>
			</div>
			{/* Bottom line: the veto once played - before that, the bot's predicted series win chances (Elo), and a link
			    to make a pick'em while the fantasy game covers the event */}
			{match.completed ? (
				<p className="text-center text-[11px] leading-normal italic md:text-xs">{match.veto}</p>
			) : (
				<>
					{winPct && (
						<p
							className="text-center text-[11px] leading-normal md:text-xs"
							title="Each team's chance to win the series, predicted from their Elo ratings"
						>
							<span className="text-vlr-text-gray mr-2 text-[10px] uppercase">Win chance</span>
							{match.team1}{' '}
							<span
								className={cx(
									'font-medium',
									winPct[0] > winPct[1] && 'text-green-500 dark:text-green-400'
								)}
							>
								{winPct[0]}%
							</span>
							<span className="text-vlr-text-gray"> · </span>
							<span
								className={cx(
									'font-medium',
									winPct[1] > winPct[0] && 'text-green-500 dark:text-green-400'
								)}
							>
								{winPct[1]}%
							</span>{' '}
							{match.team2}
						</p>
					)}
					{event.fantasy && (
						<p className="mt-1 text-center text-[11px] md:text-xs">
							<FantasyLink page="pickems">Make your pick</FantasyLink>
						</p>
					)}
				</>
			)}
		</div>
	);
};

export default MatchHeader;
