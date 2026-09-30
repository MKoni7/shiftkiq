from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.dependencies import get_current_user, require_owner
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.subscription import (
    CheckoutRequest,
    CheckoutResponse,
    PlanListResponse,
    PortalResponse,
    SubscriptionPlan,
    SubscriptionResponse,
)
from app.services.stripe_service import PLANS, create_checkout_session, create_portal_session, handle_webhook_event

router = APIRouter()


@router.get("/plans", response_model=PlanListResponse)
def list_plans():
    """List all available subscription plans."""
    plans = []
    for plan_id, info in PLANS.items():
        plans.append(
            SubscriptionPlan(
                id=plan_id,
                name=info["name"],
                employee_limit=info["employee_limit"],
                price_monthly=info["price_monthly"],
                price_yearly=info["price_yearly"],
                stripe_price_monthly=info["stripe_price_monthly"],
                stripe_price_yearly=info["stripe_price_yearly"],
            )
        )
    return PlanListResponse(plans=plans)


@router.get("", response_model=SubscriptionResponse)
def get_subscription(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get the current organization's subscription."""
    sub = (
        db.query(Subscription)
        .filter(Subscription.organization_id == current_user.organization_id)
        .first()
    )
    if not sub:
        raise HTTPException(status_code=404, detail="No subscription found")
    return sub


@router.post("/checkout", response_model=CheckoutResponse)
def create_checkout(
    payload: CheckoutRequest,
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """Create a Stripe Checkout session for subscribing or upgrading."""
    if payload.plan not in PLANS:
        raise HTTPException(status_code=400, detail="Invalid plan")
    if payload.interval not in ("monthly", "yearly"):
        raise HTTPException(status_code=400, detail="Interval must be 'monthly' or 'yearly'")

    sub = (
        db.query(Subscription)
        .filter(Subscription.organization_id == current_user.organization_id)
        .first()
    )
    if not sub:
        sub = Subscription(organization_id=current_user.organization_id)
        db.add(sub)
        db.flush()

    success_url = f"{settings.FRONTEND_URL}/manager/subscription?success=true"
    cancel_url = f"{settings.FRONTEND_URL}/manager/subscription?canceled=true"

    url = create_checkout_session(
        subscription=sub,
        plan_name=payload.plan,
        interval=payload.interval,
        owner_email=current_user.email,
        success_url=success_url,
        cancel_url=cancel_url,
    )
    db.commit()
    return CheckoutResponse(checkout_url=url)


@router.post("/portal", response_model=PortalResponse)
def create_billing_portal(
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """Create a Stripe Billing Portal session for managing subscription."""
    sub = (
        db.query(Subscription)
        .filter(Subscription.organization_id == current_user.organization_id)
        .first()
    )
    if not sub or not sub.stripe_customer_id:
        raise HTTPException(
            status_code=400,
            detail="No active subscription. Please subscribe first.",
        )

    return_url = f"{settings.FRONTEND_URL}/manager/subscription"
    url = create_portal_session(sub.stripe_customer_id, return_url)
    return PortalResponse(portal_url=url)


@router.post("/webhook", include_in_schema=False)
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    """Handle Stripe webhook events."""
    payload = await request.body()
    sig_header = request.headers.get("stripe-signature", "")

    try:
        handle_webhook_event(payload, sig_header, db)
    except Exception:
        raise HTTPException(status_code=400, detail="Webhook error")

    return {"status": "ok"}
