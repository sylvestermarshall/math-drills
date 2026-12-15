// Content for the Everyday Math reference page. To add a principle, append an object to `principles`.
// Example blocks: { text } a paragraph · { label } a small heading · { math: [...] } one expression per line.
// `icon` names an entry in `icons` below.
export const intro = {
  title: 'Everyday Math',
  subtitle: 'Turn everyday observations into opportunities to practise mathematical thinking.',
  text: 'Whenever you notice numbers, patterns or arrangements around you, take a moment to explore them mathematically. Ask yourself these three questions.'
};

export const principles = [
  {
    question: 'How many are there altogether?',
    skill: 'Multiplication',
    icon: 'grid',
    summary: 'Look for repeating groups, rows, columns or patterns. Try to calculate the total without counting every individual item.',
    prompts: [
      'How many items are there in each group?',
      'How many groups are there?',
      'Can I identify a repeating pattern?',
      'Can I use multiplication to find the total?'
    ],
    example: {
      title: 'Bathroom tiles',
      blocks: [
        { text: 'A bathroom wall has 4 tiles across and 3 tiles in height.' },
        { math: ['4 × 3 = 12 tiles'] },
        { text: 'Instead of counting all 12 tiles individually, identify the arrangement and calculate the total using multiplication.' }
      ]
    }
  },
  {
    question: 'Can I work backwards?',
    skill: 'Division and inverse thinking',
    icon: 'reverse',
    summary: 'Start with the total you have calculated. Mentally remove one piece of information and try to discover it using the remaining information.',
    prompts: [
      'If I know the total, can I find the number of groups?',
      'Can I find how many items are in each group?',
      'Can I reverse the calculation I just performed?',
      'Can I recover each of the original numbers from the other two?'
    ],
    example: {
      title: 'Bathroom tiles',
      blocks: [
        { text: 'A wall contains 12 tiles arranged in 3 equal rows.' },
        { text: 'If I know the total and the number of rows, how many tiles are there in each row?' },
        { math: ['12 ÷ 3 = 4 tiles per row'] },
        { text: 'If I know the total and the number of tiles in each row, how many rows are there?' },
        { math: ['12 ÷ 4 = 3 rows'] },
        { text: 'Explore the relationship between all three numbers.' },
        { math: ['4 × 3 = 12', '3 × 4 = 12', '12 ÷ 3 = 4', '12 ÷ 4 = 3'] },
        { text: 'These four calculations describe the same mathematical relationship from different directions.' }
      ]
    }
  },
  {
    question: 'Can I calculate it another way?',
    skill: 'Mathematical flexibility and problem-solving',
    icon: 'branch',
    summary: 'Look at the same arrangement from a different perspective. Try to discover alternative ways of arriving at the same answer.',
    note: 'The purpose is to develop the ability to recognise different mathematical structures, discover shortcuts and approach problems creatively.',
    prompts: [
      'Can I group these items differently?',
      'Can I break the problem into smaller parts?',
      'Can I combine smaller groups into larger groups?',
      'Can I approach the calculation from a different direction?',
      'Can I discover a shortcut?',
      'Can I arrive at the same answer using a completely different calculation?',
      'Which method is mentally easier or more efficient?'
    ],
    example: {
      title: 'Bathroom walls',
      blocks: [
        { text: 'Imagine a rectangular bathroom with fully tiled walls, ignoring doors and windows.' },
        { math: ['Length: 4 tiles', 'Width: 2 tiles', 'Height: 3 tiles'] },
        { text: 'How many tiles are there across all four walls?' },
        { label: 'Method 1 — Calculate each wall separately' },
        { text: 'Two long walls:' },
        { math: ['4 × 3 = 12', '12 × 2 = 24 tiles'] },
        { text: 'Two short walls:' },
        { math: ['2 × 3 = 6', '6 × 2 = 12 tiles'] },
        { text: 'Total:' },
        { math: ['24 + 12 = 36 tiles'] },
        { label: 'Method 2 — Calculate the perimeter first' },
        { text: 'Imagine one continuous horizontal row of tiles running around all four walls of the bathroom.' },
        { math: ['4 + 2 + 4 + 2 = 12 tiles per row'] },
        { text: 'There are 3 rows in height.' },
        { math: ['12 × 3 = 36 tiles'] },
        { label: 'Method 3 — Group adjacent walls together' },
        { text: 'Combine one long wall and one short wall into a single group.' },
        { math: ['4 + 2 = 6 tiles across'] },
        { text: 'Multiply by the height.' },
        { math: ['6 × 3 = 18 tiles'] },
        { text: 'There are two identical groups.' },
        { math: ['18 × 2 = 36 tiles'] },
        { text: 'The same answer, discovered through three different approaches.' },
        { text: 'The important skill is learning to recognise alternative ways of organising and solving the same mathematical problem.' }
      ]
    }
  }
];

export const places = {
  title: 'Where can I practise?',
  items: [
    'Bathroom and floor tiles', 'Window grilles', 'Staircases and floors', 'Apartment windows and balconies',
    'Rows of parked vehicles', 'Supermarket shelves', 'Chairs in a waiting room', 'Keyboard keys',
    'Books on shelves', 'Tables and grids in digital designs', 'Streetlights and lamp posts', 'Seats on a bus or train',
    'Egg trays and food packaging', 'Calendar dates and weeks', 'Repeating architectural patterns'
  ]
};

export const reminder = {
  lines: ['Find the total.', 'Work backwards.', 'Find another way.'],
  text: ['Spend 30 seconds to 2 minutes whenever an opportunity presents itself. You don’t have to practise all three principles every time.', 'The goal is to gradually develop the habit of seeing mathematical possibilities in everyday life.']
};

const svg = body => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const icons = {
  grid: svg('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M9.2 5v14M14.8 5v14M3.5 12h17"/>'),
  reverse: svg('<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>'),
  branch: svg('<path d="M4 12h5l5-6h6M9 12l5 6h6"/><path d="M17.5 3.5 20 6l-2.5 2.5M17.5 15.5 20 18l-2.5 2.5"/>')
};
