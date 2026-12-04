const TEAM_COLORS: Record<string, string> = {
  ATL: '#C8102E', BOS: '#007A33', BKN: '#000000', CHA: '#1D1160', CHI: '#CE1141',
  CLE: '#860038', DAL: '#00538C', DEN: '#0E2240', DET: '#C8102E', GS: '#1D428A',
  HOU: '#CE1141', IND: '#002D62', LAC: '#1D428A', LAL: '#552583', MEM: '#3E5B8C',
  MIA: '#98002E', MIL: '#00471B', MIN: '#0C2340', NO: '#0C2340', NY: '#006BB6',
  OKC: '#007AC1', ORL: '#0077C0', PHI: '#006BB6', PHX: '#1D1160', POR: '#C8102E',
  SAC: '#5A2D81', SA: '#1F2326', TOR: '#CE1141', UTAH: '#4B2C85', WSH: '#002B5C',
};

export function teamColor(abbr: string): string {
  return TEAM_COLORS[abbr] ?? '#3A4250';
}

export function teamLogo(abbr: string): string {
  return `https://a.espncdn.com/i/teamlogos/nba/500/${abbr.toLowerCase()}.png`;
}

export function headshots(playerId: number): string[] {
  return [`https://a.espncdn.com/i/headshots/nba/players/full/${playerId}.png`];
}
