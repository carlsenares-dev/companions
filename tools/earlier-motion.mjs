// For matching the earlier traces, restore just the changed lines of movement in memory.
import { registerHooks } from 'node:module';
const changes = {
  "playerbedfeet.js": [
    [
      49,
      53,
      []
    ]
  ],
  "playerbedraid.js": [
    [
      322,
      323,
      [
        "  return { raids, plans, quicker, screened, wallTo, through, blocksIt, buildsUp, stepsUp, goesOver, closes, hole, work, blocks, builds, open, clear, leaves };\n"
      ]
    ],
    [
      262,
      264,
      [
        "  async function stepsUp(g, q) {\n",
        "    const { me, b } = q, s = me.s, low = ground.feet(me), from = Math.round(low / (BLOCK * s)), top = (from + 1) * BLOCK * s, dir = Math.sign(q.foe.me.x - me.x) || -q.dir;\n"
      ]
    ],
    [
      197,
      198,
      [
        "    if (!it.gone()) tell('screen', q);\n"
      ]
    ],
    [
      187,
      190,
      [
        "    const it = Object.assign(builds(q, x(), 2), { screen: true });\n",
        "    W.wall = it;\n"
      ]
    ],
    [
      178,
      186,
      [
        "  async function screens(g, q, W) {\n",
        "    const { me } = q, o = q.foe, x = () => (o.dir > 0 ? me.x + wide(me) + me.s : me.x - wide(me) - me.s - BLOCK * me.s);\n",
        "    W.screen = true;\n",
        "    if (!clear(o, x(), me.s)) return;\n",
        "    feet.face(me, { x: me.x + 99 * o.dir });\n"
      ]
    ]
  ],
  "playerbeddrink.js": [
    [
      205,
      206,
      []
    ],
    [
      157,
      158,
      [
        "      await feet.runs(g, q, goal, { ms: 750, climbs: false });\n"
      ]
    ],
    [
      143,
      144,
      [
        "        b.quick = 1.6;\n"
      ]
    ],
    [
      70,
      74,
      [
        "        b.go = dir * (t < 0.42 ? -24 : t > 0.78 && !fruit ? 32 : 0);\n"
      ]
    ],
    [
      65,
      66,
      [
        "      await animate(fruit ? 1000 : 930, g, t => {\n"
      ]
    ],
    [
      30,
      45,
      []
    ],
    [
      22,
      27,
      [
        "    if (name === 'fruit') return k.hits !== 1 ? 0 : asked ? Infinity : room || k.stunned || k.far > 2.7 && k.now < k.o.next ? 100 : 0;\n"
      ]
    ]
  ],
  "playerbedfight.js": [
    [
      296,
      297,
      []
    ],
    [
      72,
      74,
      [
        "  supplies: 0.64, shots: 0.48, falls: 0.36, saves: 1 / 3,\n"
      ]
    ]
  ],
  "playerbededge.js": [
    [
      218,
      219,
      [
        "    ['after it', q => chase?.by === q ? Infinity : 0, follows],\n"
      ]
    ],
    [
      193,
      197,
      [
        "      if (edge === chase) clear();\n"
      ]
    ],
    [
      178,
      179,
      [
        "      if (!edge.blocks || b.air) return;\n"
      ]
    ],
    [
      149,
      155,
      [
        "        if (high() < 3 && b.vy < 0 && distance(q, dir) < -5 && edge.save) {\n"
      ]
    ],
    [
      146,
      148,
      []
    ],
    [
      125,
      126,
      [
        "    tell('over edge', o);\n"
      ]
    ],
    [
      121,
      121,
      [
        "    due = false;\n"
      ]
    ],
    [
      115,
      115,
      [
        "    due = false;\n",
        "    tell('over edge', q);\n"
      ]
    ],
    [
      109,
      110,
      [
        "    if (!due || kit.live || kit.rider || !dir || !F.stands(q) || !sword.up(q) || !sword.up(q.foe) || !can(q, dir)) return;\n"
      ]
    ],
    [
      97,
      103,
      [
        "    else if (chase && !q.b.air && feet.rise(q, edge.dir)) feet.jumps(q, { vx: edge.dir * 55 });\n"
      ]
    ],
    [
      95,
      96,
      []
    ],
    [
      70,
      77,
      [
        "    } finally { q.b.go = 0; if (chase === edge && !edge.out) clear(); }\n"
      ]
    ],
    [
      65,
      67,
      [
        "      while (chase === edge && clockNow() - edge.start < 2600) {\n",
        "        q.b.go = -dir * 22;\n"
      ]
    ],
    [
      54,
      64,
      [
        "      await feet.runs(g, q, () => edge.x() - dir * 7 * q.s, { ms: 1750, fast: 1.12 });\n"
      ]
    ],
    [
      40,
      48,
      []
    ],
    [
      32,
      33,
      [
        "    if (!due || !k.bed || F.since() < (requested ? 5500 : 9300) || F.since() > 38500) return 0;\n"
      ]
    ],
    [
      29,
      30,
      []
    ],
    [
      25,
      27,
      []
    ]
  ]
};
registerHooks({
  load(url, context, next) {
    const result = next(url, context), edits = changes[url.split('/').at(-1)];
    if (!edits || !url.includes('/engine/abilities/')) return result;
    const lines = String(result.source).match(/[^\n]*\n|[^\n]+$/g);
    for (const [i, j, was] of edits) lines.splice(i, j - i, ...was);
    return { ...result, source: lines.join('') };
  }
});
