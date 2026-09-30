import logging
import smtplib
import threading
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Optional

from app.core.config import settings

logger = logging.getLogger(__name__)


def _send_smtp(to_email: str, subject: str, html_body: str, text_body: Optional[str] = None):
    """Send an email via SMTP. Runs in a background thread."""
    if not settings.SMTP_HOST or not settings.SMTP_USER:
        logger.warning("SMTP not configured — skipping email to %s: %s", to_email, subject)
        return

    msg = MIMEMultipart("alternative")
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
    msg["To"] = to_email
    msg["Subject"] = subject

    if text_body:
        msg.attach(MIMEText(text_body, "plain"))
    msg.attach(MIMEText(html_body, "html"))

    try:
        if settings.SMTP_TLS:
            server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15)
            server.starttls()
        else:
            server = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15)
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.sendmail(settings.SMTP_FROM_EMAIL, to_email, msg.as_string())
        server.quit()
        logger.info("Email sent to %s: %s", to_email, subject)
    except Exception:
        logger.exception("Failed to send email to %s: %s", to_email, subject)


def send_email(to_email: str, subject: str, html_body: str, text_body: Optional[str] = None):
    """Queue an email to be sent in a background thread (non-blocking)."""
    thread = threading.Thread(target=_send_smtp, args=(to_email, subject, html_body, text_body), daemon=True)
    thread.start()


# ── Email builders ────────────────────────────────────────────────────────────

def _base_html(content: str) -> str:
    return f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px;">
      <div style="text-align: center; margin-bottom: 32px;">
        <span style="font-size: 24px; font-weight: 700; color: #4f46e5;">Shiftkiq</span>
      </div>
      {content}
      <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #e2e8f0; text-align: center; color: #94a3b8; font-size: 12px;">
        &copy; Shiftkiq &mdash; Smart scheduling for modern teams.
      </div>
    </div>
    """


def send_welcome_email(to_email: str, first_name: str, org_name: str, login_url: str):
    """Send a welcome email to a newly created employee."""
    html = _base_html(f"""
      <h2 style="color: #1e293b; font-size: 20px; margin-bottom: 8px;">Welcome to {org_name}, {first_name}!</h2>
      <p style="color: #475569; font-size: 15px; line-height: 1.6;">
        Your manager has created an account for you on Shiftkiq. You can now view your schedule,
        set your availability, request time off, and more.
      </p>
      <p style="color: #475569; font-size: 15px; line-height: 1.6;">
        Since your account was created by your manager, you'll need to set a password before signing in.
      </p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="{login_url}" style="display: inline-block; padding: 12px 28px; background: #4f46e5; color: white; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px;">
          Set Password &amp; Sign In
        </a>
      </div>
      <p style="color: #94a3b8; font-size: 13px;">
        If the button doesn't work, copy this link into your browser:<br/>
        <a href="{login_url}" style="color: #4f46e5; word-break: break-all;">{login_url}</a>
      </p>
    """)
    send_email(to_email, f"Welcome to {org_name} — Shiftkiq", html)


def send_password_reset_email(to_email: str, first_name: str, reset_url: str):
    """Send a password reset link."""
    html = _base_html(f"""
      <h2 style="color: #1e293b; font-size: 20px; margin-bottom: 8px;">Reset your password</h2>
      <p style="color: #475569; font-size: 15px; line-height: 1.6;">
        Hi {first_name}, we received a request to reset your password. Click the button below to choose a new one.
      </p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="{reset_url}" style="display: inline-block; padding: 12px 28px; background: #4f46e5; color: white; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px;">
          Reset Password
        </a>
      </div>
      <p style="color: #94a3b8; font-size: 13px;">
        This link expires in 1 hour. If you didn't request a reset, you can safely ignore this email.
      </p>
      <p style="color: #94a3b8; font-size: 13px;">
        Or copy this link:<br/>
        <a href="{reset_url}" style="color: #4f46e5; word-break: break-all;">{reset_url}</a>
      </p>
    """)
    send_email(to_email, "Reset your Shiftkiq password", html)


def send_notification_email(to_email: str, first_name: str, title: str, message: str):
    """Send a generic notification email."""
    html = _base_html(f"""
      <h2 style="color: #1e293b; font-size: 20px; margin-bottom: 8px;">{title}</h2>
      <p style="color: #475569; font-size: 15px; line-height: 1.6;">
        Hi {first_name},
      </p>
      <p style="color: #475569; font-size: 15px; line-height: 1.6;">
        {message}
      </p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="{settings.FRONTEND_URL}/login" style="display: inline-block; padding: 12px 28px; background: #4f46e5; color: white; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px;">
          Open Shiftkiq
        </a>
      </div>
    """)
    send_email(to_email, f"Shiftkiq — {title}", html)
