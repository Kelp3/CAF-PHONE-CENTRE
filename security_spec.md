# Security Specification — CAF HUB CENTRE

## 1. Data Invariants
1. **Product Integrity**: Only verified administrators (`isAdmin()`) may create, update, or delete `/products/{productId}`. Product IDs must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), prices must be `>= 0`, stock quantities `>= 0`, and all string/array fields are bounded.
2. **Order PII Isolation**: `/orders/{orderId}` contains customer phone numbers and delivery notes. Unauthenticated users and other customers can NEVER read (`get` or `list`) another customer's orders. Only `isAdmin()` or the authenticated creator (`resource.data.userId == request.auth.uid`) may read an order.
3. **Order State & Integrity**: Newly created orders must start in `orderStatus == 'pending'`, with `paymentStatus in ['pending', 'stk_sent', 'whatsapp_initiated']`, `totalKes > 0`, bounded `items` array (`1..20`), and server-enforced timestamps (`createdAt == request.time`, `updatedAt == request.time`). Terminal states (`completed`, `cancelled`) cannot be modified by non-admins.
4. **Enquiry Isolation**: `/enquiries/{enquiryId}` documents can only be read, listed, updated, or deleted by `isAdmin()`. Creations require `status == 'new'` and `createdAt == request.time`.
5. **Admin Privilege Protection**: `/admins/{userId}` can only be read by `isAdmin()` or the matching UID, and written only by an existing `isAdmin()`. Users cannot self-assign admin status.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Product**: `{ id: "iphone-16", modelName: "iPhone 16", ..., isVerifiedHack: true }` -> `PERMISSION_DENIED` (`hasOnly` rejects unknown key).
2. **Unauthenticated Product Mutation**: Anonymous write to `/products/iphone-16-pro` -> `PERMISSION_DENIED`.
3. **Unverified Email Admin Spoof**: Token with `email: "kelpikl30@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
4. **ID Poisoning**: Document ID > 128 chars or containing `../` on `/products/{id}` -> `PERMISSION_DENIED` (`isValidId`).
5. **Blanket Order List Scraping**: Authenticated non-admin querying `/orders` without `where('userId', '==', uid)` -> `PERMISSION_DENIED` (`allow list` requires `isAdmin() || resource.data.userId == request.auth.uid`).
6. **Cross-User Order Read**: User B reading User A's `/orders/{orderId}` -> `PERMISSION_DENIED`.
7. **Order Total Tampering / Zero Total**: Creating `/orders/{id}` with `totalKes: -500` or `totalKes: 0` -> `PERMISSION_DENIED`.
8. **Order Terminal State Bypass**: User trying to set `paymentStatus: 'paid'` or `orderStatus: 'completed'` on creation -> `PERMISSION_DENIED`.
9. **Timestamp Forgery**: Creating `/orders/{id}` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
10. **Enquiry PII Scraping**: Non-admin reading `/enquiries/{id}` -> `PERMISSION_DENIED`.
11. **Self-Admin Escalation**: Authenticated customer writing `/admins/{uid}` with `role: "owner"` -> `PERMISSION_DENIED`.
12. **Denial-of-Wallet Oversized String/Array**: Sending 500KB string in `enquiry.message` or 200 items in `order.items` -> `PERMISSION_DENIED`.
