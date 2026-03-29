## Relevant Files

- `app/(public)/upload/page.tsx` - Prescription upload entry point for users.
- `app/(public)/orders/[id]/page.tsx` - Order details and timeline page for users.
- `app/api/upload/route.ts` - Upload endpoint for prescription files.
- `app/api/orders/route.ts` - Create order endpoint.
- `app/api/orders/[id]/route.ts` - Fetch/update order endpoint.
- `app/api/orders/[id]/create-payment-link/route.ts` - Razorpay payment link generation endpoint.
- `app/api/webhooks/razorpay/route.ts` - Razorpay webhook verification and payment status updates.
- `lib/services/upload-service.ts` - File validation + Supabase Storage upload orchestration.
- `lib/services/order-service.ts` - Order creation, state machine transitions, pricing, timeline events.
- `lib/services/payment-service.ts` - Payment link creation, webhook handling, retry/failure handling.
- `lib/services/refund-service.ts` - Refund flow orchestration for bad-fulfillment cases.
- `lib/domain/order-state-machine.ts` - Allowed status transition rules and validation helpers.
- `lib/domain/order-events.ts` - Typed event taxonomy and payload contracts for timeline entries.
- `lib/integrations/supabase/storage.ts` - Supabase storage client wrapper.
- `lib/integrations/supabase/db.ts` - Supabase database client wrapper.
- `lib/integrations/razorpay/client.ts` - Razorpay client and signature verification utilities.
- `supabase/migrations/*_create_orders_table.sql` - `orders` schema creation/update.
- `supabase/migrations/*_create_order_events_table.sql` - `order_events` schema creation/update.
- `supabase/migrations/*_refund_fields.sql` - Refund-related schema updates.
- `types/order.ts` - Core order, status, payment status, and timeline event types.
- `types/api.ts` - API request/response contracts.
- `lib/services/order-service.test.ts` - Unit tests for state transitions and business rules.
- `lib/services/payment-service.test.ts` - Unit tests for payment link and webhook handling.
- `app/api/webhooks/razorpay/route.test.ts` - Endpoint tests for webhook signature + payment events.
- `app/api/orders/[id]/route.test.ts` - Endpoint tests for order fetch/update behavior.

### Notes

- Keep all business rules in service/domain layers; API routes should stay thin.
- Enforce `price > 0` at backend validation even if UI later displays a free outcome.
- Track manual pharmacy/seller handoff in timeline events during Phase 1.
- Refunds are supported, returns are not; this must appear in user-visible content.

## Tasks

- [ ] 1.0 Set up data model and typed contracts for orders, timeline, and refunds
  - [ ] 1.1 Create/update Supabase schema for `orders` with required status/payment fields.
  - [ ] 1.2 Create `order_events` table for full timeline/auditability.
  - [ ] 1.3 Add refund-related fields/entities required for Phase 1 refund processing.
  - [ ] 1.4 Define TypeScript types/enums for `Order`, `OrderStatus`, `PaymentStatus`, and `OrderEvent`.

- [ ] 2.0 Implement backend state machine and core order service logic
  - [ ] 2.1 Implement allowed status transitions (`uploaded -> ... -> fulfilled`) including reopen from `rejected`.
  - [ ] 2.2 Enforce backend validation rules (`price > 0`, quoted-before-payment-link, paid-before-fulfilled).
  - [ ] 2.3 Implement timeline event recording for every meaningful state/payment/refund transition.
  - [ ] 2.4 Support Phase 1 manual handoff tracking events (e.g., sent_to_seller, handoff_confirmed).

- [ ] 3.0 Implement upload flow with file validation and storage
  - [ ] 3.1 Validate upload MIME types (images + PDF) and configurable max upload size.
  - [ ] 3.2 Upload prescription files to Supabase Storage and return stable URLs.
  - [ ] 3.3 Create order on successful upload with `status=uploaded` and `payment_status=pending`.

- [ ] 4.0 Build payment flow with Razorpay link creation, webhook verification, and retry handling
  - [ ] 4.1 Implement payment link generation only for `quoted` orders.
  - [ ] 4.2 Persist payment link on order and capture timeline event.
  - [ ] 4.3 Verify webhook signatures and update order/payment status on success.
  - [ ] 4.4 Handle cancellation/failure as `payment_status=failed`, block fulfillment placement, and allow retry path.

- [ ] 5.0 Implement refunds for bad-fulfillment cases with no-returns policy
  - [ ] 5.1 Implement refund service and API workflow for eligible post-fulfillment failures.
  - [ ] 5.2 Record refund events in timeline with metadata and status updates.
  - [ ] 5.3 Add user-facing policy messaging that refunds are available but returns are not.

- [ ] 6.0 Build website-first user experience for upload, status tracking, and payment
  - [ ] 6.1 Build responsive upload page and validation feedback UX.
  - [ ] 6.2 Build order details/timeline page to show end-to-end chronological events.
  - [ ] 6.3 Add payment link call-to-action and payment status messaging.
  - [ ] 6.4 Ensure copy reinforces workflow model (not shopping) and licensed pharmacy fulfillment.

- [ ] 7.0 Expose and harden API routes for order workflow operations
  - [ ] 7.1 Implement `POST /api/upload`, `POST /api/orders`, and `GET /api/orders/:id`.
  - [ ] 7.2 Implement `PATCH /api/orders/:id` with strict state-machine and pricing constraints.
  - [ ] 7.3 Implement `POST /api/orders/:id/create-payment-link` and `POST /api/webhooks/razorpay`.
  - [ ] 7.4 Add defensive validation, typed error responses, and idempotency safeguards where needed.

- [ ] 8.0 Add test coverage and release-readiness checks for Phase 1
  - [ ] 8.1 Add unit tests for state transitions, reopen logic, and pricing constraints.
  - [ ] 8.2 Add payment and webhook tests for success/failure/cancellation/retry paths.
  - [ ] 8.3 Add integration tests for core API endpoints and timeline correctness.
  - [ ] 8.4 Validate responsive website behavior for upload, status, payment, and refund messaging.
