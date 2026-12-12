import { formatNaira } from '../../common/utils/money.util';

export enum NotificationTemplate {
  OtpCode = 'otp_code',
  OrderConfirmed = 'order_confirmed',
  TicketLink = 'ticket_link',
  PaymentUnfulfillable = 'payment_unfulfillable',
  EventReminder = 'event_reminder',
  EventChanged = 'event_changed',
  EventCancelled = 'event_cancelled',
  RefundUpdate = 'refund_update',
  CapacityDecision = 'capacity_decision',
  PayoutUpdate = 'payout_update',
  HostMessage = 'host_message',
  HostVerificationUpdate = 'host_verification_update',
  EventReviewDecision = 'event_review_decision',
  GateStaffInvite = 'gate_staff_invite',
  SupportReceived = 'support_received',
  SupportReply = 'support_reply',
  SupportResolved = 'support_resolved',
  BreachAlert = 'breach_alert',
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));
const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v ?? 0));

export function formatLagosDate(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', dateStyle: 'full', timeStyle: 'short' }).format(date);
}

/** Simple, accessible layout: large text, good contrast, a single call to action. */
function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }, footer?: string): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#1a1a1a">${p}</p>`).join('');
  const button = cta
    ? `<p style="margin:24px 0"><a href="${escapeHtml(cta.url)}" style="background:#111;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-size:16px">${escapeHtml(cta.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f6f4;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto;background:#fff;padding:32px;border-radius:8px">
<h1 style="margin:0 0 20px;font-size:22px;color:#111">${escapeHtml(title)}</h1>${body}${button}
<p style="margin:32px 0 0;font-size:13px;color:#555">${footer ?? 'Slotty by SlottyAfrica Limited'}</p></div></body></html>`;
}

function textVersion(title: string, lines: string[], url?: string, footer?: string): string {
  return [title, '', ...lines, ...(url ? ['', url] : []), '', footer ?? 'Slotty by SlottyAfrica Limited'].join('\n');
}

type Vars = Record<string, unknown>;

/** Renders an email. All interpolated values are HTML-escaped. */
export function renderEmail(template: NotificationTemplate, v: Vars): RenderedEmail {
  const e = (key: string): string => escapeHtml(v[key]);
  switch (template) {
    case NotificationTemplate.OtpCode: {
      const subject = `Your Slotty code is ${str(v.code)}`;
      const lines = [`Your one-time code is ${str(v.code)}.`, `It expires in ${str(v.minutes)} minutes. Never share this code with anyone, including Slotty staff.`];
      return { subject, html: layout('Your Slotty code', [`Your one-time code is <strong style="font-size:24px;letter-spacing:4px">${e('code')}</strong>.`, escapeHtml(lines[1])]), text: textVersion('Your Slotty code', lines) };
    }
    case NotificationTemplate.OrderConfirmed: {
      const subject = `Your tickets for ${str(v.eventTitle)}`;
      const lines = [
        `Hi ${str(v.buyerName)}, your order ${str(v.orderReference)} is confirmed.`,
        `${str(v.ticketCount)} ticket(s) for ${str(v.eventTitle)} on ${formatLagosDate(v.startAt)}.`,
        `Total paid: ${formatNaira(num(v.totalMinor))}. Each ticket has its own QR code; show it at the gate.`,
      ];
      // QR images are attached inline at send time (see TicketsService); each is referenced by content id.
      const qrTickets = Array.isArray(v.qrTickets) ? (v.qrTickets as { publicId: string; ticketTypeName: string; contentId: string }[]) : [];
      const qrHtml = qrTickets.map(
        (t, i) =>
          `<div style="text-align:center;margin:0 0 24px"><img src="cid:${escapeHtml(t.contentId)}" width="240" height="240" alt="QR code for ticket ${escapeHtml(t.publicId)}" style="display:block;margin:0 auto"/>` +
          `<div style="font-size:14px;color:#333">Ticket ${i + 1}: ${escapeHtml(t.ticketTypeName)} · ${escapeHtml(t.publicId)}</div></div>`,
      );
      const more = num(v.qrOmitted) > 0 ? [escapeHtml(`${num(v.qrOmitted)} more ticket(s) are in your Slotty account.`)] : [];
      const qrText = qrTickets.length ? ['Your QR codes are attached to this email. You can also open them in your Slotty account.'] : [];
      return {
        subject,
        html: layout('You are going!', [...lines.map(escapeHtml), ...qrHtml, ...more], { label: 'View my tickets', url: str(v.ticketsUrl) }),
        text: textVersion('You are going!', [...lines, ...qrText], str(v.ticketsUrl)),
      };
    }
    case NotificationTemplate.PaymentUnfulfillable: {
      const subject = `We could not complete your order ${str(v.orderReference)}`;
      const lines = [
        `Hi ${str(v.buyerName)}, your payment for ${str(v.eventTitle)} was received, but the tickets sold out before it was confirmed.`,
        `A full refund of ${formatNaira(num(v.amountMinor))} has been started automatically. Refunds usually reach your account within 5 to 10 working days.`,
      ];
      return { subject, html: layout('Your payment is being refunded', lines.map(escapeHtml)), text: textVersion('Your payment is being refunded', lines) };
    }
    case NotificationTemplate.EventReminder: {
      const when = v.when === 'today' ? 'today' : 'tomorrow';
      const subject = `Reminder: ${str(v.eventTitle)} is ${when}`;
      const lines = [`${str(v.eventTitle)} starts ${formatLagosDate(v.startAt)}.`, `Venue: ${str(v.venue)}.`, 'Have your QR code ready at the gate.'];
      return { subject, html: layout(`See you ${when}!`, lines.map(escapeHtml), { label: 'Open my tickets', url: str(v.ticketsUrl) }), text: textVersion(`See you ${when}!`, lines, str(v.ticketsUrl)) };
    }
    case NotificationTemplate.EventChanged: {
      const subject = `Update: ${str(v.eventTitle)} has changed`;
      const lines = [`The host has updated ${str(v.eventTitle)}.`, ...(Array.isArray(v.changes) ? v.changes.map(str) : [])];
      return { subject, html: layout('Event details changed', lines.map(escapeHtml), { label: 'View my tickets', url: str(v.ticketsUrl) }), text: textVersion('Event details changed', lines, str(v.ticketsUrl)) };
    }
    case NotificationTemplate.EventCancelled: {
      const subject = `${str(v.eventTitle)} has been cancelled`;
      const lines = [
        `We are sorry: ${str(v.eventTitle)} has been cancelled.`,
        ...(v.reason ? [`Reason: ${str(v.reason)}`] : []),
        v.refundStarted ? 'A refund for your paid tickets has been started automatically.' : 'Your tickets are no longer valid.',
      ];
      return { subject, html: layout('Event cancelled', lines.map(escapeHtml)), text: textVersion('Event cancelled', lines) };
    }
    case NotificationTemplate.RefundUpdate: {
      const subject = `Refund update for ${str(v.eventTitle)}`;
      const lines = [`Your refund of ${formatNaira(num(v.amountMinor))} for ${str(v.eventTitle)} is now: ${str(v.status)}.`, ...(v.note ? [`Note: ${str(v.note)}`] : [])];
      return { subject, html: layout('Refund update', lines.map(escapeHtml)), text: textVersion('Refund update', lines) };
    }
    case NotificationTemplate.CapacityDecision: {
      const approved = v.status === 'APPROVED';
      const subject = `Capacity request ${approved ? 'approved' : 'declined'}: ${str(v.eventTitle)}`;
      const lines = [
        approved
          ? `Your request for ${str(v.ticketTypeName)} was approved. New capacity: ${str(v.approvedCapacity)}.`
          : `Your request for more ${str(v.ticketTypeName)} capacity was declined.`,
        ...(v.note ? [`Note from Slotty: ${str(v.note)}`] : []),
      ];
      return { subject, html: layout('Capacity request update', lines.map(escapeHtml), { label: 'Open dashboard', url: str(v.dashboardUrl) }), text: textVersion('Capacity request update', lines, str(v.dashboardUrl)) };
    }
    case NotificationTemplate.PayoutUpdate: {
      const subject = `Payout ${str(v.status).toLowerCase()}: ${formatNaira(num(v.amountMinor))}`;
      const lines = [`Your payout ${str(v.reference)} of ${formatNaira(num(v.amountMinor))} is now ${str(v.status)}.`, ...(v.note ? [`Note: ${str(v.note)}`] : [])];
      return { subject, html: layout('Payout update', lines.map(escapeHtml)), text: textVersion('Payout update', lines) };
    }
    case NotificationTemplate.HostMessage: {
      const subject = str(v.subject);
      const footer = `You received this because you have a ticket for ${escapeHtml(v.eventTitle)} hosted by ${escapeHtml(v.hostName)}. <a href="${escapeHtml(v.unsubscribeUrl)}">Unsubscribe from this host's messages</a>.`;
      const paragraphs = str(v.body).split(/\n{2,}/).map((p) => escapeHtml(p).replace(/\n/g, '<br>'));
      return {
        subject,
        html: layout(str(v.subject), paragraphs, undefined, footer),
        text: textVersion(str(v.subject), [str(v.body)], undefined, `Unsubscribe from ${str(v.hostName)}'s messages: ${str(v.unsubscribeUrl)}`),
      };
    }
    case NotificationTemplate.HostVerificationUpdate: {
      const subject = `Host verification ${str(v.status).toLowerCase()}`;
      const lines = [`Your host verification status is now ${str(v.status)}.`, ...(v.note ? [`Note: ${str(v.note)}`] : [])];
      return { subject, html: layout('Verification update', lines.map(escapeHtml)), text: textVersion('Verification update', lines) };
    }
    case NotificationTemplate.EventReviewDecision: {
      const subject = `${str(v.eventTitle)}: ${str(v.decision)}`;
      const lines = [`Your event ${str(v.eventTitle)} was ${str(v.decision).toLowerCase()}.`, ...(v.note ? [`Note: ${str(v.note)}`] : [])];
      return { subject, html: layout('Event review', lines.map(escapeHtml)), text: textVersion('Event review', lines) };
    }
    case NotificationTemplate.GateStaffInvite: {
      const subject = `You have been added as gate staff by ${str(v.hostName)}`;
      const lines = [`${str(v.hostName)} added you as gate staff on Slotty. Sign in with this email or phone to open the scanner.`];
      return { subject, html: layout('Gate staff access', lines.map(escapeHtml), { label: 'Open scanner', url: str(v.scannerUrl) }), text: textVersion('Gate staff access', lines, str(v.scannerUrl)) };
    }
    case NotificationTemplate.SupportReceived: {
      const subject = `We received your message (${str(v.reference)})`;
      const lines = [
        `Hi ${str(v.name)}, thanks for contacting Slotty. Your reference is ${str(v.reference)}.`,
        `Subject: ${str(v.subject)}`,
        'A member of our team will reply to this email address. Please quote your reference if you write to us again.',
      ];
      return { subject, html: layout('Message received', lines.map(escapeHtml)), text: textVersion('Message received', lines) };
    }
    case NotificationTemplate.SupportReply: {
      const subject = `Re: ${str(v.subject)} (${str(v.reference)})`;
      const paragraphs = str(v.message).split(/\n{2,}/).map((p) => escapeHtml(p).replace(/\n/g, '<br>'));
      const footer = `Reference ${escapeHtml(v.reference)}. Slotty by SlottyAfrica Limited`;
      return {
        subject,
        html: layout('Reply from Slotty support', paragraphs, undefined, footer),
        text: textVersion('Reply from Slotty support', [str(v.message)], undefined, `Reference ${str(v.reference)}. Slotty by SlottyAfrica Limited`),
      };
    }
    case NotificationTemplate.SupportResolved: {
      const subject = `Resolved: ${str(v.subject)} (${str(v.reference)})`;
      const lines = [`We have marked your request ${str(v.reference)} as resolved.`, ...(v.note ? [str(v.note)] : []), 'If this did not solve your problem, reply to this email and quote your reference.'];
      return { subject, html: layout('Request resolved', lines.map(escapeHtml)), text: textVersion('Request resolved', lines) };
    }
    case NotificationTemplate.BreachAlert: {
      const subject = `[Data breach] ${str(v.severity)}: ${str(v.title)}`;
      const lines = [
        `A personal data breach was recorded: ${str(v.title)} (severity ${str(v.severity)}, about ${num(v.affectedUsersCount).toLocaleString('en-NG')} people affected).`,
        `Detected: ${formatLagosDate(v.detectedAt)}.`,
        `Under the NDPA the NDPC must be notified within 72 hours of becoming aware of it: by ${formatLagosDate(v.ndpcDeadline)}.`,
        'Record the notification in the admin console once it is sent.',
      ];
      return { subject, html: layout('Data breach recorded', lines.map(escapeHtml)), text: textVersion('Data breach recorded', lines) };
    }
    case NotificationTemplate.TicketLink: {
      const subject = `Your tickets for ${str(v.eventTitle)}`;
      const lines = [`Your tickets for ${str(v.eventTitle)}: ${str(v.ticketsUrl)}`];
      return { subject, html: layout(subject, lines.map(escapeHtml)), text: textVersion(subject, lines) };
    }
  }
}

/** SMS / WhatsApp bodies: short, no personal data beyond what the recipient already has. */
export function renderShortText(template: NotificationTemplate, v: Vars): string {
  switch (template) {
    case NotificationTemplate.OtpCode:
      return `Your Slotty code is ${str(v.code)}. It expires in ${str(v.minutes)} min. Do not share it.`;
    case NotificationTemplate.TicketLink:
    case NotificationTemplate.OrderConfirmed:
      return `Slotty: your tickets for ${str(v.eventTitle)} are ready: ${str(v.ticketsUrl)}`;
    case NotificationTemplate.EventReminder:
      return `Slotty reminder: ${str(v.eventTitle)} is ${v.when === 'today' ? 'today' : 'tomorrow'}. Tickets: ${str(v.ticketsUrl)}`;
    default:
      return renderEmail(template, v).text.slice(0, 300);
  }
}
