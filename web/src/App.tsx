import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { fetchOutlook } from './api';
import { headshots, teamColor, teamLogo } from './nba';
import type {
  Analysis,
  Availability,
  Injury,
  InjuryStatus,
  Opponent,
  Outlook,
  ProjectedStat,
  Projection,
  Schedule,
  Splits,
  StatLine,
} from './types';

type Phase =
  | { kind: 'idle' }
  | { kind: 'loading'; query: string; startedAt: number }
  | { kind: 'error'; query: string; message: string }
  | { kind: 'done'; outlook: Outlook };

const EXAMPLES = ['Nikola Jokic', 'Victor Wembanyama', 'Shai Gilgeous-Alexander', 'Joel Embiid'];

export function App() {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    const player = new URLSearchParams(window.location.search).get('player');
    if (player) search(player);
  }, []);

  async function search(query: string) {
    const name = query.trim();
    if (!name) return;
    window.history.replaceState(null, '', `?player=${encodeURIComponent(name)}`);
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setPhase({ kind: 'loading', query: name, startedAt: Date.now() });
    try {
      const outlook = await fetchOutlook(name, current.signal);
      setPhase({ kind: 'done', outlook });
    } catch (error) {
      if (current.signal.aborted) return;
      setPhase({ kind: 'error', query: name, message: (error as Error).message });
    }
  }

  return (
    <div className="min-h-screen">
      <SearchBar busy={phase.kind === 'loading'} onSearch={search} />
      <main className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <Body phase={phase} onSearch={search} />
      </main>
    </div>
  );
}

function Body({ phase, onSearch }: { phase: Phase; onSearch: (query: string) => void }) {
  switch (phase.kind) {
    case 'idle':
      return <Welcome onSearch={onSearch} />;
    case 'loading':
      return <Loading query={phase.query} startedAt={phase.startedAt} />;
    case 'error':
      return <Failure query={phase.query} message={phase.message} />;
    case 'done':
      return <Report outlook={phase.outlook} />;
  }
}

function SearchBar({ busy, onSearch }: { busy: boolean; onSearch: (query: string) => void }) {
  const [query, setQuery] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    onSearch(query);
  }

  return (
    <header className="border-b border-line bg-panel">
      <form
        onSubmit={submit}
        className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:px-6"
      >
        <span className="w-full font-display text-2xl font-black tracking-tight sm:w-auto">
          Probable score
        </span>
        <label htmlFor="player" className="sr-only">
          Player name
        </label>
        <input
          id="player"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Any active NBA player"
          autoComplete="off"
          className="min-w-0 flex-1 rounded-md border border-line bg-white px-3 py-2 text-base"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-ink px-4 py-2 font-semibold text-white disabled:opacity-60"
        >
          Get outlook
        </button>
      </form>
    </header>
  );
}

function Welcome({ onSearch }: { onSearch: (query: string) => void }) {
  return (
    <section className="py-20">
      <h1 className="font-display text-6xl leading-none font-black sm:text-8xl">
        How will he play next game?
      </h1>
      <p className="mt-5 max-w-xl text-lg text-muted">
        Type a player. You get his form, health, the opponent's defense, who will likely guard
        him and a projected line for his next game.
      </p>
      <div className="mt-8 flex flex-wrap gap-2">
        {EXAMPLES.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => onSearch(name)}
            className="rounded-full border border-line bg-panel px-4 py-1.5 font-medium hover:border-ink"
          >
            {name}
          </button>
        ))}
      </div>
    </section>
  );
}

function Loading({ query, startedAt }: { query: string; startedAt: number }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  return (
    <section className="py-20" aria-live="polite">
      <p className="font-display text-5xl font-black">Scouting {query}</p>
      <p className="mt-3 text-muted">
        Pulling game logs, the schedule, injury reports and team defense. This usually takes
        20 to 40 seconds. {seconds}s so far.
      </p>
      <div className="mt-6 h-1.5 max-w-md overflow-hidden rounded-full bg-line">
        <div className="h-full w-1/3 animate-[pulse_1.2s_ease-in-out_infinite] rounded-full bg-ink" />
      </div>
    </section>
  );
}

function Failure({ query, message }: { query: string; message: string }) {
  return (
    <section className="py-20" role="alert">
      <p className="font-display text-5xl font-black">No outlook for {query}</p>
      <p className="mt-3 max-w-xl text-lg">{message}</p>
      <p className="mt-2 text-muted">Check the spelling, or use the player's full name.</p>
    </section>
  );
}

function Report({ outlook }: { outlook: Outlook }) {
  const { analysis } = outlook;
  return (
    <article className="pt-6">
      <NameCorrection player={analysis.player} />
      <Hero analysis={analysis} />
      <StatusStrip analysis={analysis} />
      <ProjectionSection projection={analysis.projection} season={analysis.averages.season} />
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <OverviewText text={outlook.overview} />
        <DefenseCard opponent={analysis.opponent} />
      </div>
      <FormTable averages={analysis.averages} />
      <SplitsTable splits={analysis.splits} opponent={analysis.next_game.opponent_nickname} />
      <AvailabilitySection availability={analysis.availability} schedule={analysis.schedule} />
      <InjuryLists opponent={analysis.opponent} analysis={analysis} />
    </article>
  );
}

function NameCorrection({ player }: { player: Analysis['player'] }) {
  if (player.name_match !== 'closest') return null;
  return (
    <p className="mb-3 text-muted">
      Showing {player.name}. You searched for “{player.searched_as}”.
    </p>
  );
}

function Hero({ analysis }: { analysis: Analysis }) {
  const { player, next_game: game } = analysis;
  const tipoff = new Date(game.tipoff_utc).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <section
      className="relative isolate grid overflow-hidden rounded-xl text-white sm:grid-cols-[1.35fr_1fr]"
      style={{ background: teamColor(game.opponent_abbr) }}
    >
      <div
        className="relative flex min-h-80 flex-col justify-end sm:flex-row sm:items-end sm:[clip-path:polygon(0_0,100%_0,88%_100%,0_100%)]"
        style={{ background: teamColor(player.team_abbr) }}
      >
        <img
          src={teamLogo(player.team_abbr)}
          alt=""
          className="pointer-events-none absolute -top-10 -left-10 w-72 opacity-15"
        />
        <Headshot
          key={player.player_id}
          playerId={player.player_id}
          name={player.name}
          className="relative z-10 order-last w-64 shrink-0 self-center sm:order-none sm:w-80 sm:self-end"
        />
        <div className="relative z-10 px-6 pt-8 pb-2 sm:px-0 sm:pt-0 sm:pr-14 sm:pb-6">
          <p className="font-medium text-white/80">
            {player.team_name}, {player.position}, {player.height}
          </p>
          <h1 className="font-display text-5xl leading-[0.9] font-black sm:text-7xl">
            {player.name}
          </h1>
        </div>
      </div>
      <div className="flex flex-col justify-center gap-3 p-6 sm:pl-2">
        <p className="font-display text-3xl font-extrabold">{game.home ? 'vs' : 'at'}</p>
        <div className="flex items-center gap-4">
          <img src={teamLogo(game.opponent_abbr)} alt="" className="h-20 w-20" />
          <div>
            <p className="font-display text-4xl leading-none font-black">{game.opponent_name}</p>
            <p className="text-white/80">{game.opponent_record} this season</p>
          </div>
        </div>
        <p className="font-medium">{tipoff}</p>
        <p className="text-white/80">
          {game.arena}
          {game.label ? `, ${game.label}` : ''}
        </p>
      </div>
    </section>
  );
}

function Headshot({
  playerId,
  name,
  className,
}: {
  playerId: number;
  name: string;
  className: string;
}) {
  const sources = headshots(playerId);
  const [index, setIndex] = useState(0);

  if (index >= sources.length) {
    return (
      <div
        className={`${className} flex aspect-[1040/760] items-center justify-center font-display text-5xl font-black opacity-40`}
        aria-hidden
      >
        {initials(name)}
      </div>
    );
  }
  return (
    <img
      src={sources[index]}
      alt={name}
      onError={() => setIndex(index + 1)}
      className={`${className} aspect-[1040/760] object-cover object-top`}
    />
  );
}

function StatusStrip({ analysis }: { analysis: Analysis }) {
  const { projection, schedule, availability } = analysis;
  const confidence = projection.expected_to_play && projection.stats ? projection.confidence : '—';
  return (
    <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
      <StripItem label="Injury report">
        <HealthBadge status={analysis.injury_status} />
      </StripItem>
      <StripItem label="Confidence">
        <span className="capitalize">{confidence}</span>
      </StripItem>
      <StripItem label="Rest">{restLabel(schedule)}</StripItem>
      <StripItem label="Games played">
        {availability.games_played} of {availability.team_games}
      </StripItem>
    </dl>
  );
}

function StripItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-panel px-4 py-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold">{children}</dd>
    </div>
  );
}

function HealthBadge({ status }: { status: InjuryStatus }) {
  if (!status.listed) return <span className="text-healthy">Healthy</span>;
  const color = status.status.toLowerCase() === 'out' ? 'text-out' : 'text-doubt';
  return (
    <span className={color}>
      {status.status}
      {status.injury ? `, ${status.injury.toLowerCase()}` : ''}
    </span>
  );
}

function ProjectionSection({ projection, season }: { projection: Projection; season: StatLine }) {
  if (!projection.expected_to_play) {
    return (
      <section className="mt-10 rounded-lg border-l-4 border-out bg-panel p-6">
        <h2 className="font-display text-4xl font-black">Not expected to play</h2>
        <p className="mt-2 max-w-2xl">{projection.reason}</p>
      </section>
    );
  }
  if (!projection.stats) {
    return (
      <section className="mt-10 rounded-lg bg-panel p-6">
        <h2 className="font-display text-4xl font-black">No projection</h2>
        <p className="mt-2">{projection.reason}</p>
      </section>
    );
  }

  const { stats } = projection;
  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-4xl font-black">Projected line</h2>
        <p className="text-muted">About {stats.minutes.expected} minutes</p>
      </div>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <RangeRow label="Points" stat={stats.pts} seasonAverage={season.pts} />
        <RangeRow label="Rebounds" stat={stats.reb} seasonAverage={season.reb} />
        <RangeRow label="Assists" stat={stats.ast} seasonAverage={season.ast} />
        <RangeRow label="Threes made" stat={stats.fg3m} seasonAverage={season.fg3m} />
      </div>
      <FactorList factors={projection.factors} />
    </section>
  );
}

function RangeRow({
  label,
  stat,
  seasonAverage,
}: {
  label: string;
  stat: ProjectedStat;
  seasonAverage?: number;
}) {
  const scale = Math.max(stat.high, seasonAverage ?? 0) * 1.15 || 1;
  const position = (value: number) => `${(value / scale) * 100}%`;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="font-semibold">{label}</span>
        <span className="font-display text-5xl leading-none font-black">{stat.expected}</span>
      </div>
      <div className="relative mt-3 h-3 rounded-full bg-line" aria-hidden>
        <div
          className="absolute h-full rounded-full bg-ink/25"
          style={{ left: position(stat.low), width: position(stat.high - stat.low) }}
        />
        <div
          className="absolute -top-1 h-5 w-1.5 -translate-x-1/2 rounded-full bg-ink"
          style={{ left: position(stat.expected) }}
        />
        <SeasonTick seasonAverage={seasonAverage} position={position} />
      </div>
      <p className="mt-2 text-sm text-muted">
        Likely {stat.low} to {stat.high}. Season average {seasonAverage ?? '—'}.
      </p>
    </div>
  );
}

function SeasonTick({
  seasonAverage,
  position,
}: {
  seasonAverage?: number;
  position: (value: number) => string;
}) {
  if (seasonAverage === undefined) return null;
  return (
    <div
      className="absolute top-full mt-0.5 h-2 w-0.5 -translate-x-1/2 bg-muted"
      style={{ left: position(seasonAverage) }}
    />
  );
}

function FactorList({ factors }: { factors: Record<string, number> }) {
  const labels: Record<string, string> = {
    defense: 'Opponent defense',
    pace: 'Game pace',
    rest: 'Rest',
    minutes: 'Minutes load',
  };
  return (
    <ul className="mt-6 flex flex-wrap gap-2 text-sm">
      {Object.entries(factors).map(([key, value]) => (
        <li key={key} className="rounded-full border border-line bg-panel px-3 py-1">
          {labels[key] ?? key} <FactorValue value={value} />
        </li>
      ))}
    </ul>
  );
}

function FactorValue({ value }: { value: number }) {
  const percent = Math.round((value - 1) * 1000) / 10;
  if (percent === 0) return <span className="text-muted">no change</span>;
  const color = percent > 0 ? 'text-healthy' : 'text-out';
  return (
    <span className={`font-semibold ${color}`}>
      {percent > 0 ? '+' : ''}
      {percent}%
    </span>
  );
}

function OverviewText({ text }: { text: string }) {
  const paragraphs = text
    .replace(/\*\*/g, '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  return (
    <section>
      <h2 className="font-display text-4xl font-black">Outlook</h2>
      <div className="mt-4 max-w-[68ch] space-y-4 text-[1.0625rem] leading-relaxed">
        {paragraphs.map((paragraph) => (
          <p key={paragraph.slice(0, 40)}>{paragraph}</p>
        ))}
      </div>
    </section>
  );
}

function DefenseCard({ opponent }: { opponent: Opponent }) {
  if (!opponent.defense) return null;
  const { defense, league } = opponent;
  return (
    <aside className="self-start rounded-lg bg-panel p-5">
      <h3 className="font-semibold">{opponent.team} defense</h3>
      <p className="mt-1 font-display text-5xl font-black">
        {ordinal(defense.def_rank)}
        <span className="ml-2 font-sans text-base font-medium text-muted">of 30</span>
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
        <dt className="text-muted">Points allowed per 100 (est.)</dt>
        <dd className="text-right font-semibold">{defense.def_rating}</dd>
        <dt className="text-muted">League average</dt>
        <dd className="text-right">{league.def_rating}</dd>
        <dt className="text-muted">Pace (est.)</dt>
        <dd className="text-right font-semibold">{defense.pace.toFixed(1)}</dd>
        <dt className="text-muted">League pace</dt>
        <dd className="text-right">{league.pace.toFixed(1)}</dd>
      </dl>
      <p className="mt-3 text-xs text-muted">{opponent.ratings_estimate}</p>
    </aside>
  );
}

function FormTable({ averages }: { averages: Analysis['averages'] }) {
  const rows: [string, StatLine][] = [
    ['Last 5', averages.last_5],
    ['Last 10', averages.last_10],
    ['This season', averages.season],
    ['Last season', averages.previous_season],
  ];
  return <StatTable title="Form" rows={rows} />;
}

function SplitsTable({ splits, opponent }: { splits: Splits; opponent: string }) {
  const rows: [string, StatLine][] = [
    [splits.venue === 'home' ? 'At home' : 'On the road', splits.at_venue],
    ['vs top-10 defenses', splits.vs_top_10_defense],
    ['vs middle defenses', splits.vs_middle_defense],
    ['vs bottom-10 defenses', splits.vs_bottom_10_defense],
    [`vs ${opponent} this season`, splits.vs_opponent_this_season],
    [`vs ${opponent} last season`, splits.vs_opponent_last_season],
  ];
  return <StatTable title="Splits this season" rows={rows} />;
}

function StatTable({ title, rows }: { title: string; rows: [string, StatLine][] }) {
  const columns: [keyof StatLine, string][] = [
    ['minutes', 'Min'],
    ['pts', 'Pts'],
    ['reb', 'Reb'],
    ['ast', 'Ast'],
    ['fg3m', '3PM'],
    ['ts_pct', 'TS%'],
  ];
  return (
    <section className="mt-12">
      <h2 className="font-display text-4xl font-black">{title}</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left">
          <thead className="text-sm text-muted">
            <tr className="border-b border-line">
              <th className="py-2 font-medium">Games</th>
              <th className="py-2 text-right font-medium">GP</th>
              {columns.map(([key, label]) => (
                <th key={key} className="py-2 text-right font-medium">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, line]) => (
              <tr key={label} className="border-b border-line/70">
                <th className="py-2.5 font-medium">{label}</th>
                <td className="py-2.5 text-right text-muted">{line.games}</td>
                {columns.map(([key]) => (
                  <td key={key} className="py-2.5 text-right font-semibold">
                    {cell(line, key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AvailabilitySection({
  availability,
  schedule,
}: {
  availability: Availability;
  schedule: Schedule;
}) {
  return (
    <section className="mt-12">
      <h2 className="font-display text-4xl font-black">Health and workload</h2>
      <div className="mt-4 grid gap-6 sm:grid-cols-3">
        <Fact label="Games missed" value={String(availability.games_missed)}>
          <MissedDates dates={availability.missed_dates} />
        </Fact>
        <Fact label="Return from absence" value={returnLabel(availability)}>
          <ReturnMinutes availability={availability} />
        </Fact>
        <Fact label="Last 7 days" value={`${schedule.player_games_last_7_days} games`}>
          <span>{schedule.minutes_last_3 ?? '—'} minutes a game over his last 3</span>
        </Fact>
      </div>
    </section>
  );
}

function Fact({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <div className="border-t-2 border-ink pt-3">
      <p className="text-sm text-muted">{label}</p>
      <p className="font-display text-3xl font-black">{value}</p>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </div>
  );
}

function MissedDates({ dates }: { dates: string[] }) {
  if (!dates.length) return <span>Has played every game</span>;
  return <span>{dates.map(shortDate).join(', ')}</span>;
}

function ReturnMinutes({ availability }: { availability: Availability }) {
  const before = availability.avg_minutes_before_absence;
  const since = availability.avg_minutes_since_return;
  if (before == null || since == null) return <span>No recent absence</span>;
  return (
    <span>
      {since} minutes a game since, {before} before
    </span>
  );
}

function InjuryLists({ opponent, analysis }: { opponent: Opponent; analysis: Analysis }) {
  return (
    <section className="mt-12 grid gap-10 sm:grid-cols-2">
      <InjuryList
        title={`${analysis.player.team_nickname} injuries`}
        injuries={opponent.teammates_injured}
      />
      <InjuryList
        title={`${analysis.next_game.opponent_nickname} injuries`}
        injuries={opponent.opponent_injuries}
      />
    </section>
  );
}

function InjuryList({ title, injuries }: { title: string; injuries: Injury[] }) {
  return (
    <div>
      <h2 className="font-display text-3xl font-black">{title}</h2>
      <InjuryItems injuries={injuries} />
    </div>
  );
}

function InjuryItems({ injuries }: { injuries: Injury[] }) {
  if (!injuries.length) return <p className="mt-3 text-muted">Nobody listed.</p>;
  return (
    <ul className="mt-3 divide-y divide-line">
      {injuries.map((injury) => (
        <li key={injury.player} className="flex items-baseline justify-between gap-4 py-2">
          <span>
            <span className="font-semibold">{injury.player}</span>
            <span className="text-muted"> {injury.injury.toLowerCase()}</span>
          </span>
          <span
            className={
              injury.status.toLowerCase() === 'out'
                ? 'shrink-0 font-semibold text-out'
                : 'shrink-0 font-semibold text-doubt'
            }
          >
            {injury.status}
          </span>
        </li>
      ))}
    </ul>
  );
}

function restLabel(schedule: Schedule): string {
  if (schedule.back_to_back) return 'Back-to-back';
  if (schedule.rest_days === null) return 'First game';
  if (schedule.rest_days === 1) return '1 day off';
  return `${schedule.rest_days} days off`;
}

function returnLabel(availability: Availability): string {
  if (availability.current_absence_games > 0) {
    return `Out ${availability.current_absence_games} straight`;
  }
  if (availability.returning_from_absence) {
    return `Back ${availability.games_since_return} games`;
  }
  return 'None';
}

function cell(line: StatLine, key: keyof StatLine): string {
  if (!line.games) return '—';
  const value = line[key];
  if (value == null) return '—';
  if (key === 'ts_pct' || key === 'fg_pct') return percent(value as number);
  return String(value);
}

function percent(value: number | null | undefined): string {
  return value == null ? '—' : `${(value * 100).toFixed(1)}%`;
}

function ordinal(rank: number): string {
  const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th' } as const;
  const rule = new Intl.PluralRules('en', { type: 'ordinal' }).select(rank);
  return `${rank}${suffix[rule as keyof typeof suffix]}`;
}

function shortDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2);
}
