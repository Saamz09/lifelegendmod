'use strict';
// Le pays de chaque club, lu dans les tables du jeu (2026-12-27) : Team.bin donne à chaque équipe le numéro de son pays,
// Country.bin les codes des pays. Lecture seule. Vérifié sur les 141 championnats du monde du joueur : tous justes, sauf
// en Grèce et en Turquie, où des clubs ajoutés par Mod Studio gardent le pays du club dont ils sont la copie (Vietnam).

const { loadDbTable } = require('../save/gameDb');

const TEAM = 1532, TEAM_ID = 8, TEAM_COUNTRY_BIT = 562;
const COUNTRY = 1420, COUNTRY_ID_BIT = 10, COUNTRY_CODE = 708;

const bits = (b, at, bit, n) => { let v = 0; for (let i = 0; i < n; i++) v |= ((b[at + ((bit + i) >> 3)] >> ((bit + i) & 7)) & 1) << i; return v; };

// numéro d'équipe (réf. >>> 14) → code du pays (« FRA »). Une table d'une autre forme (autre jeu) : rien, plutôt que faux.
function parseNations(teamData, countryData) {
  const out = new Map();
  if (!teamData?.length || !countryData?.length || teamData.length % TEAM || countryData.length % COUNTRY) return out;
  const codes = new Map();
  for (let o = 0; o < countryData.length; o += COUNTRY) {
    const code = countryData.subarray(o + COUNTRY_CODE, o + COUNTRY_CODE + 3).toString('latin1');
    if (/^[A-Z]{3}$/.test(code)) codes.set(bits(countryData, o, COUNTRY_ID_BIT, 9), code);
  }
  let teams = 0;
  for (let o = 0; o < teamData.length; o += TEAM) {
    const id = teamData.readUInt32LE(o + TEAM_ID), code = codes.get(bits(teamData, o, TEAM_COUNTRY_BIT, 9));
    if (!id) continue;
    teams++;
    if (code) out.set(id, code);
  }
  return out.size > teams * 0.9 ? out : new Map();
}

// Le club porte-t-il ce nom dans la table ? Une carrière jouée avec un autre pack a d'autres clubs sous les mêmes numéros
// (celle de New York RB : 15 % de noms communs, une D2 du Liban « au Vietnam ») : sans le même nom, le pays ne compte pas.
const plain = (s) => String(s || '').normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();
function sameName(record, name) {
  const key = plain(name);
  return record.includes(Buffer.from(String(name), 'utf8')) || (key.length > 2 && plain(record.toString('utf8')).includes(key));
}

let cached = null;
function teamTables(gameDir) {
  try {
    const t = loadDbTable(gameDir, 'Team.bin')?.data, c = loadDbTable(gameDir, 'Country.bin')?.data;
    if (!cached || cached.t !== t || cached.c !== c) {
      const records = new Map();
      for (let o = 0; t && o + TEAM <= t.length; o += TEAM) records.set(t.readUInt32LE(o + TEAM_ID), t.subarray(o, o + TEAM));
      cached = { t, c, nations: parseNations(t, c), records };
    }
    return cached;
  } catch { return { nations: new Map(), records: new Map() }; }
}

// Un championnat dont le nom dit le pays l'emporte sur la table (voir plus haut).
const SAYS = [[/S[üu]per Lig\b|\bTFF\b/i, 'TUR'], [/Super League Greece|Elladas/i, 'GRE'], [/^V\.? ?League/i, 'VNM']];

// scores : le monde de la sauvegarde ({ comps, teams } de buildScores). Rend nom du club → code du pays.
// Les clubs d'un championnat de Grèce ou de Turquie prennent le pays de ce championnat, celui que ses vrais clubs ont.
function clubNations(scores, gameDir, { nations, records } = teamTables(gameDir)) {
  const out = new Map();
  if (!nations.size) return out;
  for (const [ref, t] of Object.entries(scores?.teams || {})) {
    const id = Number(ref) >>> 14, code = nations.get(id);
    if (t?.[0] && code && sameName(records.get(id), t[0])) out.set(t[0], code);
  }
  for (const c of scores?.comps || []) {
    if (c.kind !== 'league') continue;
    const names = (c.table || []).map((r) => scores.teams?.[r[0]]?.[0]).filter(Boolean);
    const said = SAYS.find(([re]) => re.test(c.name || ''))?.[1]
      || (/^Super League( 2)?$/i.test(c.name || '') && names.some((n) => out.get(n) === 'GRE') ? 'GRE' : null);
    if (said) for (const n of names) out.set(n, said);
  }
  return out;
}

// Des matchs qui se jouent dans le pays de ce club ? (la moitié des équipes au moins). Pays inconnu : null, on ne trie pas.
function nearClub(club, gameDir, { nations, records } = teamTables(gameDir)) {
  const of = (t) => { const id = Number(t?.ref) >>> 14, code = nations.get(id); return code && sameName(records.get(id), t.name) ? code : null; };
  const here = of(club);
  return here && ((matches) => { const teams = matches.flatMap((m) => [m.home, m.away]); return teams.filter((t) => of(t) === here).length * 2 >= teams.length; });
}

module.exports = { clubNations, nearClub, parseNations };
