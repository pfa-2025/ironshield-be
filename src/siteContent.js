const defaultGalleryItems = [
  {
    id: 'strategy-room',
    type: 'image',
    title: 'Bespoke Strategy Planning',
    subtitle: 'Client Meeting',
    description:
      'Focused planning sessions designed around long-term protection, retirement clarity, and tax-aware decision making.',
    url: '/gallery-strategy-room.svg',
    thumbnailUrl: '',
  },
  {
    id: 'education-session',
    type: 'image',
    title: 'Educational Workshop',
    subtitle: 'Community Event',
    description:
      'Interactive seminars that break down defensive financial planning into practical next steps for families.',
    url: '/gallery-workshop.svg',
    thumbnailUrl: '',
  },
  {
    id: 'portfolio-review',
    type: 'image',
    title: 'Portfolio Organization',
    subtitle: 'Review Session',
    description:
      'Organized reviews that align accounts, income plans, and protection layers into one coordinated strategy.',
    url: '/gallery-portfolio-review.svg',
    thumbnailUrl: '',
  },
  {
    id: 'retirement-readiness',
    type: 'image',
    title: 'Retirement Readiness Review',
    subtitle: 'Planning Consultation',
    description:
      'Scenario planning built to stress-test retirement income before markets or healthcare costs do it for you.',
    url: '/gallery-retirement-review.svg',
    thumbnailUrl: '',
  },
  {
    id: 'family-legacy',
    type: 'image',
    title: 'Family Legacy Mapping',
    subtitle: 'Estate Planning',
    description:
      'Thoughtful sessions that connect wills, trusts, beneficiary strategy, and legacy goals into one picture.',
    url: '/gallery-legacy-mapping.svg',
    thumbnailUrl: '',
  },
]

export const siteContentKey = 'homepage'

export const defaultSiteContent = {
  hero: {
    eyebrow: 'Defensive Financial Planning Experts',
    headlinePrefix: 'Your Financial Future,',
    headlineHighlight: 'Protected.',
    description:
      'Most financial advisors focus on growing wealth. Our mission is different - we focus on protecting wealth, income, family dignity, and legacy.',
    quote:
      "Families don't lose money due to bad returns - they lose money when life happens.",
    risksTitle: 'We Cover 4 Risks for Families',
    risks: [
      'Risk of Dying Too Soon',
      'Risk of Living Too Long',
      'Risk of Disability',
      'Risk of Litigation & Probate',
    ],
    primaryCtaLabel: 'Start Your Journey',
    secondaryCtaLabel: 'Learn More',
  },
  services: {
    eyebrow: 'What We Do',
    title: 'Our Services',
    subtitle:
      'Seven pillars of defensive financial planning - built to protect what matters most.',
    items: [
      {
        title: 'Retirement Planning with Down Market Protection',
        description:
          'Secure your retirement with strategies that guard against market downturns - so a bad year never derails your life\'s work.',
      },
      {
        title: 'Tax-Free Retirement Income',
        description:
          'Structure your retirement income to minimize or eliminate tax burden, keeping more of what you\'ve earned in your hands.',
      },
      {
        title: 'Defensive Investment Strategies, Tax Savings & Optimization',
        description:
          'Protect on the downside while optimizing for tax efficiency - because preserving wealth matters as much as growing it.',
      },
      {
        title: 'Kids Education Funding & Building Generational Wealth',
        description:
          'Fund your children\'s education and lay the foundation for wealth that lasts across generations.',
      },
      {
        title: 'Long Term Care Planning',
        description:
          'Plan ahead for the costs of extended care so a health event never forces your family to compromise their financial security.',
      },
      {
        title: 'Life Insurance for Protecting the Families',
        description:
          'Ensure your family\'s income, lifestyle, and dignity are fully protected no matter what life brings.',
      },
      {
        title: 'Estate Planning - Wills & Trust',
        description:
          'Transfer your wealth on your terms - with wills and trusts that protect your legacy from probate, taxes, and disputes.',
      },
    ],
  },
  whyUs: {
    title: 'Why Choose IronShield?',
    reasons: [
      "As licensed insurance professionals, we are required to make recommendations that are suitable - and especially with annuities, in the client's best interest.",
      'Personalized advisory approach tailored to your circumstances.',
      'Our focus is in helping you Eliminate Risk, Fees & Taxes.',
      'We work with over 20+ product providers and always strive to provide you the best choice.',
    ],
    visualTitle: 'Your Trust is Our Priority',
    visualSubtitle: 'Guidance shaped around protection, clarity, and long-term confidence.',
    visualImageUrl: '',
  },
  about: {
    eyebrow: 'About IronShield Financial',
    titlePrefix: "We Don't Just Grow Wealth.",
    titleHighlight: 'We Protect It.',
    intro:
      'IronShield Financial was founded on a single conviction - that most families are one unexpected event away from financial hardship, and that a truly great advisor protects against that reality first, and grows wealth second.',
    pillars: [
      {
        title: 'Defensive First',
        body: 'Every strategy we build starts with protection - against market loss, disability, litigation, and the unexpected.',
      },
      {
        title: 'Licensed & Fiduciary',
        body: 'As licensed insurance professionals, we are legally required to act in your best interest - not ours.',
      },
      {
        title: '20+ Product Providers',
        body: 'We work with over 20 providers to find the best fit for your family - never locked into one company\'s products.',
      },
    ],
    founders: [
      {
        name: 'Deepak Khanna',
        title: 'Partner & Defensive Financial Advisor',
        imageUrl: '/deepak.jpeg',
        bio: 'At Iron Shield Financial Services, Deepak Khanna brings a unique blend of strategic leadership, financial insight, and a passion for helping families protect what matters most.',
        focus: [
          'Retirement Planning',
          'Down Market Protection',
          'Tax-Free Income Strategies',
        ],
      },
      {
        name: 'Shalu Khanna',
        title: 'Partner & Defensive Financial Advisor',
        imageUrl: '/Shalu.jpeg',
        bio: 'At Iron Shield Financial Services, Shalu Khanna brings a unique blend of educational leadership, entrepreneurial experience, and a passion for helping families build stronger financial futures.',
        focus: [
          'Estate Planning & Wills',
          'Life Insurance',
          'Long Term Care Planning',
        ],
      },
    ],
  },
  gallery: {
    eyebrow: 'Gallery',
    title: 'Our Success Stories',
    subtitle:
      'Explore moments from our events, client meetings, seminars and educational sessions.',
    items: defaultGalleryItems,
  },
  contactPage: {
    eyebrow: 'Contact Us',
    title: 'Start the Conversation That Protects What Matters Most.',
    description:
      'Reach out to IronShield Financial for guidance, questions, or your next planning conversation. We are here to help you move with clarity and confidence.',
    detailsTitle: 'Reach IronShield Directly',
    detailsDescription:
      'Connect with Deepak or Shalu directly, visit the Somerset office, or use the downloadable virtual cards below.',
    cardsTitle: 'Download Virtual Contact Cards',
    cardsDescription:
      'Save a branded contact card with QR access to ironshieldfinancial.com for quick sharing and follow-up.',
    websiteUrl: 'https://ironshieldfinancial.com',
  },
  footer: {
    description:
      'Protecting families through defensive financial planning - because life happens, and you need to be prepared.',
    deepak: {
      name: 'Deepak Khanna',
      title: 'Partner & Defensive Financial Advisor',
      email: 'deepakkhanna@ironshieldfinancial.com',
      phone: '(609) 977-7905',
    },
    shalu: {
      name: 'Shalu Khanna',
      title: 'Partner & Defensive Financial Advisor',
      email: 'shalukhanna@ironshieldfinancial.com',
      phone: '(732) 921-7000',
    },
    addressLines: ['Suite 205, 100 Davidson Avenue,', 'Somerset, NJ 08873'],
    hoursTitle: 'Hours',
    weekdayHours: 'Monday - Friday: 9:00 AM - 5:00 PM',
    saturdayHours: 'Saturday: By Appointment',
    sundayHours: 'Sunday: By Appointment',
  },
}

export function cloneDefaultSiteContent() {
  return JSON.parse(JSON.stringify(defaultSiteContent))
}
