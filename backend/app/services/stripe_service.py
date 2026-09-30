import logging
from datetime import datetime

import stripe
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.subscription import Subscription

logger = logging.getLogger(__name__)

stripe.api_key = settings.STRIPE_SECRET_KEY

# Plan configurations: plan_name -> {employee_limit, monthly_price_id, yearly_price_id, price_monthly_cents, price_yearly_cents}
PLANS = {
    "standard": {
        "name": "Standard",
        "employee_limit": 100,
        "price_monthly": 7900,  # $79/mo
        "price_yearly": 79000,  # $790/yr (~$65.83/mo)
        "stripe_price_monthly": settings.STRIPE_PRICE_STANDARD_MONTHLY,
        "stripe_price_yearly": settings.STRIPE_PRICE_STANDARD_YEARLY,
    },
    "enterprise": {
        "name": "Enterprise",
        "employee_limit": 9999,
        "price_monthly": 19900,  # $199/mo
        "price_yearly": 199000,  # $1990/yr (~$165.83/mo)
        "stripe_price_monthly": settings.STRIPE_PRICE_ENTERPRISE_MONTHLY,
        "stripe_price_yearly": settings.STRIPE_PRICE_ENTERPRISE_YEARLY,
    },
}


def get_plan_info(plan_name: str) -> dict | None:
    return PLANS.get(plan_name)


def create_checkout_session(
    subscription: Subscription,
    plan_name: str,
    interval: str,
    owner_email: str,
    success_url: str,
    cancel_url: str,
) -> str:
    """Create a Stripe Checkout session and return the URL."""
    plan = PLANS[plan_name]
    price_id = plan["stripe_price_monthly"] if interval == "monthly" else plan["stripe_price_yearly"]

    # Create or reuse Stripe customer
    if not subscription.stripe_customer_id:
        customer = stripe.Customer.create(
            email=owner_email,
            metadata={"organization_id": subscription.organization_id},
        )
        subscription.stripe_customer_id = customer.id

    session = stripe.checkout.Session.create(
        customer=subscription.stripe_customer_id,
        mode="subscription",
        line_items=[{"price": price_id, "quantity": 1}],
        success_url=success_url,
        cancel_url=cancel_url,
        metadata={
            "organization_id": subscription.organization_id,
            "plan": plan_name,
        },
    )
    return session.url


def create_portal_session(stripe_customer_id: str, return_url: str) -> str:
    """Create a Stripe Billing Portal session and return the URL."""
    session = stripe.billing_portal.Session.create(
        customer=stripe_customer_id,
        return_url=return_url,
    )
    return session.url


def handle_webhook_event(payload: bytes, sig_header: str, db: Session) -> None:
    """Process incoming Stripe webhook events."""
    try:
        event = stripe.Webhook.construct_event(
            payload, sig_header, settings.STRIPE_WEBHOOK_SECRET
        )
    except (ValueError, stripe.error.SignatureVerificationError) as e:
        logger.warning("Stripe webhook signature verification failed: %s", e)
        raise

    event_type = event["type"]
    data = event["data"]["object"]

    if event_type == "checkout.session.completed":
        _handle_checkout_completed(data, db)
    elif event_type in (
        "customer.subscription.updated",
        "customer.subscription.deleted",
    ):
        _handle_subscription_change(data, db)
    elif event_type == "invoice.payment_failed":
        _handle_payment_failed(data, db)

    logger.info("Processed Stripe webhook: %s", event_type)


def _handle_checkout_completed(session_data: dict, db: Session) -> None:
    """Handle successful checkout — link Stripe subscription to our records."""
    org_id = session_data.get("metadata", {}).get("organization_id")
    plan_name = session_data.get("metadata", {}).get("plan")
    stripe_sub_id = session_data.get("subscription")

    if not org_id:
        return

    sub = db.query(Subscription).filter(Subscription.organization_id == org_id).first()
    if not sub:
        return

    sub.stripe_subscription_id = stripe_sub_id
    if plan_name and plan_name in PLANS:
        sub.plan = plan_name
        sub.employee_limit = PLANS[plan_name]["employee_limit"]
    sub.status = "active"

    # Fetch subscription details for period dates
    if stripe_sub_id:
        stripe_sub = stripe.Subscription.retrieve(stripe_sub_id)
        sub.current_period_start = datetime.fromtimestamp(stripe_sub.current_period_start)
        sub.current_period_end = datetime.fromtimestamp(stripe_sub.current_period_end)

    db.commit()


def _handle_subscription_change(sub_data: dict, db: Session) -> None:
    """Handle subscription updates (plan changes, cancellations)."""
    stripe_sub_id = sub_data.get("id")
    sub = (
        db.query(Subscription)
        .filter(Subscription.stripe_subscription_id == stripe_sub_id)
        .first()
    )
    if not sub:
        return

    status = sub_data.get("status", "active")
    sub.status = status

    if sub_data.get("current_period_start"):
        sub.current_period_start = datetime.fromtimestamp(sub_data["current_period_start"])
    if sub_data.get("current_period_end"):
        sub.current_period_end = datetime.fromtimestamp(sub_data["current_period_end"])

    # If canceled, keep data but mark status
    if status == "canceled":
        sub.status = "canceled"

    db.commit()


def _handle_payment_failed(invoice_data: dict, db: Session) -> None:
    """Handle failed payment — mark subscription as past_due."""
    customer_id = invoice_data.get("customer")
    sub = (
        db.query(Subscription)
        .filter(Subscription.stripe_customer_id == customer_id)
        .first()
    )
    if sub:
        sub.status = "past_due"
        db.commit()
