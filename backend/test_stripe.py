"""Quick Stripe production integration test."""
import sys
import os

# Load .env from backend dir
os.chdir(os.path.dirname(os.path.abspath(__file__)))

import stripe
from app.core.config import settings

stripe.api_key = settings.STRIPE_SECRET_KEY

PRICE_IDS = {
    "Standard Monthly": settings.STRIPE_PRICE_STANDARD_MONTHLY,
    "Standard Yearly": settings.STRIPE_PRICE_STANDARD_YEARLY,
    "Enterprise Monthly": settings.STRIPE_PRICE_ENTERPRISE_MONTHLY,
    "Enterprise Yearly": settings.STRIPE_PRICE_ENTERPRISE_YEARLY,
}

errors = []

# 1. Test API key connectivity
print("=" * 50)
print("STRIPE PRODUCTION INTEGRATION TEST")
print("=" * 50)

print("\n[1] Testing API key connectivity...")
try:
    account = stripe.Account.retrieve()
    print(f"  OK - Connected to account: {account.get('business_profile', {}).get('name', 'N/A')} (ID: {account.id})")
    is_live = settings.STRIPE_SECRET_KEY.startswith("sk_live_")
    print(f"  Mode: {'LIVE' if is_live else 'TEST'}")
except stripe.error.AuthenticationError:
    print("  FAIL - Invalid API key")
    errors.append("Invalid Stripe API key")
except Exception as e:
    print(f"  FAIL - {e}")
    errors.append(f"API key test: {e}")

# 2. Verify price IDs exist and are active
print("\n[2] Verifying price IDs...")
for label, price_id in PRICE_IDS.items():
    if not price_id:
        print(f"  SKIP - {label}: not configured")
        errors.append(f"{label} price ID not configured")
        continue
    try:
        price = stripe.Price.retrieve(price_id)
        product = stripe.Product.retrieve(price.product)
        status = "active" if price.active else "INACTIVE"
        amount = price.unit_amount / 100 if price.unit_amount else "N/A"
        currency = price.currency.upper()
        interval = price.recurring.interval if price.recurring else "one-time"
        print(f"  OK - {label}: ${amount} {currency}/{interval} ({status}) - Product: {product.name}")
        if not price.active:
            errors.append(f"{label} price is INACTIVE")
    except stripe.error.InvalidRequestError as e:
        print(f"  FAIL - {label}: {e.user_message}")
        errors.append(f"{label}: {e.user_message}")
    except Exception as e:
        print(f"  FAIL - {label}: {e}")
        errors.append(f"{label}: {e}")

# 3. Test creating a checkout session (with a test customer)
print("\n[3] Testing checkout session creation...")
try:
    session = stripe.checkout.Session.create(
        mode="subscription",
        line_items=[{"price": settings.STRIPE_PRICE_STANDARD_MONTHLY, "quantity": 1}],
        success_url="https://shiftkiq.com/manager/subscription?success=true",
        cancel_url="https://shiftkiq.com/manager/subscription?canceled=true",
        customer_email="stripe-test@shiftkiq.com",
    )
    print(f"  OK - Checkout session created: {session.id[:30]}...")
    print(f"  URL: {session.url[:80]}...")
    # Expire it immediately so it's not left dangling
    stripe.checkout.Session.expire(session.id)
    print("  (session expired immediately - cleanup OK)")
except Exception as e:
    print(f"  FAIL - {e}")
    errors.append(f"Checkout session: {e}")

# 4. Test billing portal configuration
print("\n[4] Testing billing portal configuration...")
try:
    configs = stripe.billing_portal.Configuration.list(limit=1)
    if configs.data:
        config = configs.data[0]
        print(f"  OK - Portal config exists (ID: {config.id})")
        print(f"  Active: {config.active}")
    else:
        print("  WARN - No billing portal configuration found")
        print("  (Users won't be able to manage subscriptions via portal)")
        errors.append("No billing portal configuration")
except Exception as e:
    print(f"  FAIL - {e}")
    errors.append(f"Billing portal: {e}")

# 5. Verify webhook secret format
print("\n[5] Checking webhook secret...")
if settings.STRIPE_WEBHOOK_SECRET:
    if settings.STRIPE_WEBHOOK_SECRET.startswith("whsec_"):
        print(f"  OK - Webhook secret configured (whsec_...{settings.STRIPE_WEBHOOK_SECRET[-4:]})")
    else:
        print("  WARN - Webhook secret doesn't start with 'whsec_'")
        errors.append("Webhook secret format looks wrong")
else:
    print("  FAIL - No webhook secret configured")
    errors.append("Missing webhook secret")

# 6. Check webhook endpoints registered in Stripe
print("\n[6] Checking registered webhook endpoints...")
try:
    endpoints = stripe.WebhookEndpoint.list(limit=10)
    if endpoints.data:
        for ep in endpoints.data:
            status = ep.status
            print(f"  Endpoint: {ep.url}")
            print(f"    Status: {status}, Events: {', '.join(ep.enabled_events[:5])}{'...' if len(ep.enabled_events) > 5 else ''}")
    else:
        print("  WARN - No webhook endpoints registered in Stripe")
        errors.append("No webhook endpoints registered")
except Exception as e:
    print(f"  FAIL - {e}")
    errors.append(f"Webhook endpoints: {e}")

# Summary
print("\n" + "=" * 50)
if errors:
    print(f"RESULT: {len(errors)} issue(s) found:")
    for err in errors:
        print(f"  - {err}")
    sys.exit(1)
else:
    print("RESULT: All checks passed! Stripe integration is working.")
    sys.exit(0)
