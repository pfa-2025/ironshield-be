import 'dotenv/config'
import pg from 'pg'

const { Pool } = pg

const pool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : false,
      }
    : {
        host: process.env.PGHOST,
        port: Number(process.env.PGPORT),
        database: process.env.PGDATABASE,
        user: process.env.PGUSER,
        password: process.env.PGPASSWORD,
        ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : false,
      },
)

const extraEvents = [
  {
    slug: 'social-security-timing-strategies-2026-09',
    type: 'Workshop',
    theme: 'Retirement Planning',
    title: 'Social Security Timing Strategies for Smarter Retirement Income',
    description:
      'Learn how claiming decisions can affect long-term retirement income and tax coordination.',
    details:
      'This workshop reviews practical timing scenarios, spousal considerations, and income coordination strategies around Social Security.',
    learnings: [
      'How claiming age changes long-term income',
      'How Social Security interacts with retirement distributions',
      'Common timing mistakes families can avoid',
    ],
    location: 'Virtual (Zoom)',
    meetingProvider: 'zoom',
    meetingUrl: 'https://zoom.us/j/9010001001?pwd=ironshieldss',
    startsAt: '2026-09-06T18:00:00-04:00',
    endsAt: '2026-09-06T19:15:00-04:00',
    capacity: 999999,
    accentKey: 'gold',
    status: 'active',
  },
  {
    slug: 'market-volatility-playbook-for-families-2026-09',
    type: 'Webinar',
    theme: 'Risk Management',
    title: 'A Market Volatility Playbook for Families',
    description:
      'A practical framework for staying disciplined when markets get noisy.',
    details:
      'Attendees will explore mindset, portfolio structure, and planning habits that help reduce reactive decision making during uncertain markets.',
    learnings: [
      'How to avoid panic-driven decisions',
      'How protection planning supports confidence',
      'What to review before making major portfolio changes',
    ],
    location: 'Virtual (Google Meet)',
    meetingProvider: 'google_meet',
    meetingUrl: 'https://meet.google.com/ironshield-volatility',
    startsAt: '2026-09-13T13:00:00-04:00',
    endsAt: '2026-09-13T14:15:00-04:00',
    capacity: 999999,
    accentKey: 'blue',
    status: 'active',
  },
  {
    slug: 'college-funding-and-family-wealth-2026-09',
    type: 'Seminar',
    theme: 'Family Strategy',
    title: 'College Funding and Family Wealth Planning',
    description:
      'Build an education funding plan without losing sight of retirement or tax efficiency.',
    details:
      'This seminar helps families think through education savings, cash flow, tax treatment, and broader planning tradeoffs.',
    learnings: [
      'How to balance college funding with retirement priorities',
      'What account types to compare',
      'How education planning fits into long-term family strategy',
    ],
    location: 'IronShield Financial Office, Somerset, NJ',
    meetingProvider: 'onsite',
    meetingUrl: '',
    startsAt: '2026-09-20T11:00:00-04:00',
    endsAt: '2026-09-20T12:30:00-04:00',
    capacity: 999999,
    accentKey: 'green',
    status: 'active',
  },
  {
    slug: 'income-protection-for-business-owners-2026-09',
    type: 'Masterclass',
    theme: 'Insurance Planning',
    title: 'Income Protection Planning for Business Owners',
    description:
      'Explore disability, liability, and continuity planning for entrepreneurs and founders.',
    details:
      'Designed for business owners who want stronger protection around income disruption, personal exposure, and succession uncertainty.',
    learnings: [
      'Where business-owner risk often gets overlooked',
      'How disability and liability planning intersect',
      'What continuity conversations to start early',
    ],
    location: 'Virtual (Zoom)',
    meetingProvider: 'zoom',
    meetingUrl: 'https://zoom.us/j/9010001002?pwd=ironshieldbiz',
    startsAt: '2026-09-27T17:00:00-04:00',
    endsAt: '2026-09-27T18:30:00-04:00',
    capacity: 999999,
    accentKey: 'purple',
    status: 'active',
  },
  {
    slug: 'legacy-conversations-for-modern-families-2026-10',
    type: 'Workshop',
    theme: 'Legacy Planning',
    title: 'Legacy Conversations for Modern Families',
    description:
      'Learn how to make estate and inheritance discussions clearer, calmer, and more productive.',
    details:
      'This session focuses on family communication, expectation setting, and simple frameworks that reduce confusion around legacy planning.',
    learnings: [
      'How to start legacy conversations earlier',
      'How clarity can reduce family conflict',
      'What topics to document before transitions happen',
    ],
    location: 'Virtual (Google Meet)',
    meetingProvider: 'google_meet',
    meetingUrl: 'https://meet.google.com/ironshield-legacy-talk',
    startsAt: '2026-10-04T16:00:00-04:00',
    endsAt: '2026-10-04T17:15:00-04:00',
    capacity: 999999,
    accentKey: 'green',
    status: 'active',
  },
  {
    slug: 'protecting-retirement-income-from-healthcare-costs-2026-03',
    type: 'Webinar',
    theme: 'Care Planning',
    title: 'Protecting Retirement Income from Rising Healthcare Costs',
    description:
      'Review how medical and care expenses can affect retirement sustainability.',
    details:
      'This past educational event covered long-term care assumptions, Medicare coordination, and reserve planning inside retirement income strategies.',
    learnings: [
      'Where healthcare costs often surprise retirees',
      'How reserve planning creates flexibility',
      'What role Medicare plays in bigger care decisions',
    ],
    location: 'Virtual (Zoom)',
    meetingProvider: 'zoom',
    meetingUrl: 'https://zoom.us/j/9010001091?pwd=ironshieldcare',
    startsAt: '2026-03-14T14:00:00-04:00',
    endsAt: '2026-03-14T15:15:00-04:00',
    capacity: 999999,
    accentKey: 'gold',
    status: 'active',
  },
  {
    slug: 'tax-planning-checklist-before-year-end-2026-02',
    type: 'Seminar',
    theme: 'Tax Planning',
    title: 'A Tax Planning Checklist Before Year-End',
    description:
      'A past seminar focused on timing strategies, charitable giving, and account-level tax awareness.',
    details:
      'This session walked through practical year-end moves families can evaluate with their advisors before deadlines arrive.',
    learnings: [
      'Which tax items deserve an annual review',
      'How charitable strategies can fit into planning',
      'Why account location matters',
    ],
    location: 'IronShield Financial Office, Somerset, NJ',
    meetingProvider: 'onsite',
    meetingUrl: '',
    startsAt: '2026-02-21T12:00:00-05:00',
    endsAt: '2026-02-21T13:30:00-05:00',
    capacity: 999999,
    accentKey: 'blue',
    status: 'active',
  },
  {
    slug: 'retirement-income-stress-test-session-2026-01',
    type: 'Workshop',
    theme: 'Income Planning',
    title: 'Retirement Income Stress Test Session',
    description:
      'A prior workshop on pressure-testing withdrawal plans through volatility, inflation, and healthcare uncertainty.',
    details:
      'Attendees reviewed simple frameworks for testing whether retirement income plans could hold up under different scenarios.',
    learnings: [
      'How to stress-test withdrawal assumptions',
      'Why sequencing risk matters early in retirement',
      'How cash reserves support flexibility',
    ],
    location: 'Virtual (Google Meet)',
    meetingProvider: 'google_meet',
    meetingUrl: 'https://meet.google.com/ironshield-income-test',
    startsAt: '2026-01-17T10:00:00-05:00',
    endsAt: '2026-01-17T11:30:00-05:00',
    capacity: 999999,
    accentKey: 'green',
    status: 'active',
  },
]

const extraThoughts = [
  {
    slug: 'june-wealth-review-checklist-for-families-2026',
    category: 'Planning',
    title: 'A Mid-Year Wealth Review Checklist for Families',
    description:
      'A simple framework for reviewing risk, liquidity, taxes, and long-term goals halfway through the year.',
    publishedAt: 'June 18, 2026',
    readTime: '5 min read',
    author: 'IronShield Team',
    intro:
      'A mid-year review can surface planning gaps before they become expensive. Families often benefit from revisiting liquidity, concentration risk, tax exposure, and whether recent life changes should update the broader plan.',
    sections: [
      {
        title: 'Start with what changed',
        body:
          'A useful review begins with reality instead of assumptions. Changes in income, spending, family needs, or concentration risk often deserve more attention than performance headlines.',
      },
      {
        title: 'Keep the review practical',
        body:
          'The strongest mid-year reviews are not about doing everything at once. They focus on the few decisions that can materially improve protection, tax coordination, and long-term clarity.',
      },
    ],
  },
  {
    slug: 'how-families-can-think-better-about-retirement-transitions-2026',
    category: 'Retirement',
    title: 'How Families Can Think Better About Retirement Transitions',
    description:
      'Retirement is a process, not a date. Better planning starts with cash flow, identity, and decision timing.',
    publishedAt: 'June 10, 2026',
    readTime: '6 min read',
    author: 'IronShield Team',
    intro:
      'The years around retirement are full of linked decisions. Claiming strategies, healthcare costs, withdrawal sequencing, and family expectations all shape the transition.',
    sections: [
      {
        title: 'Transitions are linked decisions',
        body:
          'Retirement choices rarely stand alone. Income timing, healthcare, taxes, and spending behavior all influence one another and deserve to be planned together.',
      },
      {
        title: 'Optionality lowers pressure',
        body:
          'When families understand income floors and flexibility points, they are less likely to make rushed decisions during volatile markets or stressful life transitions.',
      },
    ],
  },
  {
    slug: 'why-tax-awareness-should-be-part-of-every-major-financial-decision-2026',
    category: 'Tax Strategy',
    title: 'Why Tax Awareness Should Be Part of Every Major Financial Decision',
    description:
      'Taxes influence the outcome of investment, income, and legacy decisions more than most people expect.',
    publishedAt: 'May 29, 2026',
    readTime: '4 min read',
    author: 'IronShield Team',
    intro:
      'Tax planning is most effective when it is integrated into broader decisions rather than treated as a year-end scramble.',
    sections: [
      {
        title: 'Integration matters',
        body:
          'Account selection, timing, and distribution strategy all affect what families actually keep. Tax awareness belongs inside planning conversations from the start.',
      },
      {
        title: 'Small choices compound',
        body:
          'Even modest improvements in account location, withdrawal order, and charitable strategy can meaningfully improve long-term outcomes over time.',
      },
    ],
  },
  {
    slug: 'the-hidden-risk-of-outdated-beneficiary-decisions-2026',
    category: 'Legacy Planning',
    title: 'The Hidden Risk of Outdated Beneficiary Decisions',
    description:
      'Beneficiary forms often override estate documents, which is why old elections can create avoidable problems.',
    publishedAt: 'May 20, 2026',
    readTime: '5 min read',
    author: 'IronShield Team',
    intro:
      'Families sometimes assume their will controls everything, but retirement accounts and insurance contracts may pass by beneficiary designation instead.',
    sections: [
      {
        title: 'Forms can override intent',
        body:
          'Old beneficiary elections can quietly create outcomes that no longer match family wishes, even when estate documents are otherwise current.',
      },
      {
        title: 'Reviews should follow life changes',
        body:
          'Marriage, divorce, births, deaths, or changes in family intent are all strong reasons to revisit beneficiary designations promptly.',
      },
    ],
  },
  {
    slug: 'building-a-more-durable-family-financial-system-2026',
    category: 'Family Strategy',
    title: 'Building a More Durable Family Financial System',
    description:
      'Strong financial systems rely on clear roles, organized information, and a plan that can adapt under stress.',
    publishedAt: 'May 12, 2026',
    readTime: '6 min read',
    author: 'IronShield Team',
    intro:
      'Durability matters because life rarely unfolds on schedule. A sound family system should make decisions easier during volatility, illness, or unexpected transitions.',
    sections: [
      {
        title: 'Structure supports resilience',
        body:
          'Clear documentation, shared visibility, and repeatable review habits can make difficult periods far more manageable for the whole family.',
      },
      {
        title: 'Durability reduces friction',
        body:
          'A system that still works under stress helps families stay coordinated and avoid reactive decisions when timing matters most.',
      },
    ],
  },
  {
    slug: 'downside-protection-and-long-term-growth-do-not-have-to-compete-2026',
    category: 'Risk Management',
    title: 'Downside Protection and Long-Term Growth Do Not Have to Compete',
    description:
      'Protection-minded planning does not mean giving up on growth. It means designing around both resilience and opportunity.',
    publishedAt: 'May 3, 2026',
    readTime: '4 min read',
    author: 'IronShield Team',
    intro:
      'Many investors think they must choose between growth and protection, but disciplined planning is often about balancing time horizons, liquidity needs, and risk capacity.',
    sections: [
      {
        title: 'Planning can hold both goals',
        body:
          'Long-term growth and downside protection are not opposites when a plan is built around real cash flow needs, time horizons, and behavioral discipline.',
      },
      {
        title: 'Balance helps consistency',
        body:
          'Families with a stronger balance of offense and defense are often better positioned to stay steady through uncertainty.',
      },
    ],
  },
]

async function insertEvents() {
  let inserted = 0

  for (const event of extraEvents) {
    const result = await pool.query(
      `
        INSERT INTO events (
          slug,
          type,
          theme,
          title,
          description,
          details,
          learnings,
          location,
          meeting_provider,
          meeting_url,
          starts_at,
          ends_at,
          capacity,
          accent_key,
          status
        )
        VALUES (
          $1, $2, $3, $4, $5, $6,
          $7::jsonb, $8, $9, $10, $11, $12, $13, $14, $15
        )
        ON CONFLICT (slug) DO NOTHING
      `,
      [
        event.slug,
        event.type,
        event.theme,
        event.title,
        event.description,
        event.details,
        JSON.stringify(event.learnings),
        event.location,
        event.meetingProvider,
        event.meetingUrl,
        event.startsAt,
        event.endsAt,
        event.capacity,
        event.accentKey,
        event.status,
      ],
    )

    inserted += result.rowCount
  }

  return inserted
}

async function insertThoughts() {
  let inserted = 0

  for (const thought of extraThoughts) {
    const result = await pool.query(
      `
        INSERT INTO thoughts (
          slug,
          category,
          title,
          description,
          published_at,
          read_time,
          author,
          intro,
          sections
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
        ON CONFLICT (slug) DO NOTHING
      `,
      [
        thought.slug,
        thought.category,
        thought.title,
        thought.description,
        thought.publishedAt,
        thought.readTime,
        thought.author,
        thought.intro,
        JSON.stringify(thought.sections),
      ],
    )

    inserted += result.rowCount
  }

  return inserted
}

try {
  const [insertedEvents, insertedThoughts] = await Promise.all([
    insertEvents(),
    insertThoughts(),
  ])

  const [{ rows: eventRows }, { rows: thoughtRows }] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS count FROM events'),
    pool.query('SELECT COUNT(*)::int AS count FROM thoughts'),
  ])

  console.log(
    JSON.stringify(
      {
        insertedEvents,
        insertedThoughts,
        totalEvents: eventRows[0].count,
        totalThoughts: thoughtRows[0].count,
      },
      null,
      2,
    ),
  )
} finally {
  await pool.end()
}
