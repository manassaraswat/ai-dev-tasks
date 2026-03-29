# PRD: Prescription Order System (Phase 1)

## 1) Introduction / Overview

This product is a workflow system for dermatology prescriptions, not an e-commerce platform.  
Users upload a prescription, the system validates and records it, advances it through a defined state machine, issues a quote, collects payment via a payment link, and coordinates fulfillment with a licensed pharmacy.

Primary objective: reliably move each order from `uploaded` to `fulfilled` with clear status transitions and auditability.

## 2) Goals

- Support a simple linear flow: `Prescription -> Validation -> Quote -> Payment -> Fulfilment`.
- Ensure only approved prescriptions can be quoted and paid.
- Keep all business logic inside service modules, not API route handlers.
- Implement strict, valid order status transitions.
- Automate state progression logic (no manual state-changing workflow UI required in Phase 1).
- Launch as a website-only product in Phase 1 (responsive web), not native mobile apps.
- Keep pharmacy/seller handoff manual in Phase 1 to validate the workflow quickly.
- Maintain a lightweight monolith architecture for fast iteration.

## 3) User Stories

- As a patient, I want to upload my prescription and get an order created quickly so that processing starts immediately.
- As a patient, I want to see a full timeline of my order so that I always know where it is in the process.
- As a system operator, I want pricing and status rules enforced by the backend so that the workflow remains correct without manual intervention.
- As a patient, I want to pay through a secure payment link so that fulfillment can proceed.
- As a business owner, I want refunds supported for bad-fulfillment cases without enabling returns, so policy and operations stay clear.

## 4) Functional Requirements

1. The system must allow users to upload prescription files (image or PDF).
2. The system must validate the uploaded file type before storage.
3. The system must enforce a configurable maximum upload file size.
4. The system must store uploaded prescription files in Supabase Storage.
5. The system must create an order after successful upload with:
   - `status = uploaded`
   - `payment_status = pending`
   - `prescription_url` set to the stored file URL.
6. The system must support this order status lifecycle:
   - `uploaded`
   - `under_review`
   - `approved`
   - `rejected`
   - `quoted`
   - `paid`
   - `fulfilled`
7. The system must enforce valid status transitions and reject invalid transitions.
8. The system must support reopening from `rejected` back to `under_review` based on retry/revalidation rules.
9. The system must move an order to `quoted` only when a valid quote is present.
10. A valid quote must require `price > 0` at the data layer (UI may still display a "free" outcome later if needed).
11. The system must generate a Razorpay payment link only for quoted orders.
12. The system must store the generated payment link in the order (`payment_link`).
13. The system must verify Razorpay webhook signatures for payment events.
14. On successful verified payment webhook, the system must set:
    - `payment_status = paid`
    - `status = paid`
15. On payment failure or cancellation:
    - `payment_status` must become `failed`
    - the system must support payment retry
    - no fulfillment order may be placed
    - a failed quote/payment outcome must be captured in the timeline.
16. The system must allow transitioning paid orders to `fulfilled` after pharmacy fulfillment confirmation.
17. The system must maintain a full chronological timeline for each order (state changes + payment events).
18. The system must support refunds for bad-fulfillment cases.
19. The system must explicitly communicate a "no returns" policy to users.
20. In Phase 1, once an order is ready for fulfillment, the handoff to pharmacy/seller must be performed manually by operations.
21. In Phase 1, pharmacy/seller integrations (portal/API/webhook-based handoff) are out of scope.
22. The system must expose API endpoints:
    - `POST /api/upload`
    - `POST /api/orders`
    - `GET /api/orders/:id`
    - `PATCH /api/orders/:id`
    - `POST /api/orders/:id/create-payment-link`
    - `POST /api/webhooks/razorpay`
23. The system must be strongly typed in TypeScript across services, API contracts, and status enums.

## 5) Non-Goals (Out of Scope)

- Product catalog
- Cart or checkout flow
- Medicine browsing or recommendations
- AI/OCR prescription parsing
- Confidence scoring / auto-validation
- Analytics dashboards
- Microservices / distributed architecture
- Notification systems (WhatsApp/email) in Phase 1
- Direct medicine selling behavior that resembles unlicensed pharmacy operations
- Return handling (returns are out of scope, refunds only)
- Native mobile apps (iOS/Android) in Phase 1
- Pharmacy/seller portal or direct pharmacy API integrations in Phase 1

## 6) Design Considerations

- UX should reflect a task/workflow experience, not a shopping experience.
- Status progression must be highly visible to users and operators.
- Timeline view must show all key events (upload, transitions, quote issuance, payment attempts, payment result, fulfillment, refund if any).
- Screens and labels must avoid language that implies direct medicine sale by this platform.
- Refund messaging must be clear while also explicitly stating "no returns."
- Keep interfaces minimal: upload, status view, quote/payment, fulfillment updates.
- Website UI must be responsive for mobile browsers, but no native app UX scope is included in Phase 1.

## 7) Technical Considerations

- Architecture: single Next.js App Router monolith.
- Delivery channel in Phase 1: responsive website only.
- Frontend and backend reside in one codebase.
- Database: Supabase Postgres.
- Storage: Supabase Storage for prescription documents.
- Payments: Razorpay payment links and webhooks.
- Business logic must live in service modules:
  - `UploadService`
  - `OrderService`
  - `PaymentService`
  - `AIProcessingService` (future placeholder only)
- API routes should orchestrate request/response and delegate domain logic to services.
- State transitions should be implemented as backend state-machine rules, not manual UI actions.
- Fulfillment handoff to pharmacy/seller is an operations process in Phase 1 (manual, outside automated integration).
- Keep functions small and explicit; avoid unnecessary abstraction.

## 8) Data Model (Phase 1)

`Order`

- `id: string`
- `user_id?: string`
- `prescription_url: string`
- `status: "uploaded" | "under_review" | "approved" | "rejected" | "quoted" | "paid" | "fulfilled"`
- `price?: number`
- `payment_status: "pending" | "paid" | "failed"`
- `payment_link?: string`
- `notes?: string`
- `created_at: timestamp`
- `updated_at: timestamp`

`OrderEvent` (for timeline / auditability)

- `id: string`
- `order_id: string`
- `event_type: string` (e.g., `status_changed`, `payment_failed`, `payment_paid`, `refund_issued`)
- `from_status?: string`
- `to_status?: string`
- `metadata?: json`
- `created_at: timestamp`

Reserved for future (do not implement now):

- `parsed_data: json`
- `confidence_score: number`
- `manual_override: boolean`

## 9) Success Metrics

- 95%+ of valid orders reach `quoted` without manual technical intervention.
- 99% webhook verification success rate for valid Razorpay callbacks.
- 0 invalid status transitions persisted in production data.
- 100% order event traceability across the full timeline.
- Refunds processed for eligible bad-fulfillment cases without enabling return flows.

## 10) Open Questions

- Razorpay behavior to confirm: can payment links be regenerated and should old links be invalidated automatically?
- What exact payload and format should represent a "failed quote/payment outcome" in timeline entries?
- SLA targets for processing and fulfillment (to be added by business owner).
