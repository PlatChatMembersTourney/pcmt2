// TypeScript format of matches.json
// this is just to help us with writing the code
// (lets us reference the schema quickly)

// One player's stat line on a map or across a whole match
export interface Player {
	Player: string;
	Agent?: string | null;
	'R1.0': number;
	ACS: number;
	K: number;
	D: number;
	A: number;
	PlusMinus: number;
	KAST: number;
	ADR: number;
	'HS%': number;
	FK: number;
	FD: number;
	PlusMinus2: number;
	Rounds?: number; // Only when they played part of the map
}

export interface PlayerStats extends Player {
	'K/D': number;
	Team: string;
	MP: number;
	Rounds: number;
	KPR: number;
	DPR: number;
	FKPR: number;
	FDPR: number;
	KMAX: number;
}

// A player-stats row tagged with the event it's from (for tables that mix events)
// - Combine Seasons rows also list the logos of every team they were on (teams.json)
export type PlayerStatsWithEventId = PlayerStats & { eventId: string; logos?: string[] };

// A team's roster of player stat lines
export interface TeamStats {
	team: string; // short code, e.g. "TL"
	teamName: string; // full name
	players: Player[];
}

// Score of a single map
export interface MapScore {
	name: string; // map name, e.g. "Pearl"
	score1: number;
	score2: number;
}

// One round within a map
export interface Round {
	round: number;
	winner: 0 | 1 | 2; // which team won - 0 for placeholder rounds
	side: 'atk' | 'def';
	endType?: 'Eliminated' | 'Bomb detonated' | 'Bomb defused' | 'Round timer expired'; // how the round ended
	// this only exists on newer data (so may not exist for all games)
}

// Full per-map detail: score, round-by-round, and per-map stats
export interface MapDetail extends MapScore {
	rounds: Round[] | null;
	stats: TeamStats[];
}

// What every match has, played or not
interface MatchBase {
	id: string;
	team1: string;
	team2: string;
	team1Name: string;
	team2Name: string;
	score1: number;
	score2: number;
	bestOf: number;
	date: string; // ISO-ish date string
	stage: string; // e.g. "group-stage", "playoffs"
	winChance?: { team1: number; team2: number }; // the bot's prediction, 0-1 each
	streamLink?:
		| string
		| {
				link: string;
				name: string;
		  }[];
}

// A match that hasn't been played yet - no veto, maps or stats
export interface UpcomingMatch extends MatchBase {
	completed: false;
}

// A played match, with its veto, maps and stats
export interface CompletedMatch extends MatchBase {
	completed: true;
	veto: string; // the veto sequence
	maps: MapScore[];
	combinedStats: TeamStats[]; // whole-match totals per team
	mapDetails: MapDetail[]; // per-map breakdown
}

// Check match.completed before using the stats (TypeScript enforces it)
export type Match = UpcomingMatch | CompletedMatch;

export interface TeamInfo {
	name: string;
	abbr: string;
	logo: string;
	players: string[];
	group?: string; // in grouped events, e.g. "Group Alpha"
}

export interface Event {
	id: string;
	name: string;
	shortName: string;
	showmatch?: boolean;
	season: number;
	region: string;
	path: string;
	status: string;
	desc: string;
	dates: string;
	prize: string;
	fantasy?: boolean; // covered by the fantasy game (fantasy.pcmt.gg) - remove when its season ends
	stages: StageInfo[]; // will be showed in order, last one default
}

export interface StageInfo {
	name: string;
	dates: string;
	format?: Format;
}

export interface Format {
	// gsl: 4-team double-elimination groups, drawn from brackets.json; swiss: drawn from its matches (SwissStage.tsx)
	type: 'round-robin' | 'gsl' | 'swiss' | 'bracket' | 'showmatch';
	groups?: number;
	groupNames?: string[];
	teamsPerGroup?: number;
	// swiss: confirmed pairings with no scheduled match yet, each side a team abbr or a group finish by record, e.g.
	// "Group A 2-1". Hidden once their match is in the data
	pairings?: string[][];
	teamColors?: {
		number: number;
		color: string;
	}[];
}

export type BracketSlot = {
	id?: string; // name for refs to this slot, e.g. "Upper SF #1"
	// team abbrs, top then bottom - null while TBD, or "W:<slot id>" / "L:<slot id>" for that slot's winner/loser
	teams?: [string | null, string | null];
	match?: string; // match id - only needed if the same two teams play each other twice
	placeholders?: [string | null, string | null]; // text shown while that team is null, e.g. "Group Alpha #2" - "" for no text
} | null;

// Hand-written bracket layout - <season>/<region>/brackets.json maps stage name -> BracketLayout
export interface BracketLayout {
	// rounds, left to right - if round 1 has as many slots as round 2, they're joined by straight lines
	// (e.g. top seeds get a bye), otherwise round 1 has twice as many
	upper: BracketSlot[][];
	lower?: BracketSlot[][]; // leave out for single elimination
	final?: BracketSlot[]; // grand final - in single elimination it's drawn as the last upper round
	// optional round labels, left to right - a missing or null entry keeps the default vlr-style name
	names?: {
		upper?: (string | null)[];
		lower?: (string | null)[];
		final?: string;
	};
}

export interface Standing {
	abbr: string;
	name: string;
	matchW: number;
	matchL: number;
	mapW: number;
	mapL: number;
	rndW: number;
	rndL: number;
	rank: number;
	mapDiff: number;
	rndDiff: number;
}

// One map's entry in <season>/<region>/agent-stats.json (map name -> MapAgentStats), generated by pcmt-bot's agents.py
export interface MapAgentStats {
	mapsPlayed: number;
	recordedComps: number; // team-comps (2 per map) with agents recorded - some older games have none
	atkPct: number; // share of rounds won on attack
	defPct: number;
	agents: { agent: string; comps: number; pickPct: number }[]; // comps: team-comps that included the agent; pickPct: out of recordedComps
	teams: Record<string, { team: string; teamName: string; agents: string[] }>; // by team abbr: every agent they played on the map
}

export interface TeamMapStats {
	team: string;
	teamName: string;
	overallAtkPct: number;
	overallDefPct: number;
	maps: MapStat[];
}

export interface MapStat {
	map: string;
	pick: number;
	ban: number;
	played: number;
	won: number;
	winPct: number;
	rounds: number;
	roundsWon: number;
	roundPct: number;
	atkPct: number;
	defPct: number;
}

export interface Flags {
	Teams: Record<string, Record<string, string>>;
	All: Record<string, string>;
	Overrides: Record<string, Record<string, string>>;
}
