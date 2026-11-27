/**
 * Kind of an accounting document. Core only needs the value for notification
 * payloads; the documents themselves live in `src/ee/accounting`.
 */
export enum DocumentKind {
  CONTRACT = 'CONTRACT',
  INVOICE = 'INVOICE',
}
