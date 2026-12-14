/**
 * Verification tests for CAF HUB CENTRE Firestore Security Rules (Dirty Dozen).
 * Can be executed against Firebase Emulator with @firebase/rules-unit-testing when running emulator suite.
 */
export const dirtyDozenPayloads = [
  {
    name: 'Shadow Field Injection on Product',
    collection: 'products',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'iphone-16', modelName: 'iPhone 16', isVerifiedHack: true },
  },
  {
    name: 'Unauthenticated Product Mutation',
    collection: 'products',
    expected: 'PERMISSION_DENIED',
    auth: null,
  },
  {
    name: 'Unverified Email Admin Spoof',
    collection: 'products',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'spoof', email: 'kelpikl30@gmail.com', email_verified: false },
  },
  {
    name: 'ID Poisoning (>128 chars)',
    collection: 'products',
    expected: 'PERMISSION_DENIED',
    docId: 'a'.repeat(200),
  },
  {
    name: 'Blanket Order List Scraping',
    collection: 'orders',
    expected: 'PERMISSION_DENIED',
    operation: 'list',
  },
  {
    name: 'Cross-User Order Read',
    collection: 'orders',
    expected: 'PERMISSION_DENIED',
    operation: 'get',
  },
  {
    name: 'Order Total Tampering (<= 0)',
    collection: 'orders',
    expected: 'PERMISSION_DENIED',
    payload: { totalKes: -500 },
  },
  {
    name: 'Order Terminal State Bypass on Create',
    collection: 'orders',
    expected: 'PERMISSION_DENIED',
    payload: { paymentStatus: 'paid', orderStatus: 'completed' },
  },
  {
    name: 'Timestamp Forgery',
    collection: 'orders',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    name: 'Enquiry PII Scraping',
    collection: 'enquiries',
    expected: 'PERMISSION_DENIED',
    operation: 'get',
  },
  {
    name: 'Self-Admin Escalation',
    collection: 'admins',
    expected: 'PERMISSION_DENIED',
    payload: { email: 'attacker@example.com', role: 'owner' },
  },
  {
    name: 'Oversized Enquiry Message',
    collection: 'enquiries',
    expected: 'PERMISSION_DENIED',
    payload: { message: 'x'.repeat(5000) },
  },
];
