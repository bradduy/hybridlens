// Draws a realistic (but entirely fictional) team-chat screenshot for the demo.
// Every name, number and key below is made up; the card number is a public test number.
export function drawSample() {
  const W = 1200, H = 660;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f3f4f6'; g.fillRect(0, 0, W, 58);
  g.fillStyle = '#111827'; g.font = 'bold 24px Arial, Helvetica, sans-serif';
  g.fillText('# billing-escalations', 28, 38);
  g.fillStyle = '#6b7280'; g.font = '20px Arial, Helvetica, sans-serif';
  g.fillText('Acme Cloud - internal workspace', 300, 38);

  const msg = (y, author, time, lines) => {
    g.fillStyle = '#111827'; g.font = 'bold 22px Arial, Helvetica, sans-serif';
    g.fillText(author, 28, y);
    const w = g.measureText(author).width;
    g.fillStyle = '#6b7280'; g.font = '18px Arial, Helvetica, sans-serif';
    g.fillText(time, 40 + w, y);
    g.fillStyle = '#1f2937'; g.font = '22px Arial, Helvetica, sans-serif';
    lines.forEach((l, i) => g.fillText(l, 28, y + 36 + i * 34));
  };

  msg(100, 'Maria Gonzalez', '10:42 AM', [
    'Customer Daniel Whitfield was double-charged again. Contract value $48,500 per year.',
    'Email: daniel.whitfield@northwind-mail.com   Phone: +1 415 555 0182',
    'Card on file: 4111 1111 1111 1111   Ship to: 1600 Harbor Blvd, Apt 4B, Oakland, CA 94607',
    'Billing console login: ops-admin   password: Tr0ub4dor&3',
    'Prod DB 10.24.8.17   Ticket: https://billing.acme.internal/customers/88213',
    'API key: secretkey_fake_4xxxxxxx (rotate after fix)',
  ]);
  msg(430, 'Kevin Tran', '10:45 AM', [
    'On it. The nightly refund job failed with this error:',
    'RefundWorker: TimeoutError after 30000 ms (retry 3/3) while calling PaymentsAPI.refund()',
    'Stripe webhook returned 409 Conflict: refund already in progress for charge ch_3Pq',
  ]);
  g.fillStyle = '#9ca3af'; g.font = 'italic 18px Arial, Helvetica, sans-serif';
  g.fillText('Fictional sample - all names, numbers and keys are made up.', 28, H - 24);
  return c;
}

export const SAMPLE_QUESTION = 'Why did the refund job fail, and what should the team do next?';
