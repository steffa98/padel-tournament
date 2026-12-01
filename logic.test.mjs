// Self-check: node logic.test.mjs
import assert from 'node:assert/strict'
import { makeRound, standings, suggestRounds } from './logic.js'

const players = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ['p' + i, { name: 'P' + i }]))
const play = (t, rounds, score = (m, i) => 24 - i) => {
  t.rounds = []
  for (let r = 0; r < rounds; r++) {
    const round = makeRound(t)
    round.matches.forEach((m, i) => ((m.sa = score(m, i)), (m.sb = 24 - m.sa)))
    t.rounds.push(round)
  }
  return t
}

// Americano 8 players / 2 courts / 7 rounds: everyone plays every round, partners rarely repeat.
{
  const t = play({ mode: 'americano', courts: 2, players: players(8) }, suggestRounds(8, 2))
  assert.equal(t.rounds.length, 7)
  const pairs = {}
  for (const r of t.rounds) {
    assert.equal(r.sit.length, 0)
    const seen = r.matches.flatMap(m => [...m.a, ...m.b])
    assert.equal(new Set(seen).size, 8, 'each player once per round')
    for (const m of r.matches) for (const p of [m.a, m.b]) pairs[p.sort().join()] = (pairs[p.sort().join()] || 0) + 1
  }
  assert.ok(Object.keys(pairs).length >= 24, 'at least 24 of 28 possible partnerships used') // perfect = 28
}

// 10 players / 3 courts -> 2 courts used, 2 sit out, sit-outs rotate evenly.
{
  const t = play({ mode: 'americano', courts: 3, players: players(10) }, 10)
  const sat = {}
  for (const r of t.rounds) {
    assert.equal(r.matches.length, 2)
    assert.equal(r.sit.length, 2)
    for (const id of r.sit) sat[id] = (sat[id] || 0) + 1
  }
  assert.deepEqual(Object.values(sat), Array(10).fill(2), 'everyone sits out exactly twice')
}

// Mexicano: round 2 pairs rank 1 + rank 4 vs rank 2 + rank 3.
{
  const t = { mode: 'mexicano', courts: 1, players: players(4) }
  t.rounds = [{ matches: [{ a: ['p0', 'p1'], b: ['p2', 'p3'], sa: 15, sb: 9 }] }]
  // ties broken by name: p0,p1 (15) then p2,p3 (9)
  const { matches } = makeRound(t)
  assert.deepEqual(matches, [{ a: ['p0', 'p3'], b: ['p1', 'p2'] }])
  const s = standings(t)
  assert.deepEqual(s.map(p => p.pts), [15, 15, 9, 9])
  assert.equal(s[0].won, 1)
}

// Unscored matches don't count.
{
  const t = { players: players(4), rounds: [{ matches: [{ a: ['p0', 'p1'], b: ['p2', 'p3'] }] }] }
  assert.ok(standings(t).every(p => p.played === 0))
}

// Final round: 10 players / 2 courts -> top 4 play the Final (1st+4th vs 2nd+3rd), 5-8 on court 2,
// the 2 lowest sit out. The Final doesn't add to standings; the other matches do.
{
  const { makeFinal } = await import('./logic.js')
  const t = { courts: 2, players: players(10), rounds: [{ matches: Array.from({ length: 5 }, (_, i) =>
    ({ a: ['p' + 2 * i], b: ['p' + (2 * i + 1)], sa: 20 - 2 * i, sb: 9 - i })) }] } // ranks p0,p2,p4,…,p1,p3,…
  const rank = standings(t).map(p => p.id)
  const f = makeFinal(t)
  assert.deepEqual(f.matches[0], { a: [rank[0], rank[3]], b: [rank[1], rank[2]], final: true })
  assert.deepEqual(f.matches[1], { a: [rank[4], rank[7]], b: [rank[5], rank[6]] })
  assert.deepEqual(f.sit, rank.slice(8))
  f.matches.forEach(m => ((m.sa = 24), (m.sb = 0)))
  const before = Object.fromEntries(standings(t).map(p => [p.id, p.pts]))
  t.rounds.push(f)
  const after = Object.fromEntries(standings(t).map(p => [p.id, p.pts]))
  assert.equal(after[rank[0]], before[rank[0]], 'Final not counted')
  assert.equal(after[rank[4]], before[rank[4]] + 24, 'other final-round matches counted')
}

console.log('logic ok')

// Achievements: deterministic per seed, well-formed, facts match the data.
{
  const { achievements } = await import('./logic.js')
  const t = { players: players(4), rounds: [
    { matches: [{ a: ['p0', 'p1'], b: ['p2', 'p3'], sa: 20, sb: 4 }] },
    { matches: [{ a: ['p0', 'p2'], b: ['p1', 'p3'], sa: 13, sb: 11 }] },
  ] }
  const all = achievements(t, 'X', 99)
  const by = Object.fromEntries(all.map(a => [a.title, a.text]))
  assert.equal(by['Demolition'], 'P0 & P1 beat P2 & P3 20–4')
  assert.equal(by['Nail-biter'], 'P0 & P2 vs P1 & P3 ended 13–11')
  assert.equal(by['On fire'], 'P0 won 2 matches in a row')
  assert.equal(by['So close'], 'P1 lost 1 match by 2 points or less')
  assert.ok(all.every(a => a.icon && a.title && a.text))
  assert.deepEqual(achievements(t, 'ABCDE'), achievements(t, 'ABCDE'))
  assert.equal(achievements(t, 'ABCDE').length, 4)
  assert.deepEqual(achievements({ players: players(4), rounds: [] }), [])
}
console.log('achievements ok')
