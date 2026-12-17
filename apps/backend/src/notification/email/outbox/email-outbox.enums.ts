// SENT means the provider accepted the message, not that the mailbox received it.
// The statuses after SENT are reported later by the provider webhook
// (Scaleway TEM) and replace SENT; emails sent without a webhook stay SENT.
export enum EmailDeliveryStatus {
  PENDING = 'PENDING',
  SENDING = 'SENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  BLOCKLISTED = 'BLOCKLISTED',
  DEFERRED = 'DEFERRED',
  DELIVERED = 'DELIVERED',
  DROPPED = 'DROPPED',
  MAILBOX_NOT_FOUND = 'MAILBOX_NOT_FOUND',
  SPAM = 'SPAM',
}

/** Statuses only the provider webhook sets, after the email was SENT. */
export const PROVIDER_REPORTED_STATUSES = [
  EmailDeliveryStatus.BLOCKLISTED,
  EmailDeliveryStatus.DEFERRED,
  EmailDeliveryStatus.DELIVERED,
  EmailDeliveryStatus.DROPPED,
  EmailDeliveryStatus.MAILBOX_NOT_FOUND,
  EmailDeliveryStatus.SPAM,
] as const;

export enum EmailCategory {
  CALL_OUT = 'CALL_OUT',
  CALL_OUT_NO_RECIPIENTS = 'CALL_OUT_NO_RECIPIENTS',
  MANAGER_NOTIFICATION = 'MANAGER_NOTIFICATION',
  DIGEST = 'DIGEST',
  INVITE_REMINDER = 'INVITE_REMINDER',
  NOTIFICATION = 'NOTIFICATION',
  AUTH = 'AUTH',
  SUPPORT = 'SUPPORT',
  ACCOUNTING_BUNDLE = 'ACCOUNTING_BUNDLE',
}
