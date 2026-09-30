# Services

Business logic and external integrations.

## Purpose

Contain complex business logic and external service integrations that don't belong in routers.

## What Lives Here

| Service | Description |
|---------|-------------|
| **Stripe** | Subscription billing, payment handling |
| **Email** | Email delivery (password resets, notifications) |
| **Push** | Mobile push notifications (FCM/APNs) |
| **Notification** | In-app notification logic |
| **Scheduling** | Schedule/shift algorithm and generation |
| **Audit** | Event logging for compliance |
| **Country Holidays** | Holiday data import by country |

## How It Connects

- Routers delegate complex operations to services.
- Services receive DB sessions and user context as parameters.
- External integrations (Stripe, email, push) abstracted behind service interfaces.

## Conventions & Gotchas

- Services should be stateless; no global mutable state.
- Return domain objects or raise exceptions; don't return HTTP responses.
- Keep external API calls isolated in dedicated service modules.
