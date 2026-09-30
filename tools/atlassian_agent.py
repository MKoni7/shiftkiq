#!/usr/bin/env python3
"""Atlassian Agent CLI for WorkSync.

Capabilities:
- Query Jira issues using the token in .env
- Generate app documentation from the repository structure
- Create/update (upsert) Confluence pages with generated docs

Environment variables (root .env by default):
- JIRA_URL=https://<your-site>.atlassian.net/
- JIRA_TOKEN=<token>
- ATLASSIAN_EMAIL=<email>  (recommended)
  or JIRA_EMAIL=<email>

If email is provided, Basic auth is used (email:token).
Otherwise Bearer auth is attempted.
"""

from __future__ import annotations

import argparse
import base64
import datetime as dt
import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


# ----------------------------- .env loading ---------------------------------

def load_env_file(env_path: Path) -> Dict[str, str]:
    data: Dict[str, str] = {}
    if not env_path.exists():
        return data

    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        data[key] = value
    return data


def get_env(repo_root: Path, env_file: str = ".env") -> Dict[str, str]:
    values = load_env_file(repo_root / env_file)
    merged = dict(values)
    merged.update({k: v for k, v in os.environ.items() if k not in merged})
    return merged


# ---------------------------- HTTP client -----------------------------------

@dataclass
class AtlassianConfig:
    jira_url: str
    token: str
    email: Optional[str] = None


class AtlassianClient:
    def __init__(self, cfg: AtlassianConfig):
        self.cfg = cfg
        self.jira_base = cfg.jira_url.rstrip("/")
        self.confluence_base = f"{self.jira_base}/wiki"

    def _auth_header(self) -> str:
        if self.cfg.email:
            raw = f"{self.cfg.email}:{self.cfg.token}".encode("utf-8")
            return "Basic " + base64.b64encode(raw).decode("ascii")
        return "Bearer " + self.cfg.token

    def _request(
        self,
        method: str,
        url: str,
        payload: Optional[Dict[str, Any]] = None,
        extra_headers: Optional[Dict[str, str]] = None,
    ) -> Any:
        headers = {
            "Authorization": self._auth_header(),
            "Accept": "application/json",
        }
        data: Optional[bytes] = None
        if payload is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(payload).encode("utf-8")
        if extra_headers:
            headers.update(extra_headers)

        req = urllib.request.Request(url=url, method=method.upper(), headers=headers, data=data)

        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                body = resp.read().decode("utf-8")
                if not body:
                    return {}
                try:
                    return json.loads(body)
                except json.JSONDecodeError:
                    return {"raw": body}
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"HTTP {exc.code} for {url}: {detail}") from exc

    # ------------------------- Jira -----------------------------------------

    def jira_search(self, jql: str, max_results: int = 20) -> Dict[str, Any]:
        fields = ["summary", "status", "assignee", "updated", "priority", "issuetype"]
        query = urllib.parse.urlencode(
            {
                "jql": jql,
                "maxResults": max_results,
                "fields": ",".join(fields),
            }
        )
        url = f"{self.jira_base}/rest/api/3/search/jql?{query}"
        return self._request("GET", url)

    # ----------------------- Confluence -------------------------------------

    def confluence_find_page(self, space_key: str, title: str) -> Optional[Dict[str, Any]]:
        query = urllib.parse.urlencode(
            {
                "title": title,
                "spaceKey": space_key,
                "expand": "version",
            }
        )
        url = f"{self.confluence_base}/rest/api/content?{query}"
        data = self._request("GET", url)
        results = data.get("results", [])
        return results[0] if results else None

    def confluence_create_page(
        self,
        space_key: str,
        title: str,
        body_storage_html: str,
        parent_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        url = f"{self.confluence_base}/rest/api/content"
        payload: Dict[str, Any] = {
            "type": "page",
            "title": title,
            "space": {"key": space_key},
            "body": {
                "storage": {
                    "value": body_storage_html,
                    "representation": "storage",
                }
            },
        }
        if parent_id:
            payload["ancestors"] = [{"id": str(parent_id)}]
        return self._request("POST", url, payload)

    def confluence_update_page(
        self,
        page_id: str,
        title: str,
        version_number: int,
        body_storage_html: str,
    ) -> Dict[str, Any]:
        url = f"{self.confluence_base}/rest/api/content/{page_id}"
        payload = {
            "id": page_id,
            "type": "page",
            "title": title,
            "version": {"number": version_number + 1},
            "body": {
                "storage": {
                    "value": body_storage_html,
                    "representation": "storage",
                }
            },
        }
        return self._request("PUT", url, payload)

    def confluence_upsert_page(
        self,
        space_key: str,
        title: str,
        body_storage_html: str,
        parent_id: Optional[str] = None,
    ) -> Tuple[str, str]:
        existing = self.confluence_find_page(space_key, title)
        if existing:
            page_id = str(existing["id"])
            version = int(existing.get("version", {}).get("number", 1))
            self.confluence_update_page(page_id, title, version, body_storage_html)
            return page_id, "updated"

        created = self.confluence_create_page(space_key, title, body_storage_html, parent_id=parent_id)
        return str(created["id"]), "created"


# --------------------------- Doc generation ---------------------------------

def collect_repo_summary(repo_root: Path) -> Dict[str, Any]:
    backend = repo_root / "backend"
    frontend = repo_root / "frontend"
    ios = repo_root / "ios"

    def count_files(path: Path, suffixes: Tuple[str, ...]) -> int:
        if not path.exists():
            return 0
        total = 0
        for p in path.rglob("*"):
            if p.is_file() and p.suffix.lower() in suffixes:
                total += 1
        return total

    backend_py = count_files(backend, (".py",))
    frontend_ts = count_files(frontend, (".ts", ".tsx"))
    ios_swift = count_files(ios, (".swift",))

    key_paths = [
        "backend/app/main.py",
        "backend/app/routers",
        "backend/app/models",
        "backend/app/schemas",
        "frontend/src/App.tsx",
        "frontend/src/pages",
        "frontend/src/api",
        "ios/InfinerayScheduler/Views",
        "ios/InfinerayScheduler/API",
        "ios/InfinerayScheduler/Models",
    ]

    existing_paths = [p for p in key_paths if (repo_root / p).exists()]

    feature_file = repo_root / "FEATURE_UPDATE_1d35964_to_be42267.md"
    feature_lines: List[str] = []
    if feature_file.exists():
        for line in feature_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line.startswith("- "):
                feature_lines.append(line[2:])

    return {
        "backend_py_files": backend_py,
        "frontend_ts_files": frontend_ts,
        "ios_swift_files": ios_swift,
        "key_paths": existing_paths,
        "feature_bullets": feature_lines[:20],
    }


def list_module_names(path: Path, suffixes: Tuple[str, ...]) -> List[str]:
    if not path.exists():
        return []
    names: List[str] = []
    for p in sorted(path.iterdir()):
        if p.is_file() and p.suffix.lower() in suffixes and not p.name.startswith("__"):
            names.append(p.stem)
    return names


def humanize_name(name: str) -> str:
    spaced = re.sub(r"(?<!^)(?=[A-Z])", " ", name.replace("_", " ").replace("-", " "))
    words = [w for w in spaced.split() if w]
    special = {"api": "API", "ios": "iOS", "ui": "UI"}
    return " ".join(special.get(w.lower(), w.capitalize()) for w in words)


def storage_list(items: List[str], escape_items: bool = True) -> str:
    rendered = []
    for item in items:
        value = html.escape(item) if escape_items else item
        rendered.append(f"<li>{value}</li>")
    return "<ul>" + "".join(rendered) + "</ul>"


def storage_table(headers: List[str], rows: List[List[str]]) -> str:
    head = "".join(f"<th>{html.escape(h)}</th>" for h in headers)
    body_rows = []
    for row in rows:
        body_rows.append("<tr>" + "".join(f"<td>{html.escape(str(cell))}</td>" for cell in row) + "</tr>")
    return f"<table><tbody><tr>{head}</tr>{''.join(body_rows)}</tbody></table>"


def parse_backend_routes(repo_root: Path) -> List[Tuple[str, str, str]]:
    main_file = repo_root / "backend/app/main.py"
    if not main_file.exists():
        return []
    content = main_file.read_text(encoding="utf-8")
    pattern = re.compile(
        r'app\.include_router\((\w+)\.router,\s*prefix="([^"]+)",\s*tags=\["([^"]+)"\]\)'
    )
    return [(module, prefix, tag) for module, prefix, tag in pattern.findall(content)]


def collect_repo_catalog(repo_root: Path) -> Dict[str, Any]:
    return {
        "backend_routes": parse_backend_routes(repo_root),
        "backend_models": list_module_names(repo_root / "backend/app/models", (".py",)),
        "backend_services": list_module_names(repo_root / "backend/app/services", (".py",)),
        "manager_pages": list_module_names(repo_root / "frontend/src/pages/manager", (".tsx",)),
        "worker_pages": list_module_names(repo_root / "frontend/src/pages/worker", (".tsx",)),
        "admin_pages": list_module_names(repo_root / "frontend/src/pages/admin", (".tsx",)),
        "common_pages": list_module_names(repo_root / "frontend/src/pages/common", (".tsx",)),
        "frontend_api_modules": list_module_names(repo_root / "frontend/src/api", (".ts",)),
        "ios_api_modules": list_module_names(repo_root / "ios/InfinerayScheduler/API", (".swift",)),
        "ios_manager_views": list_module_names(repo_root / "ios/InfinerayScheduler/Views/Manager", (".swift",)),
        "ios_worker_views": list_module_names(repo_root / "ios/InfinerayScheduler/Views/Worker", (".swift",)),
        "ios_common_views": list_module_names(repo_root / "ios/InfinerayScheduler/Views/Common", (".swift",)),
    }


def build_doc_hub_html(root_title: str, child_titles: List[str], repo_root: Path) -> str:
    summary = collect_repo_summary(repo_root)
    now = dt.datetime.now(dt.UTC).strftime("%Y-%m-%d %H:%M UTC")
    sections: List[str] = []
    sections.append(f"<h1>{html.escape(root_title)}</h1>")
    sections.append("<p>This documentation set is an extensive, auto-generated Confluence knowledge base for the WorkSync scheduling platform. It is intended to help engineering, operations, product, and implementation stakeholders understand how the app is structured and how the major workflows fit together.</p>")
    sections.append(f"<p>Last generated: <strong>{html.escape(now)}</strong></p>")
    sections.append("<h2>Documentation Map</h2>")
    sections.append(storage_list(child_titles))
    sections.append("<h2>Platform Summary</h2>")
    sections.append(storage_table(
        ["Layer", "Summary"],
        [
            ["Backend", "FastAPI + SQLAlchemy API layer for scheduling, messaging, time clocking, notifications, holidays, permissions, and administration"],
            ["Web", "React + TypeScript application for admins, owners/managers, and workers"],
            ["iOS", "SwiftUI application with manager and worker flows mirrored from the web product"],
        ],
    ))
    if summary["feature_bullets"]:
        sections.append("<h2>Recent Highlights</h2>")
        sections.append(storage_list(summary["feature_bullets"]))
    sections.append("<h2>Codebase Footprint</h2>")
    sections.append(storage_table(
        ["Area", "Count"],
        [
            ["Backend Python files", str(summary["backend_py_files"])],
            ["Frontend TS/TSX files", str(summary["frontend_ts_files"])],
            ["iOS Swift files", str(summary["ios_swift_files"])],
        ],
    ))
    return "\n".join(sections)


def build_detailed_doc_pages(repo_root: Path, jira_snapshot: Optional[List[Dict[str, str]]] = None) -> List[Dict[str, str]]:
    summary = collect_repo_summary(repo_root)
    catalog = collect_repo_catalog(repo_root)

    route_rows = [[module, prefix, tag] for module, prefix, tag in catalog["backend_routes"]]
    model_rows = [[humanize_name(name), name] for name in catalog["backend_models"] if not name.startswith("_")]
    feature_bullets = summary["feature_bullets"] or [
        "Multi-role scheduling workflows",
        "Time clocking and timesheets",
        "Holiday management",
        "Messaging and team chat",
        "Custom privilege levels",
    ]

    pages: List[Dict[str, str]] = []

    pages.append({
        "title": "WorkSync Product Overview",
        "body": "\n".join([
            "<h1>WorkSync Product Overview</h1>",
            "<p>WorkSync is a multi-tenant workforce scheduling platform built for organizations that need shift planning, employee self-service, messaging, policy controls, and operational visibility across web and iOS.</p>",
            "<h2>Primary Personas</h2>",
            storage_table(
                ["Persona", "Primary Responsibilities", "Typical Product Areas"],
                [
                    ["Admin", "Oversee organizations, users, subscriptions, and platform-wide governance", "Admin dashboard, audit logs, announcements, org management"],
                    ["Owner", "Configure the organization, define hierarchy, and manage higher-level controls", "Employees, privilege levels, settings, reports, subscription"],
                    ["Manager", "Run scheduling operations and manage the workforce day to day", "Schedule builder, holidays, time off, swaps, news, messaging, timesheets"],
                    ["Worker", "View schedule, manage availability, time off, swaps, messaging, and clocking", "Dashboard, my schedule, availability, swaps, messages, time clock"],
                ],
            ),
            "<h2>Core Capabilities</h2>",
            storage_list([
                "Shift planning and schedule publishing",
                "Availability and worker type management",
                "Time off requests and shift swap flows",
                "Messaging, team chat, news feed, and announcements",
                "Time clocking and manager timesheet review",
                "Role hierarchy and custom privilege levels",
                "Holiday setup, subscription controls, and admin oversight",
            ]),
            "<h2>Recent Product Highlights</h2>",
            storage_list(feature_bullets),
        ]),
    })

    pages.append({
        "title": "WorkSync System Architecture",
        "body": "\n".join([
            "<h1>WorkSync System Architecture</h1>",
            "<p>The product is delivered as a shared backend API with two client applications: a React web app and a SwiftUI iOS app. Both clients operate against the same multi-tenant data model and role-based access patterns.</p>",
            "<h2>Application Layers</h2>",
            storage_table(
                ["Layer", "Stack", "Responsibilities"],
                [
                    ["Backend", "FastAPI, SQLAlchemy, Pydantic", "APIs, auth, database access, business rules, notifications, integration endpoints"],
                    ["Web Frontend", "React 18, TypeScript, Vite, Zustand, TanStack Query", "Manager, worker, admin, and public experiences"],
                    ["iOS", "SwiftUI, URLSession, Codable", "Native mobile workflows for managers and workers"],
                ],
            ),
            "<h2>Core Architectural Characteristics</h2>",
            storage_list([
                "Multi-tenant organization model with organization-scoped users and operational data",
                "JWT-based authentication across web and mobile clients",
                "Shared backend APIs for schedules, shifts, workers, time off, messaging, holidays, news, and admin functions",
                "Role-based navigation and authorization enforcement in both API and client layers",
                "Separate deployment and runtime concerns for backend API, web frontend, and iOS app",
            ]),
            "<h2>Key Repository Locations</h2>",
            storage_list(summary["key_paths"]),
        ]),
    })

    pages.append({
        "title": "WorkSync Domain Model",
        "body": "\n".join([
            "<h1>WorkSync Domain Model</h1>",
            "<p>The platform is centered around organizations, users, shifts, schedules, availability, and operational requests. Additional models support messaging, time clocking, subscription, and internal communication.</p>",
            "<h2>Major Entities</h2>",
            storage_table(
                ["Entity", "Purpose"],
                [
                    ["Organization", "Tenant boundary for users, schedules, and configuration"],
                    ["User", "Admin, owner, manager, or worker identity with HR and scheduling attributes"],
                    ["Custom Role", "Owner-defined privilege layer for organization-specific hierarchy"],
                    ["Worker Type", "Category and color grouping for staffing constraints"],
                    ["Shift", "Single scheduled work period with assignment and status"],
                    ["Schedule", "Container for a published or draft week of shifts"],
                    ["Shift Template", "Reusable staffing pattern for schedule creation"],
                    ["Availability", "Worker availability windows by day/time"],
                    ["Time Off Request", "Employee leave request with approval workflow"],
                    ["Shift Swap / Shift Bid", "Post-assignment exchange and open shift workflow"],
                    ["Conversation / Message", "Direct chat, group chat, and team chat collaboration"],
                    ["Notification / Push Device", "In-app and push communication delivery"],
                    ["News Post / System Announcement", "Organization-level and platform-level broadcast content"],
                    ["Time Clock", "Clock in/out data tied to users and optional shifts"],
                    ["Subscription", "Commercial plan and employee limit controls"],
                ],
            ),
            "<h2>Implemented Model Modules</h2>",
            storage_table(["Display Name", "Module"], model_rows),
            "<h2>Tenant Isolation</h2>",
            storage_list([
                "Operational entities are scoped by organization_id where appropriate",
                "Auth tokens include organization context for access control",
                "Admin-level functionality can cross tenant boundaries for platform support",
            ]),
        ]),
    })

    pages.append({
        "title": "WorkSync Backend API and Services",
        "body": "\n".join([
            "<h1>WorkSync Backend API and Services</h1>",
            "<p>The backend exposes all core product capabilities through FastAPI routers under the /api namespace. It also centralizes auth, validation, audit logging, business rules, and integration points.</p>",
            "<h2>Router Inventory</h2>",
            storage_table(["Module", "Prefix", "Tag"], route_rows),
            "<h2>Service Modules</h2>",
            storage_list([humanize_name(name) for name in catalog["backend_services"] if not name.startswith("__")]),
            "<h2>Backend Patterns</h2>",
            storage_list([
                "Routers handle HTTP concerns and delegate deeper logic to services and models",
                "SQLAlchemy models inherit shared UUID and timestamp behavior from the base model",
                "Pydantic schemas define create, update, and response payloads",
                "Dependency-based auth guards enforce current user, manager, owner, and admin access",
                "Write operations use audit logging to preserve operational history",
            ]),
            "<h2>Authentication and Authorization</h2>",
            storage_list([
                "JWT bearer tokens secure API access",
                "Role checks exist for admin, owner, manager, and worker access patterns",
                "Custom privilege levels extend the base role model for organization-specific hierarchy",
                "Organization membership is enforced in route handlers for tenant safety",
            ]),
        ]),
    })

    pages.append({
        "title": "WorkSync Web Application",
        "body": "\n".join([
            "<h1>WorkSync Web Application</h1>",
            "<p>The web application provides separate experiences for public visitors, managers/owners, workers, and admins. Routing is role-aware and backed by shared API modules and client-side state.</p>",
            "<h2>Portal Structure</h2>",
            storage_table(
                ["Portal", "Focus Areas"],
                [
                    ["Public", "Marketing pages, pricing, contact, team, privacy"],
                    ["Manager / Owner", "Scheduling, employees, worker types, holidays, custom roles, reports, messaging, time clock, subscription"],
                    ["Worker", "Dashboard, schedule, availability, open shifts, swaps, time off, news, messages, time clock"],
                    ["Admin", "Organizations, user search, admins, audit logs, announcements"],
                ],
            ),
            "<h2>Manager Pages</h2>",
            storage_list([humanize_name(name) for name in catalog["manager_pages"]]),
            "<h2>Worker Pages</h2>",
            storage_list([humanize_name(name) for name in catalog["worker_pages"]]),
            "<h2>Admin and Shared Pages</h2>",
            storage_list([humanize_name(name) for name in catalog["admin_pages"] + catalog["common_pages"]]),
            "<h2>Frontend API Modules</h2>",
            storage_list([humanize_name(name) for name in catalog["frontend_api_modules"] if name != "index"]),
            "<h2>State and Data Flow</h2>",
            storage_list([
                "Zustand stores manage auth and message-related global state",
                "TanStack Query handles server data fetching and invalidation",
                "Axios centralizes API communication and auth token injection",
                "Role-based route guards keep users inside the correct portal",
            ]),
        ]),
    })

    pages.append({
        "title": "WorkSync iOS Application",
        "body": "\n".join([
            "<h1>WorkSync iOS Application</h1>",
            "<p>The native iOS app mirrors core manager and worker workflows using SwiftUI views, shared API helpers, and an ObservableObject-based auth/session store.</p>",
            "<h2>iOS Architecture</h2>",
            storage_list([
                "SwiftUI views grouped by manager, worker, and common/shared experiences",
                "Dedicated API modules for each backend capability area",
                "Codable models aligned with backend response shapes",
                "UserDefaults-backed auth persistence through the shared auth store",
            ]),
            "<h2>Manager Views</h2>",
            storage_list([humanize_name(name) for name in catalog["ios_manager_views"]]),
            "<h2>Worker Views</h2>",
            storage_list([humanize_name(name) for name in catalog["ios_worker_views"]]),
            "<h2>Common Views and API Modules</h2>",
            storage_list([humanize_name(name) for name in catalog["ios_common_views"] + catalog["ios_api_modules"]]),
            "<h2>Release Readiness Notes</h2>",
            storage_list([
                "XcodeGen project configuration is maintained in ios/project.yml",
                "App icon assets and screenshot assets are stored inside the iOS project structure",
                "The app supports both manager and worker operational workflows from a single codebase",
            ]),
        ]),
    })

    pages.append({
        "title": "WorkSync Scheduling and Workforce Operations",
        "body": "\n".join([
            "<h1>WorkSync Scheduling and Workforce Operations</h1>",
            "<p>Scheduling is the operational core of the platform. The system supports worker classification, reusable templates, availability, leave requests, shift changes, and post-shift time recording.</p>",
            "<h2>Operational Workflow</h2>",
            storage_list([
                "Define worker types and staffing categories",
                "Maintain employee profiles, schedulable status, and role assignment",
                "Collect worker availability and constraints",
                "Prepare templates and draft schedules",
                "Run algorithm-assisted schedule generation where applicable",
                "Publish shifts, manage open coverage, and handle shift swaps",
                "Track holidays, time off, and timesheets over the schedule lifecycle",
            ]),
            "<h2>Feature Areas</h2>",
            storage_table(
                ["Area", "Purpose"],
                [
                    ["Schedule Builder", "Create and manage weekly staffing plans"],
                    ["Algorithm Panel", "Assist schedule generation with automated logic"],
                    ["Shift Templates", "Reuse recurring staffing patterns"],
                    ["Availability", "Collect worker day/time readiness"],
                    ["Time Off", "Track leave requests and manager review"],
                    ["Shift Swaps", "Handle shift exchange and approval workflows"],
                    ["Time Clock", "Capture worked time and manager review/approval"],
                    ["Holidays", "Model closed/open days and import by country"],
                ],
            ),
        ]),
    })

    pages.append({
        "title": "WorkSync Messaging, Notifications and News",
        "body": "\n".join([
            "<h1>WorkSync Messaging, Notifications and News</h1>",
            "<p>WorkSync includes internal communication layers for direct messaging, group chat, team-wide conversations, organization news, and platform/system announcements.</p>",
            "<h2>Messaging Capabilities</h2>",
            storage_list([
                "Direct one-to-one conversations",
                "Manager-created group conversations",
                "Organization-wide team chat",
                "Per-conversation unread counts",
                "Delivered and read indicators for sent messages",
                "Participant management for group chats",
            ]),
            "<h2>Notification Channels</h2>",
            storage_list([
                "In-app notifications tied to user activity",
                "Push device registration for web/iOS delivery",
                "User-level notification preferences",
                "News feed posts for organization-wide updates",
                "Admin-managed system announcements surfaced through banners",
            ]),
            "<h2>Operational Significance</h2>",
            storage_list([
                "Messaging reduces dependence on external chat tools for shift coordination",
                "Read and delivery indicators give senders confidence that operational messages reached recipients",
                "News and announcement tooling supports broad communication without leaving the app",
            ]),
        ]),
    })

    pages.append({
        "title": "WorkSync Roles, Permissions and Access Control",
        "body": "\n".join([
            "<h1>WorkSync Roles, Permissions and Access Control</h1>",
            "<p>The platform uses a layered access model built from base roles plus organization-specific privilege levels. This allows both standard portal behavior and flexible hierarchy within each customer organization.</p>",
            "<h2>Base Roles</h2>",
            storage_table(
                ["Role", "Scope"],
                [
                    ["Admin", "Platform-wide management across organizations"],
                    ["Owner", "Highest organization-level authority"],
                    ["Manager", "Operational workforce and schedule management"],
                    ["Worker", "Self-service schedule and request workflows"],
                ],
            ),
            "<h2>Custom Privilege Levels</h2>",
            storage_list([
                "Owners can create named privilege levels such as Supervisor or Lead",
                "Privilege levels can extend access to scheduling, employee management, request approval, reports, settings, and billing",
                "Custom roles allow organizations to match their real management hierarchy without altering the platform-wide role model",
            ]),
            "<h2>Access Control Principles</h2>",
            storage_list([
                "API routes enforce role or permission checks through dependencies",
                "Client-side navigation is role-aware but backend checks remain authoritative",
                "Admin tools can also change certain user roles, including manager and owner transitions",
                "Worker self-registration and invite flows are constrained by organization rules",
            ]),
        ]),
    })

    pages.append({
        "title": "WorkSync Deployment and Environment",
        "body": "\n".join([
            "<h1>WorkSync Deployment and Environment</h1>",
            "<p>WorkSync is operated as a deployed backend API with a built frontend and a separately distributed iOS application. The repository includes both local development and production deployment entry points.</p>",
            "<h2>Runtime Topology</h2>",
            storage_table(
                ["Component", "Typical Runtime"],
                [
                    ["Backend API", "FastAPI / Uvicorn managed via PM2 in production"],
                    ["Frontend", "Built Vite bundle served from web root behind Nginx"],
                    ["Database", "SQLite in current repository configuration"],
                    ["iOS", "Native client consuming the production API"],
                ],
            ),
            "<h2>Repository Operations</h2>",
            storage_list([
                "./run.sh for local development workflows",
                "./deploy.sh for production deployment automation",
                "backend/.env and root .env for environment-specific configuration",
                "backend/migrations for targeted schema changes where required",
            ]),
            "<h2>Operational Checklist</h2>",
            storage_list([
                "Keep API and client models aligned when changing shared entities",
                "Apply database schema changes before deploying features that depend on new columns/tables",
                "Validate frontend type safety and backend startup before deployment",
                "Use audit logging and admin tooling for change visibility and support workflows",
            ]),
        ]),
    })

    pages.append({
        "title": "WorkSync Recent Feature Highlights",
        "body": "\n".join([
            "<h1>WorkSync Recent Feature Highlights</h1>",
            "<p>This page summarizes major recent enhancements that materially changed the product footprint and user experience.</p>",
            storage_list(feature_bullets),
        ]),
    })

    if jira_snapshot:
        rows = [[i.get("key", ""), i.get("summary", ""), i.get("status", ""), i.get("assignee", "Unassigned"), i.get("updated", "")] for i in jira_snapshot]
        pages.append({
            "title": "WorkSync Jira Snapshot",
            "body": "\n".join([
                "<h1>WorkSync Jira Snapshot</h1>",
                "<p>This page captures a recent bounded Jira view for the WorkSync project to connect implementation status with the documentation set.</p>",
                storage_table(["Key", "Summary", "Status", "Assignee", "Updated"], rows),
            ]),
        })

    return pages


def build_confluence_storage_html(
    repo_root: Path,
    jira_snapshot: Optional[List[Dict[str, str]]] = None,
) -> str:
    summary = collect_repo_summary(repo_root)
    now = dt.datetime.now(dt.UTC).strftime("%Y-%m-%d %H:%M UTC")

    def li(text: str) -> str:
        return f"<li>{html.escape(text)}</li>"

    sections: List[str] = []

    sections.append("<h1>WorkSync App Documentation (Auto-Generated)</h1>")
    sections.append(f"<p>Last generated: <strong>{html.escape(now)}</strong></p>")

    sections.append("<h2>Architecture Overview</h2>")
    sections.append(
        "<ul>"
        + li("Backend: FastAPI + SQLAlchemy (multi-tenant APIs under /api)")
        + li("Frontend: React + TypeScript + Vite")
        + li("iOS: SwiftUI app with shared API modules")
        + "</ul>"
    )

    sections.append("<h2>Codebase Footprint</h2>")
    sections.append(
        "<ul>"
        + li(f"Backend Python files: {summary['backend_py_files']}")
        + li(f"Frontend TS/TSX files: {summary['frontend_ts_files']}")
        + li(f"iOS Swift files: {summary['ios_swift_files']}")
        + "</ul>"
    )

    sections.append("<h2>Key Locations</h2>")
    sections.append("<ul>" + "".join(li(p) for p in summary["key_paths"]) + "</ul>")

    if summary["feature_bullets"]:
        sections.append("<h2>Recent Product Highlights</h2>")
        sections.append("<ul>" + "".join(li(b) for b in summary["feature_bullets"]) + "</ul>")

    if jira_snapshot:
        sections.append("<h2>Jira Snapshot</h2>")
        rows = [
            "<tr><th>Key</th><th>Summary</th><th>Status</th><th>Assignee</th><th>Updated</th></tr>"
        ]
        for issue in jira_snapshot:
            rows.append(
                "<tr>"
                f"<td>{html.escape(issue.get('key', ''))}</td>"
                f"<td>{html.escape(issue.get('summary', ''))}</td>"
                f"<td>{html.escape(issue.get('status', ''))}</td>"
                f"<td>{html.escape(issue.get('assignee', 'Unassigned'))}</td>"
                f"<td>{html.escape(issue.get('updated', ''))}</td>"
                "</tr>"
            )
        sections.append("<table><tbody>" + "".join(rows) + "</tbody></table>")

    sections.append("<h2>Operational Notes</h2>")
    sections.append(
        "<ul>"
        + li("Deploy script: ./deploy.sh")
        + li("Local dev script: ./run.sh")
        + li("Main backend entrypoint: backend/app/main.py")
        + "</ul>"
    )

    return "\n".join(sections)


def extract_jira_issues(search_result: Dict[str, Any]) -> List[Dict[str, str]]:
    items: List[Dict[str, str]] = []
    for issue in search_result.get("issues", []):
        fields = issue.get("fields", {})
        assignee = fields.get("assignee") or {}
        status = fields.get("status") or {}
        items.append(
            {
                "key": issue.get("key", ""),
                "summary": fields.get("summary", ""),
                "status": status.get("name", ""),
                "assignee": assignee.get("displayName", "Unassigned"),
                "updated": fields.get("updated", ""),
            }
        )
    return items


# ------------------------------- CLI ----------------------------------------

def build_client_from_env(repo_root: Path) -> AtlassianClient:
    env = get_env(repo_root)
    jira_url = (env.get("JIRA_URL") or "").strip()
    token = (env.get("JIRA_TOKEN") or "").strip()
    email = (env.get("ATLASSIAN_EMAIL") or env.get("JIRA_EMAIL") or "").strip() or None

    if not jira_url or not token:
        raise RuntimeError("Missing JIRA_URL or JIRA_TOKEN in .env / environment")

    cfg = AtlassianConfig(jira_url=jira_url, token=token, email=email)
    return AtlassianClient(cfg)


def cmd_jira_search(args: argparse.Namespace) -> int:
    client = build_client_from_env(Path(args.repo_root))
    data = client.jira_search(args.jql, max_results=args.limit)
    issues = extract_jira_issues(data)
    print(json.dumps({"total": data.get("total", len(issues)), "issues": issues}, indent=2))
    return 0


def cmd_publish_app_doc(args: argparse.Namespace) -> int:
    repo_root = Path(args.repo_root).resolve()
    client = build_client_from_env(repo_root)

    jira_snapshot = None
    if args.jira_project:
        jql = f"project = {args.jira_project} AND updated >= -180d ORDER BY updated DESC"
        jira_data = client.jira_search(jql, max_results=min(max(args.jira_limit, 1), 25))
        jira_snapshot = extract_jira_issues(jira_data)

    body_html = build_confluence_storage_html(repo_root, jira_snapshot=jira_snapshot)

    if args.dry_run:
        print(body_html)
        return 0

    page_id, action = client.confluence_upsert_page(
        space_key=args.space_key,
        title=args.title,
        body_storage_html=body_html,
        parent_id=args.parent_id,
    )
    print(json.dumps({"page_id": page_id, "action": action, "title": args.title}, indent=2))
    return 0


def cmd_publish_doc_set(args: argparse.Namespace) -> int:
    repo_root = Path(args.repo_root).resolve()
    client = build_client_from_env(repo_root)

    jira_snapshot = None
    if args.jira_project:
        jql = f"project = {args.jira_project} AND updated >= -180d ORDER BY updated DESC"
        jira_data = client.jira_search(jql, max_results=min(max(args.jira_limit, 1), 25))
        jira_snapshot = extract_jira_issues(jira_data)

    pages = build_detailed_doc_pages(repo_root, jira_snapshot=jira_snapshot)
    child_titles = [page["title"] for page in pages]
    root_body = build_doc_hub_html(args.title, child_titles, repo_root)

    if args.dry_run:
        print(json.dumps({"root_title": args.title, "child_titles": child_titles}, indent=2))
        return 0

    root_id, root_action = client.confluence_upsert_page(
        space_key=args.space_key,
        title=args.title,
        body_storage_html=root_body,
        parent_id=args.parent_id,
    )

    results: List[Dict[str, str]] = [{
        "title": args.title,
        "page_id": root_id,
        "action": root_action,
    }]

    for page in pages:
        page_id, action = client.confluence_upsert_page(
            space_key=args.space_key,
            title=page["title"],
            body_storage_html=page["body"],
            parent_id=root_id,
        )
        results.append({
            "title": page["title"],
            "page_id": page_id,
            "action": action,
        })

    print(json.dumps({"root_page_id": root_id, "pages": results}, indent=2))
    return 0


def cmd_generate_only(args: argparse.Namespace) -> int:
    repo_root = Path(args.repo_root).resolve()
    body_html = build_confluence_storage_html(repo_root, jira_snapshot=None)
    out = Path(args.output).resolve()
    out.write_text(body_html, encoding="utf-8")
    print(f"Wrote Confluence storage HTML to: {out}")
    return 0


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="WorkSync Atlassian Agent CLI")
    p.add_argument("--repo-root", default=".", help="Repository root (default: current directory)")

    sub = p.add_subparsers(dest="cmd", required=True)

    p_search = sub.add_parser("jira-search", help="Run a Jira JQL search")
    p_search.add_argument("--jql", required=True, help="JQL query")
    p_search.add_argument("--limit", type=int, default=20, help="Max results")
    p_search.set_defaults(func=cmd_jira_search)

    p_publish = sub.add_parser("publish-app-doc", help="Generate and upsert app docs to Confluence")
    p_publish.add_argument("--space-key", required=True, help="Confluence space key (e.g. ENG)")
    p_publish.add_argument("--title", required=True, help="Confluence page title")
    p_publish.add_argument("--parent-id", help="Optional Confluence parent page ID")
    p_publish.add_argument("--jira-project", help="Optional Jira project key to include issue snapshot")
    p_publish.add_argument("--jira-limit", type=int, default=10, help="Number of Jira issues to include")
    p_publish.add_argument("--dry-run", action="store_true", help="Print generated HTML without publishing")
    p_publish.set_defaults(func=cmd_publish_app_doc)

    p_publish_set = sub.add_parser("publish-doc-set", help="Generate and publish a detailed Confluence documentation set")
    p_publish_set.add_argument("--space-key", required=True, help="Confluence space key (e.g. ENG)")
    p_publish_set.add_argument("--title", required=True, help="Root Confluence page title")
    p_publish_set.add_argument("--parent-id", help="Optional Confluence parent page ID for the root page")
    p_publish_set.add_argument("--jira-project", help="Optional Jira project key to include snapshot page")
    p_publish_set.add_argument("--jira-limit", type=int, default=10, help="Number of Jira issues to include")
    p_publish_set.add_argument("--dry-run", action="store_true", help="Print only page metadata without publishing")
    p_publish_set.set_defaults(func=cmd_publish_doc_set)

    p_gen = sub.add_parser("generate-app-doc-html", help="Generate Confluence storage HTML locally")
    p_gen.add_argument("--output", default="confluence_app_doc.html", help="Output HTML file")
    p_gen.set_defaults(func=cmd_generate_only)

    return p


def main() -> int:
    args = parser().parse_args()
    try:
        return args.func(args)
    except Exception as exc:
        msg = str(exc)
        if "Failed to parse Connect Session Auth Token" in msg or "HTTP 401" in msg or "HTTP 403" in msg:
            print(
                "ERROR: Atlassian authentication failed. "
                "Add ATLASSIAN_EMAIL (or JIRA_EMAIL) to .env so the CLI can use Basic auth with your API token.",
                file=sys.stderr,
            )
        print(f"ERROR: {msg}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
