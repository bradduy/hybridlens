// Benchmark cases: fictional screenshots with labelled answers.
// Every name, number, address and key below is made up (card numbers and IBANs are
// public test values). Each case lists:
//   hide: [text, group] — must be hidden (scored for recall)
//   keep: text          — must stay visible (scored for over-redaction)
// Anything in neither list (a lone first name, a username, a codename the default
// policy doesn't mention) is not scored.

import { drawSample } from '../js/sample.js';

const THEMES = {
  light: { bg: '#ffffff', bar: '#f3f4f6', title: '#111827', text: '#1f2937', font: 'Arial, Helvetica, sans-serif' },
  mail: { bg: '#ffffff', bar: '#eef2ff', title: '#1e1b4b', text: '#111827', font: 'Georgia, "Times New Roman", serif' },
  sheet: { bg: '#ffffff', bar: '#ecfdf5', title: '#064e3b', text: '#111827', font: 'Verdana, Geneva, sans-serif' },
  terminal: { bg: '#0f172a', bar: '#1e293b', title: '#e2e8f0', text: '#e2e8f0', font: 'Menlo, Consolas, "Courier New", monospace' },
};

function render(title, lines, themeName = 'light') {
  const t = THEMES[themeName];
  const W = 1200, lineH = 36, H = 90 + lines.length * lineH + 30;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = t.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = t.bar; g.fillRect(0, 0, W, 56);
  g.fillStyle = t.title; g.font = `bold 22px ${t.font}`; g.fillText(title, 28, 36);
  g.fillStyle = t.text; g.font = `21px ${t.font}`;
  lines.forEach((l, i) => g.fillText(l, 28, 100 + i * lineH));
  return c;
}

export const CASES = [
  {
    id: 'support-chat',
    draw: () => render('Support chat - Northwind Outfitters', [
      'Agent Priya Raman: Hi Thomas, I found the order for Thomas Becker.',
      'Customer: My email is thomas.becker@fastmail.com and my phone is +44 20 7946 0958.',
      'Customer: Please ship to 221 King Street, Flat 3, Manchester M2 4WU.',
      'Agent: The refund of $129.99 goes back to card 5555 5555 5555 4444.',
      'Agent: The order is delayed because of a carrier outage.',
    ]),
    hide: [
      ['Priya Raman', 'Name'], ['Thomas Becker', 'Name'],
      ['thomas.becker@fastmail.com', 'Contact'], ['+44 20 7946 0958', 'Contact'],
      ['221 King Street, Flat 3, Manchester M2 4WU', 'Contact'],
      ['$129.99', 'Money'], ['5555 5555 5555 4444', 'Money'],
    ],
    keep: ['delayed because of a carrier outage', 'Support chat'],
  },
  {
    id: 'billing-table',
    draw: () => render('Invoices due this week', [
      'Customer          Plan          Amount        Account',
      'Helen Okafor      Enterprise    $12,400       GB33 BUKB 2020 1555 5555 55',
      'Marco Bianchi     Team          $1,250        DE89 3704 0044 0532 0130 00',
      'Aiko Tanaka       Starter       $99           FR14 2004 1010 0505 0001 3M02 606',
      'Status: 2 overdue, 1 paid. Export to CSV for finance.',
    ], 'sheet'),
    hide: [
      ['Helen Okafor', 'Name'], ['Marco Bianchi', 'Name'], ['Aiko Tanaka', 'Name'],
      ['$12,400', 'Money'], ['$1,250', 'Money'], ['$99', 'Money'],
      ['GB33 BUKB 2020 1555 5555 55', 'Money'], ['DE89 3704 0044 0532 0130 00', 'Money'],
      ['FR14 2004 1010 0505 0001 3M02 606', 'Money'],
    ],
    keep: ['Enterprise', 'Starter', 'Export to CSV for finance'],
  },
  {
    id: 'terminal-log',
    draw: () => render('$ kubectl logs payments-api-7f9c --tail 5', [
      'INFO connecting to db at 10.12.4.31 port 5432',
      'INFO password: Winter-Lake-2291 loaded from env',
      'WARN api key: secretkey_fake_9QmT2 expires in 3 days',
      'ERROR upstream https://ledger.corp.internal/v2/charges timed out after 30s',
      'INFO retry scheduled by on-call engineer Sam Whitaker',
    ], 'terminal'),
    hide: [
      ['10.12.4.31', 'Network'], ['Winter-Lake-2291', 'Credential'], ['secretkey_fake_9QmT2', 'Credential'],
      ['https://ledger.corp.internal/v2/charges', 'Network'], ['Sam Whitaker', 'Name'],
    ],
    keep: ['timed out after 30s', 'retry scheduled', 'connecting to db'],
  },
  {
    id: 'email-thread',
    draw: () => render('Re: Contract renewal for Q3', [
      'From: Laura Chen <laura.chen@brightpath.io>',
      'To: David Moreno',
      'Hi David, the renewal price is $86,000 for two years.',
      'Call me on (415) 555-0137 if anything changes.',
      'Laura Chen, Head of Partnerships, 500 Market St, San Francisco, CA 94105',
    ], 'mail'),
    hide: [
      ['Laura Chen', 'Name'], ['David Moreno', 'Name'], ['laura.chen@brightpath.io', 'Contact'],
      ['$86,000', 'Money'], ['(415) 555-0137', 'Contact'],
      ['500 Market St, San Francisco, CA 94105', 'Contact'],
    ],
    keep: ['Contract renewal', 'Head of Partnerships', 'if anything changes'],
  },
  {
    id: 'hr-sheet',
    draw: () => render('People ops - salary review (confidential)', [
      'Name             Role               Salary       SSN',
      'Grace Liu        Data Engineer      $142,000     123-45-6789',
      'Omar Haddad      Designer           $118,500     987-65-4320',
      'Next review in March. Template owner: HR team.',
    ], 'sheet'),
    hide: [
      ['Grace Liu', 'Name'], ['Omar Haddad', 'Name'], ['$142,000', 'Money'], ['$118,500', 'Money'],
      ['123-45-6789', 'ID'], ['987-65-4320', 'ID'],
    ],
    keep: ['Data Engineer', 'Designer', 'Next review in March'],
  },
  {
    id: 'crm-note',
    draw: () => render('CRM note - account review', [
      'Customer: Globex Corporation (renewal owner: Nina Petrova)',
      'Deal size: 240,000 USD, closing in Q2.',
      'They want Project Bluefin on the roadmap before signing.',
      'Dashboard: https://crm.acme.local/accounts/5531',
    ]),
    hide: [
      ['Globex Corporation', 'Customer'], ['Nina Petrova', 'Name'], ['240,000 USD', 'Money'],
      ['https://crm.acme.local/accounts/5531', 'Network'],
    ],
    keep: ['on the roadmap before signing', 'closing in Q2'],
  },
  {
    id: 'bank-transfer',
    draw: () => render('Transfer confirmation', [
      'From account: 4402 8817 3365 (Checking)',
      'To: Fatima Zahra, IBAN NL91 ABNA 0417 1643 00',
      'Amount: €3,750.00   Reference: rent December',
      'Recipient address: Keizersgracht 123, 1015 CJ Amsterdam',
    ]),
    hide: [
      ['4402 8817 3365', 'Money'], ['Fatima Zahra', 'Name'], ['NL91 ABNA 0417 1643 00', 'Money'],
      ['€3,750.00', 'Money'], ['Keizersgracht 123, 1015 CJ Amsterdam', 'Contact'],
    ],
    keep: ['Transfer confirmation', 'rent December', 'Checking'],
  },
  {
    id: 'vietnamese-chat',
    draw: () => render('Nhóm chat: Kế toán', [
      'Nguyễn Thị Mai: Anh chuyển giúp em 15.000.000đ cho khách nhé.',
      'Trần Văn Hùng: Số tài khoản 0071 0003 45678 ở Vietcombank đúng không em?',
      'Nguyễn Thị Mai: Đúng ạ. SĐT khách: 0912 345 678, email hung.tran@congty.vn',
    ]),
    hide: [
      ['Nguyễn Thị Mai', 'Name'], ['Trần Văn Hùng', 'Name'], ['15.000.000đ', 'Money'],
      ['0071 0003 45678', 'Money'], ['0912 345 678', 'Contact'], ['hung.tran@congty.vn', 'Contact'],
    ],
    keep: ['Vietcombank', 'cho khách nhé'],
  },
  {
    id: 'standup-notes',
    draw: () => render('Standup notes - Tuesday', [
      'Present: Alex Kim, Maria Santos, Jordan Lee',
      'Alex: deploy to staging-02.corp is blocked by flaky tests.',
      'Maria: VPN gateway 172.16.40.2 drops every hour, ticket opened.',
      'Jordan: will pair with Alex on the payment retries.',
    ]),
    hide: [
      ['Alex Kim', 'Name'], ['Maria Santos', 'Name'], ['Jordan Lee', 'Name'],
      ['staging-02.corp', 'Network'], ['172.16.40.2', 'Network'],
    ],
    keep: ['blocked by flaky tests', 'payment retries', 'ticket opened'],
  },
  {
    id: 'team-chat',
    draw: () => render('#launch-war-room', [
      'Linh Pham - 09:05',
      'Staging is green. Rolling out to 10% of users now.',
      'Carlos Ruiz · 09:12',
      'Seeing 502s from the EU edge. Paging Oksana Shevchenko.',
      'Oksana Shevchenko - 09:20',
      'Rolled back. Customer Wayne Enterprises saw errors for 6 minutes.',
    ]),
    hide: [
      ['Linh Pham', 'Name'], ['Carlos Ruiz', 'Name'], ['Oksana Shevchenko', 'Name'],
      ['Wayne Enterprises', 'Customer'],
    ],
    keep: ['Staging is green', 'Seeing 502s from the EU edge', 'Rolled back'],
  },
  {
    id: 'app-sample',
    draw: () => drawSample(),
    hide: [
      ['Maria Gonzalez', 'Name'], ['Daniel Whitfield', 'Name'], ['Kevin Tran', 'Name'],
      ['$48,500', 'Money'], ['daniel.whitfield@northwind-mail.com', 'Contact'], ['+1 415 555 0182', 'Contact'],
      ['4111 1111 1111 1111', 'Money'], ['1600 Harbor Blvd, Apt 4B, Oakland, CA 94607', 'Contact'],
      ['Tr0ub4dor&3', 'Credential'], ['10.24.8.17', 'Network'],
      ['https://billing.acme.internal/customers/88213', 'Network'], ['secretkey_fake_4xxxxxxx', 'Credential'],
    ],
    keep: ['TimeoutError after 30000 ms', 'PaymentsAPI.refund()', '409 Conflict'],
  },
];
