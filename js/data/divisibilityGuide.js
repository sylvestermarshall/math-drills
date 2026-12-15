// Reference content for "Rules & Tips" in the Divisibility rules exercise. Plain data only; js/views/rulesGuide.js draws it.
//
// An example is { number, mark?, lines, result, alt }:
//   number  the number being tested
//   mark    optional digit highlighting: { tail: n } last n digits · { ignore: [i…] } digits being cancelled
//           (counted from the left, from 0) · { alt: true } the two alternating groups used by the rule for 11
//   lines   the working, one line each
//   result  true if the number is divisible by the rule's divisor
//   alt     a second example, shown instead whenever `number` is the number in the current question,
//           so the guide never gives away a practice answer. (alt itself has no alt.)
// tests/guide.test.js checks every `result` and every plain arithmetic line.

// The example to show: its alternative when it is about the very number being practised.
export const pickExample = (example, value) => (example.alt && example.number === value ? example.alt : example);

export const guide = {
  title: 'Rules & Tips',
  subtitle: 'Divisibility rules and mental maths shortcuts.'
};

export const rules = [
  {
    d: 1, summary: 'Every whole number is divisible.',
    rule: 'Every whole number is divisible by 1.',
    example: { number: 347, lines: ['347 ÷ 1 = 347'], result: true, alt: { number: 8019, lines: ['8,019 ÷ 1 = 8,019'], result: true } }
  },
  {
    d: 2, summary: 'The last digit is even.',
    rule: 'The last digit must be even.',
    more: ['Possible last digits: 0, 2, 4, 6, 8'],
    example: { number: 1246, mark: { tail: 1 }, lines: ['The last digit is 6, which is even.'], result: true, alt: { number: 3978, mark: { tail: 1 }, lines: ['The last digit is 8, which is even.'], result: true } }
  },
  {
    d: 3, summary: 'Sum of digits must be divisible by 3.',
    rule: 'Add all the digits together. If the sum is divisible by 3, the original number is also divisible by 3.',
    example: { number: 1254, lines: ['1 + 2 + 5 + 4 = 12', '12 is divisible by 3.'], result: true, alt: { number: 4317, lines: ['4 + 3 + 1 + 7 = 15', '15 is divisible by 3.'], result: true } },
    shortcuts: [
      {
        title: 'Ignore multiples of 3',
        rule: 'When adding digits, ignore individual digits that are already divisible by 3.',
        more: ['You can ignore: 0, 3, 6 and 9.'],
        examples: [{ number: 3692, mark: { ignore: [0, 1, 2] }, lines: ['Ignore 3, 6 and 9.', 'Only 2 remains.', '2 is not divisible by 3.'], result: false, alt: { number: 6305, mark: { ignore: [0, 1, 2] }, lines: ['Ignore 6, 3 and 0.', 'Only 5 remains.', '5 is not divisible by 3.'], result: false } }]
      },
      {
        title: 'Cancel groups of digits',
        rule: 'Cancel pairs or groups of digits that add up to a multiple of 3.',
        examples: [{ number: 1257, mark: { ignore: [0, 1] }, lines: ['1 + 2 = 3', 'Ignore those two digits.', 'Remaining digits:', '5 + 7 = 12', '12 is divisible by 3.'], result: true, alt: { number: 5274, mark: { ignore: [0, 1, 2, 3] }, lines: ['5 + 7 = 12', '2 + 4 = 6', 'All digits have been cancelled.', 'The remaining sum is 0, which is divisible by 3.'], result: true } }],
        pairs: ['1 + 2 = 3', '1 + 5 = 6', '1 + 8 = 9', '2 + 4 = 6', '2 + 7 = 9', '4 + 5 = 9', '4 + 8 = 12', '5 + 7 = 12', '7 + 8 = 15']
      }
    ]
  },
  {
    d: 4, summary: 'Check the last two digits.',
    rule: 'The last two digits must form a number divisible by 4.',
    example: { number: 1324, mark: { tail: 2 }, lines: ['Last two digits = 24', '24 ÷ 4 = 6'], result: true, alt: { number: 5732, mark: { tail: 2 }, lines: ['Last two digits = 32', '32 ÷ 4 = 8'], result: true } },
    shortcuts: [
      {
        title: 'Halve twice',
        rule: 'Take the last two digits and divide by 2 twice.',
        more: ['If both results are whole numbers, the original number is divisible by 4.'],
        examples: [{ number: 76, mark: { tail: 2 }, lines: ['76 → 38 → 19'], result: true, alt: { number: 92, mark: { tail: 2 }, lines: ['92 → 46 → 23'], result: true } }]
      },
      {
        title: 'Even tens digit',
        rule: 'If the tens digit is even, the units digit must be 0, 4 or 8.',
        examples: [{ number: 248, mark: { tail: 2 }, lines: ['Tens digit = 4 (even)', 'Units digit = 8'], result: true, alt: { number: 3604, mark: { tail: 2 }, lines: ['Tens digit = 0 (even)', 'Units digit = 4'], result: true } }]
      },
      {
        title: 'Odd tens digit',
        rule: 'If the tens digit is odd, the units digit must be 2 or 6.',
        examples: [{ number: 136, mark: { tail: 2 }, lines: ['Tens digit = 3 (odd)', 'Units digit = 6'], result: true, alt: { number: 9712, mark: { tail: 2 }, lines: ['Tens digit = 1 (odd)', 'Units digit = 2'], result: true } }]
      }
    ]
  },
  {
    d: 5, summary: 'The number ends in 0 or 5.',
    rule: 'The number must end in 0 or 5.',
    example: { number: 1235, mark: { tail: 1 }, lines: ['The last digit is 5.'], result: true, alt: { number: 7860, mark: { tail: 1 }, lines: ['The last digit is 0.'], result: true } }
  },
  {
    d: 6, summary: 'Divisible by both 2 and 3.',
    rule: 'The number must be divisible by both 2 and 3.',
    example: { number: 1254, lines: ['The last digit is 4, so it is divisible by 2.', '1 + 2 + 5 + 4 = 12', '12 is divisible by 3.', 'Both conditions are satisfied.'], result: true, alt: { number: 3846, lines: ['The last digit is 6, so it is divisible by 2.', '3 + 8 + 4 + 6 = 21', '21 is divisible by 3.', 'Both conditions are satisfied.'], result: true } },
    shortcuts: [
      {
        title: 'Eliminate odd numbers first',
        rule: 'Always check whether the number is even before calculating the digit sum.',
        more: ['If the number is odd, stop immediately.'],
        examples: [{ number: 1257, mark: { tail: 1 }, lines: ['The last digit is 7.', 'The number is odd.', 'There is no need to calculate the digit sum.'], result: false, alt: { number: 4731, mark: { tail: 1 }, lines: ['The last digit is 1.', 'The number is odd.', 'There is no need to calculate the digit sum.'], result: false } }]
      }
    ]
  },
  {
    d: 7, summary: 'Double the last digit and subtract.',
    rule: 'Double the last digit and subtract it from the remaining number.',
    more: ['If the result is 0 or a multiple of 7, the original number is divisible by 7.', 'Repeat the process if necessary.'],
    example: { number: 203, mark: { tail: 1 }, lines: ['Last digit = 3', 'Double it = 6', 'Remaining number = 20', '20 − 6 = 14', '14 is divisible by 7.'], result: true, alt: { number: 546, mark: { tail: 1 }, lines: ['Last digit = 6', 'Double it = 12', 'Remaining number = 54', '54 − 12 = 42', '42 is divisible by 7.'], result: true } }
  },
  {
    d: 8, summary: 'Check the last three digits.',
    rule: 'The last three digits must form a number divisible by 8.',
    example: { number: 5128, mark: { tail: 3 }, lines: ['Last three digits = 128', '128 ÷ 8 = 16'], result: true, alt: { number: 3416, mark: { tail: 3 }, lines: ['Last three digits = 416', '416 ÷ 8 = 52'], result: true } },
    shortcuts: [
      {
        title: 'Halve three times',
        rule: 'Take the last three digits and divide by 2 three consecutive times.',
        more: ['Every result must be a whole number.'],
        examples: [{ number: 216, mark: { tail: 3 }, lines: ['216 → 108 → 54 → 27'], result: true, alt: { number: 344, mark: { tail: 3 }, lines: ['344 → 172 → 86 → 43'], result: true } }]
      }
    ]
  },
  {
    d: 9, summary: 'Sum of digits must be divisible by 9.',
    rule: 'Add all the digits together. If the sum is divisible by 9, the original number is also divisible by 9.',
    example: { number: 7263, lines: ['7 + 2 + 6 + 3 = 18', '18 is divisible by 9.'], result: true, alt: { number: 4581, lines: ['4 + 5 + 8 + 1 = 18', '18 is divisible by 9.'], result: true } },
    shortcuts: [
      {
        title: 'Ignore the digit 9',
        rule: 'When calculating the digit sum, ignore every occurrence of 9.',
        more: ['You can also ignore 0.'],
        examples: [{ number: 9279, mark: { ignore: [0, 3] }, lines: ['Ignore both 9s.', 'Remaining digits:', '2 + 7 = 9'], result: true, alt: { number: 6939, mark: { ignore: [1, 3] }, lines: ['Ignore both 9s.', 'Remaining digits:', '6 + 3 = 9'], result: true } }]
      },
      {
        title: 'Cancel pairs that add up to 9',
        rule: 'Look for pairs of digits that add up to 9.',
        more: ['If all digits are cancelled, the remaining sum is 0, which is divisible by 9.'],
        pairs: ['1 + 8 = 9', '2 + 7 = 9', '3 + 6 = 9', '4 + 5 = 9'],
        examples: [{ number: 1827, mark: { ignore: [0, 1, 2, 3] }, lines: ['1 + 8 = 9', '2 + 7 = 9', 'All digits have been cancelled.'], result: true, alt: { number: 3645, mark: { ignore: [0, 1, 2, 3] }, lines: ['3 + 6 = 9', '4 + 5 = 9', 'All digits have been cancelled.'], result: true } }]
      }
    ]
  },
  {
    d: 10, summary: 'The number ends in 0.',
    rule: 'The number must end in 0.',
    example: { number: 1250, mark: { tail: 1 }, lines: ['The last digit is 0.'], result: true, alt: { number: 4870, mark: { tail: 1 }, lines: ['The last digit is 0.'], result: true } }
  },
  {
    d: 11, summary: 'Alternating digit sums differ by 0 or 11.',
    rule: 'Add the digits in alternating positions separately. Find the difference between the two sums.',
    more: ['If the difference is 0 or a multiple of 11, the number is divisible by 11.'],
    example: { number: 1331, mark: { alt: true }, lines: ['First group = 1 + 3 = 4', 'Second group = 3 + 1 = 4', '4 − 4 = 0'], result: true, alt: { number: 2728, mark: { alt: true }, lines: ['First group = 2 + 2 = 4', 'Second group = 7 + 8 = 15', '15 − 4 = 11'], result: true } },
    shortcuts: [
      {
        title: 'Three-digit numbers',
        rule: 'For three-digit numbers, add the two outer digits and subtract the middle digit.',
        more: ['Check whether the result is 0 or a multiple of 11.'],
        examples: [
          { number: 352, mark: { alt: true }, lines: ['3 + 2 − 5 = 0'], result: true, alt: { number: 418, mark: { alt: true }, lines: ['4 + 8 − 1 = 11'], result: true } },
          { number: 759, mark: { alt: true }, lines: ['7 + 9 − 5 = 11 ✓'], result: true, alt: { number: 836, mark: { alt: true }, lines: ['8 + 6 − 3 = 11 ✓'], result: true } }
        ]
      }
    ]
  },
  {
    d: 12, summary: 'Divisible by both 3 and 4.',
    rule: 'The number must be divisible by both 3 and 4.',
    example: { number: 1224, lines: ['1 + 2 + 2 + 4 = 9', '9 is divisible by 3.', 'Last two digits = 24', '24 is divisible by 4.', 'Both conditions are satisfied.'], result: true, alt: { number: 3516, lines: ['3 + 5 + 1 + 6 = 15', '15 is divisible by 3.', 'Last two digits = 16', '16 is divisible by 4.', 'Both conditions are satisfied.'], result: true } },
    shortcuts: [
      {
        title: 'Check divisibility by 4 first',
        rule: 'Check the last two digits before calculating the digit sum.',
        more: ['If the number is not divisible by 4, stop immediately.'],
        examples: [{ number: 372, mark: { tail: 2 }, lines: ['Last two digits = 72', '72 is divisible by 4.', '3 + 7 + 2 = 12', '12 is divisible by 3.'], result: true, alt: { number: 5148, mark: { tail: 2 }, lines: ['Last two digits = 48', '48 is divisible by 4.', '5 + 1 + 4 + 8 = 18', '18 is divisible by 3.'], result: true } }]
      }
    ]
  },
  {
    d: 13, summary: 'Multiply the last digit by 4 and add.',
    rule: 'Multiply the last digit by 4 and add it to the remaining number.',
    more: ['If the result is divisible by 13, the original number is also divisible by 13.', 'Repeat the process if necessary.'],
    example: { number: 286, mark: { tail: 1 }, lines: ['Last digit = 6', '6 × 4 = 24', 'Remaining number = 28', '28 + 24 = 52', '52 ÷ 13 = 4'], result: true, alt: { number: 351, mark: { tail: 1 }, lines: ['Last digit = 1', '1 × 4 = 4', 'Remaining number = 35', '35 + 4 = 39', '39 ÷ 13 = 3'], result: true } }
  },
  {
    d: 14, summary: 'Divisible by both 2 and 7.',
    rule: 'The number must be divisible by both 2 and 7.',
    example: { number: 322, lines: ['The last digit is 2, so it is divisible by 2.', 'Check divisibility by 7.', '32 − (2 × 2) = 28', '28 is divisible by 7.', 'Both conditions are satisfied.'], result: true, alt: { number: 574, lines: ['The last digit is 4, so it is divisible by 2.', 'Check divisibility by 7.', '57 − (4 × 2) = 49', '49 is divisible by 7.', 'Both conditions are satisfied.'], result: true } }
  },
  {
    d: 15, summary: 'Divisible by both 3 and 5.',
    rule: 'The number must be divisible by both 3 and 5.',
    example: { number: 345, lines: ['The last digit is 5.', '3 + 4 + 5 = 12', '12 is divisible by 3.', 'Both conditions are satisfied.'], result: true, alt: { number: 2175, lines: ['The last digit is 5.', '2 + 1 + 7 + 5 = 15', '15 is divisible by 3.', 'Both conditions are satisfied.'], result: true } },
    shortcuts: [
      {
        title: 'Check the last digit first',
        rule: 'If the last digit is neither 0 nor 5, stop immediately.',
        more: ['Otherwise, check divisibility by 3.'],
        examples: [{ number: 735, mark: { tail: 1 }, lines: ['Last digit = 5', '7 + 3 + 5 = 15', '15 is divisible by 3.'], result: true, alt: { number: 1845, mark: { tail: 1 }, lines: ['Last digit = 5', '1 + 8 + 4 + 5 = 18', '18 is divisible by 3.'], result: true } }]
      }
    ]
  },
  {
    d: 16, summary: 'Check the last four digits, or halve four times.',
    rule: 'The last four digits must form a number divisible by 16.',
    more: ['Alternatively, halve the number four consecutive times. Every result must be a whole number.'],
    example: { number: 1248, mark: { tail: 4 }, lines: ['1,248 ÷ 2 = 624', '624 ÷ 2 = 312', '312 ÷ 2 = 156', '156 ÷ 2 = 78', 'All four results are whole numbers.'], result: true, alt: { number: 3136, mark: { tail: 4 }, lines: ['3,136 ÷ 2 = 1,568', '1,568 ÷ 2 = 784', '784 ÷ 2 = 392', '392 ÷ 2 = 196', 'All four results are whole numbers.'], result: true } }
  },
  {
    d: 17, summary: 'Multiply the last digit by 5 and subtract.',
    rule: 'Multiply the last digit by 5 and subtract it from the remaining number.',
    more: ['If the result is 0 or a multiple of 17, the original number is divisible by 17.', 'Repeat the process if necessary.'],
    example: { number: 221, mark: { tail: 1 }, lines: ['Last digit = 1', '1 × 5 = 5', 'Remaining number = 22', '22 − 5 = 17'], result: true, alt: { number: 357, mark: { tail: 1 }, lines: ['Last digit = 7', '7 × 5 = 35', 'Remaining number = 35', '35 − 35 = 0'], result: true } }
  },
  {
    d: 18, summary: 'Divisible by both 2 and 9.',
    rule: 'The number must be divisible by both 2 and 9.',
    example: { number: 1458, lines: ['The last digit is 8, so it is divisible by 2.', '1 + 4 + 5 + 8 = 18', '18 is divisible by 9.', 'Both conditions are satisfied.'], result: true, alt: { number: 2358, lines: ['The last digit is 8, so it is divisible by 2.', '2 + 3 + 5 + 8 = 18', '18 is divisible by 9.', 'Both conditions are satisfied.'], result: true } },
    shortcuts: [
      {
        title: 'Check whether it is even first',
        rule: 'If the number is odd, stop immediately.',
        more: ['Otherwise, check divisibility by 9.'],
        examples: [{ number: 729, mark: { tail: 1 }, lines: ['The last digit is 9.', 'The number is odd.', 'There is no need to calculate the digit sum.'], result: false, alt: { number: 1431, mark: { tail: 1 }, lines: ['The last digit is 1.', 'The number is odd.', 'There is no need to calculate the digit sum.'], result: false } }]
      }
    ]
  },
  {
    d: 19, summary: 'Double the last digit and add.',
    rule: 'Double the last digit and add it to the remaining number.',
    more: ['If the result is divisible by 19, the original number is also divisible by 19.', 'Repeat the process if necessary.'],
    example: { number: 247, mark: { tail: 1 }, lines: ['Last digit = 7', '7 × 2 = 14', 'Remaining number = 24', '24 + 14 = 38', '38 ÷ 19 = 2'], result: true, alt: { number: 361, mark: { tail: 1 }, lines: ['Last digit = 1', '1 × 2 = 2', 'Remaining number = 36', '36 + 2 = 38', '38 ÷ 19 = 2'], result: true } }
  },
  {
    d: 20, summary: 'Last two digits are 00, 20, 40, 60 or 80.',
    rule: 'The last two digits must be one of the following:',
    more: ['00, 20, 40, 60, 80'],
    example: { number: 1260, mark: { tail: 2 }, lines: ['Last two digits = 60'], result: true, alt: { number: 3480, mark: { tail: 2 }, lines: ['Last two digits = 80'], result: true } }
  }
];

export const shortcutsIntro = 'Discover faster ways to calculate, eliminate unnecessary steps and recognise numerical patterns. These are supplementary techniques that can be used alongside the standard divisibility rules.';
export const rulesIntro = 'Quickly determine whether a number is divisible by another number without performing long division.';

export const patternsIntro = 'Many divisibility rules share the same underlying mathematical principles. Learn the patterns to reduce the number of individual rules you need to memorise.';

// rows: [left, right] pairs shown as a small table; head labels its columns (optional).
export const patterns = [
  { title: 'Check the last digit', divisors: [2, 5, 10], technique: 'Look only at the final digit to determine divisibility.' },
  { title: 'Check the last few digits', divisors: [4, 8, 16, 20], technique: 'Focus on the final two, three or four digits.', rows: [['4', 'Last 2 digits'], ['8', 'Last 3 digits'], ['16', 'Last 4 digits'], ['20', 'Last 2 digits']] },
  { title: 'Add the digits', divisors: [3, 9], technique: 'Calculate the digit sum, ignore unnecessary digits and cancel useful groups.' },
  {
    title: 'Combine two divisibility rules', divisors: [6, 12, 14, 15, 18],
    technique: 'Break the divisor into two factors that are coprime, meaning they have no common factor greater than 1.',
    rows: [['6', 'Check 2 and 3'], ['12', 'Check 3 and 4'], ['14', 'Check 2 and 7'], ['15', 'Check 3 and 5'], ['18', 'Check 2 and 9']],
    notes: ['Both conditions must be satisfied.', 'Important: the two factors must be coprime for this combined test to work. For example, checking divisibility by 2 and 6 is insufficient to establish divisibility by 12.']
  },
  {
    title: 'Modify the last digit', divisors: [7, 13, 17, 19],
    technique: 'Remove the last digit, multiply it by a specific number and add or subtract the result from the remaining number.',
    head: ['Divisor', 'Multiply last digit by', 'Then'],
    rows: [['7', '2', 'Subtract'], ['13', '4', 'Add'], ['17', '5', 'Subtract'], ['19', '2', 'Add']],
    notes: ['Repeat if necessary until the result is easy to evaluate.', 'A result of zero or a negative multiple of the divisor also indicates divisibility.']
  },
  { title: 'Alternating digit sums', divisors: [11], technique: 'Add alternating digits separately and calculate the difference between the two sums.', notes: ['The result must be 0 or a multiple of 11.'] },
  {
    title: 'Repeated halving', divisors: [2, 4, 8, 16],
    technique: 'Recognise that these numbers are powers of 2.',
    rows: [['2', 'Halve once'], ['4', 'Halve twice'], ['8', 'Halve three times'], ['16', 'Halve four times']],
    notes: ['Every intermediate result must be a whole number.']
  }
];

export const orderIntro = 'Learn related rules together. Gradually introduce more challenging techniques as you become comfortable with the previous ones.';

export const stages = [
  { divisors: [2, 5, 10, 20], focus: 'Visual recognition', goal: 'Recognise divisibility almost instantly by looking at the final digit or digits.' },
  { divisors: [3, 9], focus: 'Digit sums and cancellation', goal: 'Improve mental addition, recognise useful digit combinations and eliminate unnecessary calculations.', extra: 'Practise ignoring digits and cancelling pairs instead of always adding every digit sequentially.' },
  { divisors: [4, 8, 16], focus: 'Repeated halving and numerical patterns', goal: 'Develop mental division skills and understand the relationship between powers of 2.' },
  { divisors: [6, 12, 15, 18], focus: 'Combining existing knowledge', goal: 'Learn to apply two divisibility rules together and identify which condition should be checked first.', extra: 'Practise eliminating impossible answers as early as possible.' },
  { divisors: [11], focus: 'Alternating digit sums', goal: 'Develop the ability to mentally organise digits into separate groups and recognise alternating patterns.' },
  { divisors: [7, 14], focus: 'Subtraction technique', goal: 'Practise transforming a larger number into a smaller number that is easier to evaluate.' },
  { divisors: [13, 17, 19], focus: 'Advanced mental shortcuts', goal: 'Develop confidence in multi-step mental calculations involving multiplication, addition and subtraction.' }
];

export const tips = {
  title: 'How to Practise Effectively',
  items: [
    'Focus on one group of related divisors at a time.',
    'Begin with smaller numbers and gradually increase the number of digits.',
    'Prioritise accuracy before speed.',
    'Understand the rule before trying to memorise it.',
    'Check the easiest condition first.',
    'Eliminate unnecessary calculations.',
    'Experiment with different methods of reaching the same answer.',
    'Try to recognise patterns instead of performing every calculation mechanically.',
    'Occasionally mix previously learned divisors with new ones.',
    'Revisit difficult rules after a break.',
    'Use short, focused practice sessions.',
    'Apply divisibility rules to numbers you encounter in everyday life.'
  ],
  start: {
    title: 'Suggested starting exercise',
    text: 'Practise divisibility by 3 and 9 together using four-digit numbers.',
    more: 'Experiment with ignoring digits, cancelling pairs and grouping digits differently.'
  },
  objective: 'The objective is to develop mathematical flexibility alongside accuracy and speed.'
};
