// A few recent hits call everybody to the snow, in any mode. The scene keeps the places,
// catapults and balls. Each companion has its own run and comes back when it can.
// The host is asked once a frame from the last hit to the end. Only a first answer can wait.
// They build while the hand is busy. Only the first flight spends the snowfall, and from then
// on any work clears the glass. The places are in big-site.js, the numbers in snow-big.js.
import { Cancelled, clamp, doing, easeInOut, easeOut, env, isCurrent, lerp, pick, rand, stoppable, tick } from '../core.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { props } from '../stage.js';
import { baseOf, idleIsHeld, pulse, setShape, standHere } from '../companion.js';
import { can } from '../catalog.js';
import { keepsStill } from '../activity.js';
import { lessFlashing } from '../less-flashing.js';
import { pointerAt, sincePress } from '../pointer.js';
import { eyesOn } from '../pointer-moves.js';
import * as fx from '../particles.js';
import { travelTo } from '../travel.js';
import { goNear, spots } from '../acts.js';
import { placeOn } from '../abilities/footing.js';
import { SNOW } from '../abilities/snowball.js';
import { EMPTY } from '../abilities/weapons.js';
import { LIES, PIECES, STANDS, catapultProp, inSpoon } from './catapult.js';
import { createCover } from './cover.js';
import { half, sizeOn, rowOf, sites } from './big-site.js';
import { BIG_SNOW } from './snow-big.js';
import { covered } from './teasing.js';

const ahead = dir => dir > 0 ? 'right' : 'left';
const armTo = side => side > 0 ? 'armR' : 'armL';
const tallOf = me => (me.shape.bh + me.shape.leg) * me.s;
const willing = me => can(me, 'weather') && !me.evil && !me.sleeping && !keepsStill(me);
const watch = (me, at = pointerAt()) => eyesOn(me, at ?? { x: env.W / 2, y: env.H / 2 });
const armsDown = me => { me.pose.armL = me.pose.armR = 'side'; };
const part = (at, ms) => clamp(at / ms, 0, 1);

export function createBig({ kind = BIG_SNOW, cast, report, bigSnow, resting, wanted, free, hand, counted, less, inFront, apart }) {
  const own = kind.big, cover = createCover({ kind, lessFlashing }), { search, inSight } = sites(kind, cover, cast, inFront);
  let hits = [], fresh = false, turn = null, needed = null, tried = null, held = -Infinity;
  let attempt = null, scene = null, told = false;
  const seen = { scenes: 0, thrown: 0 };
  const busy = () => !!attempt || !!scene || cover.busy();
  const lately = ({ at }) => clockNow() - at < own.within;
  function struck(me) {
    if (!bigSnow || !wanted() || scene || cover.busy()) return;
    hits.push({ me, at: clockNow() });
    fresh = true;
  }
  function tell(what) {
    if (what === told) return;
    told = what;
    bigSnow?.covers?.(what);
  }
  const available = me => willing(me) && !apart(me) && hooks.snowRun(me);
  function gather(now) {
    const a = attempt;
    if (now - a.at > own.gathers) return callOff();
    if (!free()) return;
    if (!a.search && !a.site) {
      const who = [], ready = [];
      for (const me of a.who) {
        const status = cast().includes(me) && available(me);
        if (!status) continue;
        who.push(me);
        if (status === true) ready.push(me);
      }
      if (ready.length < 2) return;
      a.search = search(who, ready);
    }
    if (a.search) {
      // Large casts can take several frames to place.
      const until = performance.now() + 2;
      do {
        const next = a.search.next();
        if (!next.done) continue;
        a.search = null;
        if (!next.value) return callOff();
        a.site = next.value;
        for (const team of a.site.teams) {
          team.workers = team.names.map(name => ({ name, me: team[name], team }));
          for (const w of team.workers) recruit(a, w);
        }
        return;
      } while (performance.now() < until);
      return;
    }
    const workers = a.site.teams.flatMap(t => t.workers);
    for (const w of workers) recruit(a, w);
    if (workers.filter(present).length < 2) return;
    if (!a.site.teams.every(inSight)) return callOff();
    attempt = null;
    hits = [];
    scene = a;
    Object.assign(a, { n: 0, next: 0, last: -Infinity, began: now, loads: false, fires: false, done: false });
    seen.scenes++;
    for (const team of a.site.teams) {
      team.place = keepsFree(team, a.site.members);
      team.total = a.site.turns.filter(i => a.site.teams[i] === team).length;
      team.made = new Set();
      team.rolling = new Map();
      let far = -team.members.reduce((sum, me) => sum + sizeOn(me, team.ledge), 0) - (team.names.length - 1) * env.S / 2;
      for (const w of team.workers) {
        const size = sizeOn(w.me, team.ledge);
        w.goal = (team.x1 + team.x2) / 2 + team.dir * (far + size);
        far += 2 * size + env.S;
      }
    }
    for (const team of a.site.teams) makesRoom(team);
    tell('building');
  }

  // A run only moves its own companion. A new generation can take its place at the next step.
  const present = w => !!w.g && isCurrent(w.g) && !w.me.held;
  const arrived = w => present(w) && w.at === w.goal && w.me.anchor && baseOf(w.me.anchor).id === w.team.ledge.id
    && Math.abs(w.me.anchor.dx + w.team.off - w.goal) < 4 * env.S;
  function recruit(a, w) {
    if (w.left || !cast().includes(w.me) || w.gen === w.me.gen || available(w.me) !== true) return;
    if (hooks.snowRun(w.me, g => works(g, a, w)) === true) w.gen = w.me.gen;
  }
  async function works(token, a, w) {
    const g = stoppable(token, () => (a !== attempt && a !== scene) || w.left || w.team.gone);
    w.g = g;
    try {
      while (isCurrent(g)) {
        const to = w.goal;
        if (to !== undefined && !arrived(w)) {
          w.at = null;
          await goes(g, w.team, to);
          w.at = to;
        }
        await tick(g);
      }
      throw new Cancelled();
    } finally {
      if (w.g === g) w.g = w.at = null;
    }
  }
  // A place of a team's, where that is now: its edge may have moved since.
  const placeNow = ({ ledge, off, x }, name) => x[name] + ledge.geom().x1 - off;
  async function goes(g, { ledge, off }, to) {
    const { me } = g, at = to - off, q = ledge.geom();
    if (!q) throw new Cancelled();
    standHere(me);
    const on = me.anchor && baseOf(me.anchor).id === ledge.id;
    // (They can hardly wait.)
    me.hurry = true;
    try { if (!on || Math.abs(at + q.x1 - me.x) >= 1) await travelTo({ ledge, dx: at, rest: 'stand' }, g, on ? 'walk' : undefined); } finally { me.hurry = false; }
    setShape(me, 'normal', 'front');
    Object.assign(me.pose, { grip: EMPTY, armL: 'side', armR: 'side' });
    me.rotAround = 'feet';
    const there = ledge.geom();
    if (!there || !me.anchor || baseOf(me.anchor).id !== ledge.id || Math.abs(me.x - at - there.x1) >= 4 * env.S) throw new Cancelled();
  }
  // As long as they are at it nobody else chooses a place there. (A thing that is only asked for that: freeBeside in apart.js.)
  function keepsFree({ ledge, off, x1, x2 }, members) {
    const place = { kind: 'place', owner: scene, keeps(me) {
      const q = members.includes(me) ? null : ledge.geom();
      return q && { l: x1 + q.x1 - off, r: x2 + q.x1 - off, t: q.y - own.high * env.S, b: q.y + env.S };
    } };
    props.add(place);
    return place;
  }
  // Whoever else stands where they are going to be goes somewhere else, off that edge where there is anything else. (Not one that does what the person asked it for.)
  function makesRoom({ ledge, off, x1, x2, loads }) {
    const { S } = env, q = ledge.geom(), points = [];
    for (let x = x1 + 6 * S; x <= x2 - 6 * S; x += 10 * S) points.push({ x: x + q.x1 - off, y: q.y });
    hooks.makeRoom?.([loads, ...points], 14 * S, goesAway, cast().filter(o => scene.site.members.includes(o) || doing(o)?.asked), true);
  }
  // (Most of the floor may be behind windows: then it takes some looks to find a place there.)
  async function goesAway(g) {
    let spot = null;
    for (let k = 0; !spot && k < 6; k++) { spot = spots.far(g.me); if (!spot) await tick(g); }
    await (spot ? travelTo(spot, g, undefined, true, 'life') : goNear(g));
  }
  // Those already there put their heads together. A late arrival goes straight to work.
  function meet(team, now) {
    const here = team.workers.filter(arrived);
    if (!here.length) return;
    team.first ??= now;
    if (!team.met && here.length < team.workers.filter(present).length && now - team.first < own.meets) return;
    if (!team.met) {
      team.met = now;
      for (const w of team.workers) if (!here.includes(w)) w.goal = team.x[w.name];
    }
    scene.n = scene.site.aims.length;
    const time = now - team.met, laugh = time - 260 - own.whispers - own.looks;
    for (const [i, w] of here.entries()) {
      if (w.goal === team.x[w.name]) continue;
      const { me } = w, dir = Math.sign((team.x1 + team.x2) / 2 - w.goal) || 1;
      me.rot = dir * own.leans * easeOut(part(time, 260)) * (1 - part(laugh, 480));
      if (laugh >= 0) {
        me.pose.eyes = 'closed';
        me.jump = Math.abs(Math.sin((part(laugh, 480) + 0.25 * (i % 2)) * 2 * Math.PI)) * 1.5 * me.s;
      } else if (laugh >= -own.looks) watch(me);
      else me.pose.eyes = ahead(dir);
    }
    if (laugh < 480) return;
    for (const { me } of here) { me.jump = me.rot = 0; me.pose.eyes = 'center'; }
    team.it = catapultProp(scene, { kind, at: placeOn(team.ledge, placeNow(team, 'middle'), team.ledge.geom().y), dir: team.dir });
    team.since = now;
  }

  // Keep the hands already at work. Fill the empty places from the rest of the team.
  function stations(team) {
    const free = team.workers.filter(present), roles = {};
    function take(name, w) {
      if (!w || !free.includes(w)) return;
      roles[name] = w;
      free.splice(free.indexOf(w), 1);
    }
    if (team.piece) { take('builds', team.piece.builder); take('holds', team.piece.helper); }
    for (const [name, job] of team.rolling) take(name, job.worker);
    const needs = team.proved ? ['loads', 'builds'] : ['builds', 'loads'];
    for (const name of needs) if (!roles[name]) {
      const usual = free.find(w => w.name === name), spare = free.find(w => !needs.includes(w.name));
      take(name, usual ?? spare ?? free[0]);
    }
    for (const name of team.names) if (!roles[name]) take(name, free.find(w => w.name === name));
    for (const name of team.names) if (!roles[name]) take(name, free[0]);
    for (const [name, w] of Object.entries(roles)) w.goal = team.x[name];
    return roles;
  }
  // The places of the balls in their pile, in units from the catapult's middle: two or three side by side, the nearest to the catapult first, and the rest on top of them.
  function slot(team, k, n) {
    const R = own.across / 2, middle = (team.x.pile - team.x.middle) * team.dir / env.S, below = rowOf(n), up = k < below ? 0 : 1, col = up ? below - 2 - 2 * (k - below) : below - 1 - 2 * k;
    return { x: middle + col * R, y: -R - up * R * 1.74 };
  }
  function roll(team, name, worker, now) {
    const { it, dir, x, made, rolling, total } = team, { S } = env, R = own.across / 2;
    let job = rolling.get(name);
    if (!job) {
      if (!worker || !arrived(worker) || name === 'makes' && now - team.since < own.rolls / 2) return;
      let k = 0;
      while (made.has(k) || [...rolling.values()].some(j => j.k === k)) k++;
      if (k >= total) return;
      rolling.set(name, job = { worker, k, began: now });
    }
    const { me } = worker, p = me.pose, arm = armTo(dir), side = (x[name] - x.middle) * dir / S + half(me) / S + 1;
    const time = now - job.began - 200;
    if (time < 0) {
      me.target = { ...me.shapes.squash, view: 'front', face: me.face };
      Object.assign(p, { eyes: ahead(dir), armL: 0.5, armR: 0.5 });
      return;
    }
    if (!job.ball) {
      job.taken = hooks.weather.take(team.ledge, me.x, own.takes);
      it.balls.push(job.ball = { slot: job.k });
    }
    const { ball } = job, t = part(time, own.rolls), pat = Math.sin(t * 6 * Math.PI);
    ball.r = lerp(1, R, easeOut(t)); ball.x = side + ball.r * 0.8; ball.y = -ball.r; ball.angle = 5 * t;
    if (t < 1) {
      me.rot = dir * 0.07 * Math.abs(pat); p[arm] = 1 + 0.4 * pat;
      if (Math.random() < 0.25) specks(it.place(ball.x, -1), 1, 0.6);
      return;
    }
    if (!job.lifted) {
      job.lifted = true;
      setShape(me, 'normal', 'front'); me.rot = 0; pulse(me, 'stretch'); p[arm] = 'reach';
    }
    const high = name === 'makes', over = high ? tallOf(team.loads) / S + R : 5, to = slot(team, job.k, total);
    const u = part(time - own.rolls, high ? 1.6 * own.heaves : own.heaves);
    ball.x = lerp(ball.x, to.x, u); ball.y = lerp(ball.y, to.y, u) - over * 4 * u * (1 - u);
    if (u < 1) return;
    specks(it.place(to.x, to.y + R), 3, 0.8);
    armsDown(me); made.add(job.k); rolling.delete(name);
  }

  // A twig is loose until it reaches its place. The knocks and the trial swing can go on without its helper.
  function build(team, { builds, holds }, now) {
    const { it, dir, x } = team, { S } = env;
    if (team.proved || !builds || !arrived(builds)) return;
    const b = builds.me, arm = armTo(-dir);
    if (!team.piece) {
      const name = PIECES.find(name => it.has[name] !== 1);
      if (!name) {
        team.proving ??= now;
        const t = part(now - team.proving, own.proves);
        it.angle = lerp(LIES, STANDS * 0.7, Math.sin(Math.PI * t));
        if (t === 1) { team.proved = true; armsDown(b); }
        return;
      }
      team.piece = { name, builder: builds, helper: holds && arrived(holds) ? holds : null, began: now };
    }
    const { name, helper, began } = team.piece, me = (helper ?? builds).me, p = me.pose;
    const time = now - began - 170, puts = helper ? 1.5 * own.puts : own.puts;
    if (time < 0) {
      me.target = { ...me.shapes.squash, view: 'front', face: me.face };
      Object.assign(p, { eyes: ahead(-dir), armL: 0.5, armR: 0.5 });
      if (helper) b.pose.eyes = ahead(dir);
      return;
    }
    if (it.has[name] == null) {
      specks({ x: me.x, y: me.y - S }, 5, 1);
      setShape(me, 'normal', 'front');
      p.armL = p.armR = 'up'; p.eyes = 'up';
      it.hand = { x: (x[helper ? 'holds' : 'builds'] - x.middle) * dir / S, y: -tallOf(me) / S - 5, over: helper ? tallOf(b) / S - 2 : 0 };
      it.has[name] = 0;
      pulse(me, 'stretch');
    }
    if (time < own.holds) return;
    const knock = time - own.holds - puts;
    if (it.has[name] < 1) {
      armsDown(me);
      p[arm] = b.pose[arm] = 'reach'; p.eyes = b.pose.eyes = ahead(-dir);
      it.has[name] = easeInOut(part(time - own.holds, puts));
      if (knock < 0) return;
      armsDown(me); specks(it.place(0, -1), 4, 0.8);
    }
    const up = knock % 200 < 90;
    if (!up && b.pose[arm] === 'up') pulse(b, 'squash');
    b.pose[arm] = up ? 'up' : 'reach';
    if (knock >= 400) { armsDown(b); team.piece = null; }
  }

  function interrupted(team) {
    const { it, piece } = team;
    if (piece && (!arrived(piece.builder) || piece.helper && !arrived(piece.helper))) {
      const far = it.has[piece.name];
      if (far < 1) {
        specks(it.place(...it.arc(far)), 5, 1);
        delete it.has[piece.name];
      }
      for (const w of [piece.builder, piece.helper]) if (w && arrived(w)) { armsDown(w.me); setShape(w.me, 'normal', 'front'); }
      team.piece = null;
    }
    for (const [name, job] of team.rolling) if (!arrived(job.worker)) {
      if (job.ball) {
        it.balls = it.balls.filter(o => o !== job.ball);
        specks(it.place(job.ball.x, job.ball.y), 5, 1);
        hooks.weather.put(team.ledge, placeNow(team, name), job.taken);
      }
      team.rolling.delete(name);
    }
  }
  function prepare(team, now) {
    if (!team.it) meet(team, now);
    if (!team.it) return;
    interrupted(team);
    const roles = team.roles = stations(team);
    build(team, roles, now);
    for (const name of ['loads', 'makes']) roll(team, name, roles[name], now);
  }

  // The spoon can give a ball back right up to release.
  function putBack(a) {
    const shot = a.shot;
    if (!shot) return;
    Object.assign(shot.ball, shot.was);
    shot.team.it.angle = LIES;
    a.shot = null;
  }
  const quiet = () => resting() >= own.rests && sincePress() >= own.rests && clockNow() - held >= own.rests;
  function fire(a, now, teams, here) {
    const { turns, aims } = a.site;
    while (a.next < turns.length && a.site.teams[turns[a.next]].gone) a.next++;
    const team = a.site.teams[turns[a.next]];
    cover.waits(!!team);
    const flight = cover.now().flying[0];
    if (a.swung) {
      const t = part(now - a.last, 2 * own.swings);
      a.swung.angle = STANDS - 0.18 * Math.sin(Math.PI * t);
      if (t === 1) a.swung = null;
    }
    for (const { me } of here) {
      watch(me, flight);
      if (flight) me.pose.armL = me.pose.armR = 'up';
      else armsDown(me);
    }
    if (!team) {
      if (!flight) { a.done = true; a.fires = false; a.cheer = now; }
      return;
    }
    const { it, dir, roles } = team, loader = roles.loads;
    if (a.shot && (a.shot.team !== team || a.shot.loader !== loader || !loader || !arrived(loader))) putBack(a);
    if (a.last === -Infinity) {
      if (now - a.ready >= own.ready) return pack(a, now);
      if (now - a.ready < own.points) {
        for (const t of teams) {
          const w = t.roles.loads;
          if (!w || !arrived(w)) continue;
          if (a.ready === now) pulse(w.me, 'stretch');
          w.me.pose[armTo(Math.sign((pointerAt()?.x ?? env.W / 2) - w.me.x) || t.dir)] = 'reach';
        }
        return;
      }
      if (!quiet()) return putBack(a);
      if (now - a.ready < own.points + own.hush) return;
    }
    if (!loader || !arrived(loader)) return;
    const R = own.across / 2, arm = armTo(dir), other = armTo(-dir);
    if (!a.shot) {
      if (now - a.last < own.every - own.loads - own.waits - own.swings) return;
      const ball = it.balls.reduce((top, one) => one.slot > top.slot ? one : top);
      a.shot = { team, loader, ball, was: { ...ball }, angle: it.angle, began: now };
      pulse(loader.me, 'stretch');
    }
    const { ball, was, began, angle } = a.shot, time = now - began, load = part(time, own.loads);
    const swing = part(time - own.loads - own.waits, own.swings);
    it.angle = swing ? lerp(LIES, STANDS, swing * swing) : lerp(angle, LIES, load);
    const to = inSpoon(it.angle, R);
    ball.x = lerp(was.x, to.x, load); ball.y = lerp(was.y, to.y, load) - 6 * 4 * load * (1 - load);
    loader.me.pose[arm] = load < 1 ? 'reach' : 'side'; loader.me.pose.eyes = ahead(dir);
    const builder = roles.builds;
    if (builder && arrived(builder)) {
      builder.me.pose[other] = swing ? 'side' : 'up'; builder.me.pose.eyes = ahead(-dir);
      if (swing && !a.shot.swung) pulse(builder.me, 'squash');
    }
    a.shot.swung = swing;
    if (swing < 1 || now - a.last < own.every || flight) return;
    // The swing is complete. Release is final, with one frame at the tip before flight.
    a.shot = null;
    a.release = { it, ball, from: { ...it.place(ball.x, ball.y), r: R }, to: aims[a.next++] };
    if (a.last === -Infinity) tell('glass');
    else launch(a, now);
  }
  function launch(a, now) {
    const { it, ball, from, to } = a.release;
    a.release = null;
    it.balls = it.balls.filter(o => o !== ball);
    cover.flies(from, to);
    cover.waits(a.site.turns.slice(a.next).some(i => !a.site.teams[i].gone));
    if (a.last === -Infinity) tried = turn;
    seen.thrown++;
    a.last = now; a.fires = true; a.swung = it;
  }

  function cheer(a, now, here) {
    for (const [i, { me }] of here.entries()) {
      const t = (now - a.cheer - (i % 2 * 100 + (i >> 1) * 24)) % (own.cheers * own.hops + own.looks);
      if (t < 0 || t >= own.cheers * own.hops) { me.jump = me.rot = 0; armsDown(me); watch(me); continue; }
      const u = (t % own.hops) / own.hops;
      if (u < 0.5 && me.jump === 0) pulse(me, 'stretch');
      Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'closed' });
      me.jump = 4 * own.jumps * me.s * u * (1 - u);
      me.rot = (Math.floor(t / own.hops) % 2 ? 1 : -1) * 0.09 * Math.sin(Math.PI * u);
    }
  }
  function pack(a, now) {
    putBack(a);
    cover.ends();
    a.packing = now; a.fires = false;
    for (const team of a.site.teams) if (!team.gone) {
      team.angle = team.it.angle;
      const w = team.roles.builds ?? team.roles.loads;
      if (w && arrived(w)) pulse(w.me, 'stretch');
    }
  }
  function packs(a, now, teams, here) {
    const t = part(now - a.packing, own.packs);
    for (const { me } of here) { me.rot = me.jump = 0; armsDown(me); }
    for (const { it, roles, angle, dir } of teams) {
      const w = roles.builds ?? roles.loads;
      if (w && arrived(w)) { w.me.pose.eyes = ahead(-dir); w.me.pose[armTo(-dir)] = 'reach'; }
      it.angle = lerp(angle, 0, Math.min(1, 1.6 * t));
      it.sunk = clamp((t - 0.35) / 0.65, 0, 1) ** 2;
      if (t > 0.35 && Math.random() < 0.5) specks(it.place(rand(-9, 9), 0), 1, 0.8);
    }
    if (t >= 1) clear();
  }
  function specks({ x, y }, n, power) {
    const { S } = env;
    for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * S, y, vx: rand(-7, 7) * S * power, vy: -rand(5, 13) * S * power, g: 55 * S, life: rand(300, 520), size: rand(0.4, 0.8), color: SNOW[k % 3], fade: 1 });
  }
  // What is left of it goes in a puff of snow, whatever ended it.
  function gone(it) {
    if (!props.has(it)) return;
    props.delete(it);
    if (it.sunk >= 1) return;
    for (const { x, y } of it.balls) specks(it.place(x, y), 6, 1);
    if (Object.keys(it.has).length) specks(it.place(0, -5), 8, 1.2);
  }

  // ---------- each frame ----------
  function drop(team) {
    team.gone = true;
    props.delete(team.place);
    if (team.it) try { gone(team.it); } catch (e) { report(e); }
  }
  function advance(a, now) {
    const teams = [], here = [];
    for (const team of a.site.teams) {
      if (team.gone) continue;
      for (const w of team.workers) {
        if (!cast().includes(w.me) || !willing(w.me)) w.left = true;
        if (!a.packing) recruit(a, w);
      }
      if (team.workers.some(present)) team.empty = null;
      else team.empty ??= now;
      if (team.workers.every(w => w.left) || team.empty != null && now - team.empty >= own.returns) {
        drop(team);
        continue;
      }
      teams.push(team);
      if (!a.loads) prepare(team, now);
      else team.roles = stations(team);
      here.push(...team.workers.filter(arrived));
    }
    if (!teams.length) return clear();
    if (a.packing) return packs(a, now, teams, here);
    if (a.done) return cover.busy() ? cheer(a, now, here) : pack(a, now);
    if (!a.loads) {
      if (now - a.began > own.builds) return clear();
      const ready = cover.makes(a.site.aims.length);
      if (!ready || !teams.every(t => t.proved && t.made.size === t.total)) return;
      a.loads = true; a.ready = now;
    }
    fire(a, now, teams, here);
  }
  function step() {
    const now = clockNow(), countedNow = counted();
    if (countedNow !== null && turn !== countedNow) { turn = countedNow; needed = pick(own.hits); }
    if (hits.length) hits = hits.filter(lately);
    if (fresh && !busy() && countedNow !== null && tried !== turn && hits.length >= needed && new Set(hits.map(h => h.me)).size >= own.different) {
      attempt = { at: now, who: [...cast()] };
      fresh = false;
    }
    if (!busy()) { cover.step(null); return; }
    const answer = bigSnow.alone();
    const waiting = answer === null && attempt && !attempt.yes && now - attempt.at < own.asks;
    if ((answer !== true && !waiting) || !wanted() || less() || idleIsHeld() || covered()) return clear();
    if (hooks.handBusy() || hand()) held = now;
    if (scene) {
      if (!scene.site.teams.every(team => team.gone || inSight(team))) return clear();
      if (scene.last > -Infinity && !scene.packing && !quiet()) pack(scene, now);
    }
    if (cover.step(pointerAt())) return clear();
    if (scene?.release) {
      launch(scene, now);
      if (!quiet()) pack(scene, now);
    }
    if (attempt && answer === true) {
      attempt.yes = true;
      gather(now);
    } else if (scene) advance(scene, now);
    if (scene?.packing && !cover.busy()) tell(false);
  }
  // Nobody had time for it, or there was no place: the hits still count, and the next one calls them again.
  function callOff() {
    const had = hits;
    clear();
    hits = had;
  }
  function clear() {
    const old = scene;
    attempt = scene = null; hits = [];
    cover.clear();
    if (old) for (const team of old.site.teams) drop(team);
    tell(false);
  }
  const level = () => (scene?.fires || cover.now().slides !== null ? 'fast' : busy() ? 'active' : 'still');
  const thrower = () => scene?.site.teams.find(t => !t.gone)?.workers.find(w => !w.left)?.me ?? attempt?.who[0] ?? null;
  const isAt = me => !!scene?.site.teams.some(t => !t.gone && t.workers.some(w => w.me === me && !w.left));
  return { struck, step, clear, busy, level, draw: cover.draw, thrower, isAt, onGlass: () => told === 'glass',
    now: () => ({ scene, hits: hits.length, needed, tried, told, ...seen, cover: cover.now() }) };
}
