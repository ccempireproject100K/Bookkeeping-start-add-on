"""HVAC Job Costing engine — jobs, estimates, cost tracking, change orders, profitability.
Every cost/revenue posts exactly ONE journal entry into the shared double-entry engine (no duplicates).
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional, List

from db import db
from lib.base import Scoped, new_id, now_iso, today_str, to_cents, cents_to_dollars
from lib.auth import require, get_current_user
from lib import ledger as L
from lib import posting as P

router = APIRouter(prefix="/jobs", tags=["jobs"])

CATEGORY_ACCOUNT = {
    "material": "5000", "labor": "5005", "equipment": "5006",
    "subcontractor": "5007", "other": "5008",
}
CATEGORIES = list(CATEGORY_ACCOUNT.keys())


def jobs(user):
    return Scoped(db.jobs, user["tenant_id"])


def jobcosts(user):
    return Scoped(db.job_costs, user["tenant_id"])


# ---------------- Change orders ----------------
# Workflow (owner-approved 2026-11-14, job-costing requests item #6):
# a change order is born PENDING and never touches the job budget until
# it is APPROVED — approval revises the estimate the same day, by
# category. REJECTED keeps the record, budget untouched. Legacy change
# orders written before the workflow have no "state" field: they are
# treated as approved iff their legacy "approved" flag is truthy
# (exactly how the profit math read them before), so existing data
# behaves identically.

CO_STATES = ("pending", "approved", "rejected")


def co_state(co: dict) -> str:
    """Effective workflow state of a change order (legacy-safe)."""
    st = co.get("state")
    if st in CO_STATES:
        return st
    return "approved" if co.get("approved") else "pending"


def co_cost_delta_cents(co: dict) -> int:
    """Total cost delta: the per-category impact when one was recorded,
    otherwise the legacy single lump delta."""
    impact = co.get("cost_impact_cents") or {}
    if impact:
        return sum(impact.get(c, 0) for c in CATEGORIES)
    return co.get("cost_delta_cents", 0)


def public_co(co: dict) -> dict:
    """Change order as the API serves it: state always explicit."""
    out = {k: v for k, v in co.items()}
    out["state"] = co_state(co)
    out["approved"] = out["state"] == "approved"
    out["cost_delta_cents"] = co_cost_delta_cents(co)
    out.setdefault("reason", "")
    out.setdefault("cost_impact_cents", {})
    out.setdefault("delay_days", 0)
    out.setdefault("history", [])
    return out


def co_summary(job: dict) -> dict:
    """Pending/approved/rejected roll-up for the job screen block."""
    s = {"pending_count": 0, "pending_revenue_cents": 0,
         "pending_cost_cents": 0, "approved_count": 0, "rejected_count": 0}
    for co in job.get("change_orders", []):
        st = co_state(co)
        s[f"{st}_count"] += 1
        if st == "pending":
            s["pending_revenue_cents"] += co.get("revenue_delta_cents", 0)
            s["pending_cost_cents"] += co_cost_delta_cents(co)
    return s


def co_history(job: dict) -> list:
    """Flattened per-job change-order history: every creation and state
    change with actor + timestamp + amounts, oldest first."""
    entries = []
    for co in job.get("change_orders", []):
        for h in co.get("history", []):
            entries.append({
                "co_id": co["id"], "description": co.get("description", ""),
                "event": h.get("event"), "by_id": h.get("by_id"),
                "by_name": h.get("by_name"), "at": h.get("at"),
                "revenue_delta_cents": co.get("revenue_delta_cents", 0),
                "cost_delta_cents": co_cost_delta_cents(co),
            })
        if not co.get("history"):
            # Legacy CO: synthesize its creation entry from what exists.
            entries.append({
                "co_id": co["id"], "description": co.get("description", ""),
                "event": "created", "by_id": None, "by_name": None,
                "at": co.get("created_at"),
                "revenue_delta_cents": co.get("revenue_delta_cents", 0),
                "cost_delta_cents": co_cost_delta_cents(co),
            })
    entries.sort(key=lambda e: e.get("at") or "")
    return entries


async def _notify_co_approved(user, job: dict, co: dict):
    """In-app notification (app_notifications store, same shape as the
    sibling lanes): the team learns the budget moved. The approve
    endpoint's state guard makes this fire exactly once per CO."""
    rev = co.get("revenue_delta_cents", 0)
    cost = co_cost_delta_cents(co)
    await Scoped(db.app_notifications, user["tenant_id"]).insert_one({
        "id": new_id(), "user_id": None, "tenant_wide": True,
        "kind": "change_order_approved",
        "title": f"{job['job_number']} change order approved",
        "body": (f"“{co.get('description', '')}” approved by "
                 f"{user.get('name') or user.get('email', '')} — job "
                 f"estimate revised: revenue {cents_to_dollars(rev):+}, "
                 f"cost {cents_to_dollars(cost):+}."),
        "link": "/jobs", "read": False,
        "dedupe_key": f"co-approved:{co['id']}",
        "job_id": job["id"], "job_number": job["job_number"],
        "co_id": co["id"], "created_at": now_iso(),
    })


# ---------------- Profitability ----------------
async def _profit(user, job):
    tenant_id = user["tenant_id"]
    costs = await jobcosts(user).find_list({"job_id": job["id"]})
    actual_by_cat = {c: 0 for c in CATEGORIES}
    for c in costs:
        actual_by_cat[c["category"]] = actual_by_cat.get(c["category"], 0) + c["amount_cents"]
    actual_cost = sum(actual_by_cat.values())

    invoices = await Scoped(db.invoices, tenant_id).find_list({"job_id": job["id"]})
    actual_revenue = sum(i.get("subtotal_cents", 0) for i in invoices)

    # estimate incl. APPROVED change orders only (pending/rejected
    # never move the budget — the overrun-alert lane reads this math)
    est_rev = job.get("estimated_revenue_cents", 0)
    est_by_cat = {c: (job.get("estimated_costs_cents", {}) or {}).get(c, 0)
                  for c in CATEGORIES}
    est_cost = sum(est_by_cat.values())
    for co in job.get("change_orders", []):
        if co_state(co) == "approved":
            est_rev += co.get("revenue_delta_cents", 0)
            impact = co.get("cost_impact_cents") or {}
            if impact:
                for c in CATEGORIES:
                    est_by_cat[c] += impact.get(c, 0)
                est_cost += sum(impact.get(c, 0) for c in CATEGORIES)
            else:
                est_cost += co.get("cost_delta_cents", 0)

    gp = actual_revenue - actual_cost
    margin = round(gp / actual_revenue * 100, 2) if actual_revenue else 0.0
    est_gp = est_rev - est_cost
    est_margin = round(est_gp / est_rev * 100, 2) if est_rev else 0.0
    return {
        "actual_revenue_cents": actual_revenue, "actual_cost_cents": actual_cost,
        "actual_by_category": {k: cents_to_dollars(v) for k, v in actual_by_cat.items()},
        "actual_by_category_cents": actual_by_cat,
        "gross_profit_cents": gp, "gross_margin_pct": margin,
        "estimated_revenue_cents": est_rev, "estimated_cost_cents": est_cost,
        "estimated_by_category_cents": est_by_cat,
        "estimated_by_category": {k: cents_to_dollars(v) for k, v in est_by_cat.items()},
        "estimated_gp_cents": est_gp, "estimated_margin_pct": est_margin,
        "cost_variance_cents": actual_cost - est_cost,
        "revenue": cents_to_dollars(actual_revenue), "cost": cents_to_dollars(actual_cost),
        "gross_profit": cents_to_dollars(gp),
        "estimated_revenue": cents_to_dollars(est_rev), "estimated_cost": cents_to_dollars(est_cost),
        "is_unprofitable": gp < 0,
        "invoice_count": len(invoices),
    }


# ---------------- CRUD ----------------
class JobBody(BaseModel):
    customer_id: Optional[str] = None
    customer_name: str
    service_location: str = ""
    job_type: str = "installation"        # installation | maintenance | repair
    description: str = ""
    estimated_revenue: float = 0
    estimated_costs: dict = {}            # {material, labor, equipment, subcontractor, other} dollars


@router.get("")
async def list_jobs(user: dict = Depends(get_current_user)):
    rows = await jobs(user).find_list(sort=[("created_at", -1)], limit=500)
    out = []
    for j in rows:
        p = await _profit(user, j)
        out.append({**j, "profit": p, "co_summary": co_summary(j)})
    return out


@router.get("/reports/dashboard")
async def job_dashboard(user: dict = Depends(require("ledger:read"))):
    rows = await jobs(user).find_list(sort=[("created_at", -1)], limit=1000)
    enriched = [{**j, "profit": await _profit(user, j)} for j in rows]

    def card(j):
        p = j["profit"]
        return {"job_number": j["job_number"], "customer": j["customer_name"], "status": j["status"],
                "job_type": j["job_type"], "revenue": p["revenue"], "cost": p["cost"],
                "gross_profit": p["gross_profit"], "margin": p["gross_margin_pct"]}

    total_rev = sum(j["profit"]["actual_revenue_cents"] for j in enriched)
    total_cost = sum(j["profit"]["actual_cost_cents"] for j in enriched)
    total_gp = total_rev - total_cost
    billed = [j for j in enriched if j["profit"]["actual_revenue_cents"] > 0]
    profitable = [j for j in billed if j["profit"]["gross_profit_cents"] > 0]
    unprofitable = [j for j in billed if j["profit"]["gross_profit_cents"] < 0]
    # at-risk: active jobs with costs logged but margin under 20% (or revenue not yet billed but cost > est)
    at_risk = []
    for j in enriched:
        p = j["profit"]
        if j["status"] in ("active", "completed") and p["actual_revenue_cents"] > 0 and 0 <= p["gross_margin_pct"] < 20:
            at_risk.append(card(j))
    avg_margin = round(sum(j["profit"]["gross_margin_pct"] for j in billed) / len(billed), 2) if billed else 0.0

    return {
        "kpis": {
            "total_jobs": len(enriched),
            "active": len([j for j in enriched if j["status"] == "active"]),
            "estimates": len([j for j in enriched if j["status"] == "estimate"]),
            "completed": len([j for j in enriched if j["status"] in ("completed", "closed")]),
            "revenue": cents_to_dollars(total_rev),
            "cost": cents_to_dollars(total_cost),
            "gross_profit": cents_to_dollars(total_gp),
            "avg_margin": avg_margin,
            "profitable_count": len(profitable),
            "unprofitable_count": len(unprofitable),
        },
        "unprofitable": sorted([card(j) for j in unprofitable], key=lambda x: x["gross_profit"]),
        "at_risk": at_risk,
        "top_jobs": sorted([card(j) for j in profitable], key=lambda x: x["gross_profit"], reverse=True)[:5],
    }


@router.get("/reports/profitability")
async def profitability_report(group_by: str = "job", user: dict = Depends(require("ledger:read"))):
    rows = await jobs(user).find_list(sort=[("created_at", -1)], limit=1000)
    enriched = [{**j, "profit": await _profit(user, j)} for j in rows]

    if group_by == "job":
        items = [{
            "key": j["job_number"], "label": f"{j['job_number']} — {j['customer_name']}",
            "revenue": j["profit"]["revenue"], "cost": j["profit"]["cost"],
            "gross_profit": j["profit"]["gross_profit"], "margin": j["profit"]["gross_margin_pct"],
            "unprofitable": j["profit"]["is_unprofitable"], "status": j["status"],
        } for j in enriched]
        return {"group_by": group_by, "items": items}

    buckets = {}
    tech_names = {}
    if group_by == "technician":
        team = await db.users.find({"tenant_id": user["tenant_id"]}, {"_id": 0, "id": 1, "name": 1}).to_list(200)
        tech_names = {t["id"]: t["name"] for t in team}
        costs = await jobcosts(user).find_list({"category": "labor"})
        for c in costs:
            tid = c.get("technician_id") or "unassigned"
            b = buckets.setdefault(tid, {"label": tech_names.get(tid, "Unassigned"), "cost_cents": 0, "hours": 0, "jobs": set()})
            b["cost_cents"] += c["amount_cents"]
            b["hours"] += c.get("hours", 0) or 0
            b["jobs"].add(c["job_id"])
        items = [{"key": k, "label": v["label"], "labor_cost": cents_to_dollars(v["cost_cents"]),
                  "hours": round(v["hours"], 1), "jobs": len(v["jobs"])} for k, v in buckets.items()]
        return {"group_by": group_by, "items": items}

    # customer or service_type
    field = "customer_name" if group_by == "customer" else "job_type"
    for j in enriched:
        key = j.get(field, "—")
        b = buckets.setdefault(key, {"revenue": 0, "cost": 0, "gp": 0, "count": 0})
        b["revenue"] += j["profit"]["actual_revenue_cents"]
        b["cost"] += j["profit"]["actual_cost_cents"]
        b["gp"] += j["profit"]["gross_profit_cents"]
        b["count"] += 1
    items = [{"key": k, "label": k, "revenue": cents_to_dollars(v["revenue"]),
              "cost": cents_to_dollars(v["cost"]), "gross_profit": cents_to_dollars(v["gp"]),
              "margin": round(v["gp"] / v["revenue"] * 100, 2) if v["revenue"] else 0.0,
              "count": v["count"]} for k, v in buckets.items()]
    return {"group_by": group_by, "items": items}


# ---------------- In-app notifications ----------------
@router.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    rows = await Scoped(db.app_notifications, user["tenant_id"]).find_list(
        sort=[("created_at", -1)], limit=100)
    return {"notifications": rows,
            "unread": len([r for r in rows if not r.get("read")])}


@router.post("/notifications/{notif_id}/read")
async def mark_notification_read(notif_id: str, user: dict = Depends(get_current_user)):
    res = await Scoped(db.app_notifications, user["tenant_id"]).update_one(
        {"id": notif_id}, {"$set": {"read": True}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"read": True}


@router.get("/{job_id}")
async def get_job(job_id: str, user: dict = Depends(get_current_user)):
    j = await jobs(user).find_one({"id": job_id})
    if not j:
        raise HTTPException(status_code=404, detail="Job not found")
    j = {k: v for k, v in j.items() if k != "_id"}
    j["change_orders"] = [public_co(co) for co in j.get("change_orders", [])]
    j["co_summary"] = co_summary(j)
    j["co_history"] = co_history(j)
    j["profit"] = await _profit(user, j)
    j["costs"] = await jobcosts(user).find_list({"job_id": job_id}, sort=[("created_at", -1)])
    j["invoices"] = await Scoped(db.invoices, user["tenant_id"]).find_list({"job_id": job_id}, sort=[("created_at", -1)])
    return j


@router.post("")
async def create_job(body: JobBody, user: dict = Depends(require("ops:manage"))):
    seq = await Scoped(db.jobs, user["tenant_id"]).next_seq(db.counters, "job")
    est_costs = {c: to_cents(body.estimated_costs.get(c, 0)) for c in CATEGORIES}
    doc = {
        "id": new_id(), "job_number": f"JOB-{seq:04d}",
        "customer_id": body.customer_id, "customer_name": body.customer_name,
        "service_location": body.service_location, "job_type": body.job_type,
        "description": body.description, "status": "estimate",
        "estimated_revenue_cents": to_cents(body.estimated_revenue),
        "estimated_costs_cents": est_costs, "change_orders": [],
        "created_at": now_iso(),
    }
    await jobs(user).insert_one(doc)
    doc.pop("_id", None)
    return doc


class StatusBody(BaseModel):
    status: str   # estimate | active | completed | closed


@router.patch("/{job_id}")
async def update_status(job_id: str, body: StatusBody, user: dict = Depends(require("ops:manage"))):
    if body.status not in ("estimate", "active", "completed", "closed"):
        raise HTTPException(status_code=422, detail="Invalid status")
    j = await jobs(user).find_one({"id": job_id})
    if not j:
        raise HTTPException(status_code=404, detail="Job not found")
    await jobs(user).update_one({"id": job_id}, {"$set": {"status": body.status}})
    await L.audit(db, user["tenant_id"], user, "job.status", {"job": j["job_number"], "status": body.status})
    return {"status": body.status}


# ---------------- Costs ----------------
class CostBody(BaseModel):
    category: str
    description: str = ""
    amount: float = 0
    hours: float = 0
    rate: float = 0
    product_id: Optional[str] = None
    qty: int = 1
    technician_id: Optional[str] = None
    paid: bool = False    # True -> cash; False -> payable


@router.post("/{job_id}/costs")
async def add_cost(job_id: str, body: CostBody, user: dict = Depends(require("ops:manage"))):
    tenant_id = user["tenant_id"]
    j = await jobs(user).find_one({"id": job_id})
    if not j:
        raise HTTPException(status_code=404, detail="Job not found")
    if j["status"] == "estimate":
        raise HTTPException(status_code=409, detail="Convert the estimate to an active job before logging costs")
    if body.category not in CATEGORY_ACCOUNT:
        raise HTTPException(status_code=422, detail="Invalid category")

    debit_code = CATEGORY_ACCOUNT[body.category]
    credit_code = "1020" if body.paid else "2010"
    hours = body.hours
    product_id = body.product_id

    if body.category == "material" and product_id:
        prod = await Scoped(db.products, tenant_id).find_one({"id": product_id})
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found")
        res = await Scoped(db.products, tenant_id).update_one(
            {"id": product_id, "quantity_on_hand": {"$gte": body.qty}},
            {"$inc": {"quantity_on_hand": -body.qty}})
        if res.matched_count == 0:
            raise HTTPException(status_code=409, detail=f"{prod['name']} is out of stock")
        amount_cents = prod["unit_cost_cents"] * body.qty
        credit_code = "1300"   # relieve inventory
    elif body.category == "labor":
        amount_cents = to_cents(body.hours * body.rate) if body.hours else to_cents(body.amount)
        credit_code = "1020" if body.paid else "2320"   # wages payable
    else:
        amount_cents = to_cents(body.amount)

    if amount_cents <= 0:
        raise HTTPException(status_code=422, detail="Cost amount must be positive")

    cost_id = new_id()
    entry = await L.post_journal_entry(db, tenant_id, user, {
        "entry_date": today_str(), "source": "job_cost", "source_ref": cost_id,
        "memo": f"{j['job_number']} {body.category}: {body.description}".strip(),
        "lines": [P.dr(debit_code, amount_cents, body.description or body.category),
                  P.cr(credit_code, amount_cents, "Job cost")],
    }, status="posted")

    doc = {
        "id": cost_id, "job_id": job_id, "job_number": j["job_number"],
        "category": body.category, "description": body.description,
        "amount_cents": amount_cents, "hours": hours, "rate": to_cents(body.rate),
        "product_id": product_id, "qty": body.qty, "technician_id": body.technician_id,
        "entry_number": entry["number"], "created_at": now_iso(),
    }
    await jobcosts(user).insert_one(doc)
    doc.pop("_id", None)
    return doc


# ---------------- Change order workflow ----------------
class ChangeOrderBody(BaseModel):
    description: str
    reason: str = ""
    revenue_delta: float = 0
    cost_delta: float = 0                 # legacy lump (used only when no breakdown sent)
    cost_impact: dict = {}                # {material, labor, equipment, subcontractor, other} dollars
    delay_days: int = 0


@router.post("/{job_id}/change-orders")
async def add_change_order(job_id: str, body: ChangeOrderBody, user: dict = Depends(require("ops:manage"))):
    """Create a change order as PENDING — it never touches the job
    budget until approved. Any client-sent approval is ignored."""
    j = await jobs(user).find_one({"id": job_id})
    if not j:
        raise HTTPException(status_code=404, detail="Job not found")
    impact = {c: to_cents(body.cost_impact.get(c, 0)) for c in CATEGORIES
              if body.cost_impact.get(c)}
    actor = {"by_id": user.get("id"), "by_name": user.get("name") or user.get("email")}
    co = {
        "id": new_id(), "description": body.description,
        "reason": body.reason,
        "revenue_delta_cents": to_cents(body.revenue_delta),
        "cost_delta_cents": (sum(impact.values()) if impact
                             else to_cents(body.cost_delta)),
        "cost_impact_cents": impact,
        "delay_days": int(body.delay_days or 0),
        "state": "pending", "approved": False,
        "created_at": now_iso(), "created_by": actor,
        "decided_by": None, "decided_at": None,
        "history": [{"event": "created", **actor, "at": now_iso()}],
    }
    await jobs(user).update_one({"id": job_id}, {"$push": {"change_orders": co}})
    await L.audit(db, user["tenant_id"], user, "job.change_order.create",
                  {"job": j["job_number"], "co": co["id"],
                   "revenue_delta_cents": co["revenue_delta_cents"],
                   "cost_delta_cents": co["cost_delta_cents"]})
    return public_co(co)


async def _decide_change_order(job_id: str, co_id: str, user, approve: bool):
    j = await jobs(user).find_one({"id": job_id})
    if not j:
        raise HTTPException(status_code=404, detail="Job not found")
    cos = j.get("change_orders", [])
    idx = next((i for i, c in enumerate(cos) if c.get("id") == co_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Change order not found")
    co = cos[idx]
    if co_state(co) != "pending":
        raise HTTPException(status_code=409,
                            detail=f"Change order already {co_state(co)}")
    actor = {"by_id": user.get("id"), "by_name": user.get("name") or user.get("email")}
    now = now_iso()
    co["state"] = "approved" if approve else "rejected"
    co["approved"] = approve
    co["decided_by"] = actor
    co["decided_at"] = now
    co.setdefault("history", []).append(
        {"event": co["state"], **actor, "at": now})
    cos[idx] = co
    await jobs(user).update_one({"id": job_id}, {"$set": {"change_orders": cos}})
    await L.audit(db, user["tenant_id"], user,
                  "job.change_order.approve" if approve else "job.change_order.reject",
                  {"job": j["job_number"], "co": co_id})
    if approve:
        # Approval revises the budget in this same request (the stored
        # job now carries an approved CO, and _profit reads it
        # immediately) and notifies the team — exactly once, guarded
        # by the pending-state check above.
        await _notify_co_approved(user, j, co)
    return public_co(co)


@router.post("/{job_id}/change-orders/{co_id}/approve")
async def approve_change_order(job_id: str, co_id: str, user: dict = Depends(require("ops:manage"))):
    return await _decide_change_order(job_id, co_id, user, approve=True)


@router.post("/{job_id}/change-orders/{co_id}/reject")
async def reject_change_order(job_id: str, co_id: str, user: dict = Depends(require("ops:manage"))):
    return await _decide_change_order(job_id, co_id, user, approve=False)


# ---------------- Job invoice (revenue) ----------------
class JobInvoiceBody(BaseModel):
    amount: float
    tax: float = 0


@router.post("/{job_id}/invoice")
async def invoice_job(job_id: str, body: JobInvoiceBody, user: dict = Depends(require("ops:manage"))):
    tenant_id = user["tenant_id"]
    j = await jobs(user).find_one({"id": job_id})
    if not j:
        raise HTTPException(status_code=404, detail="Job not found")
    subtotal = to_cents(body.amount)
    tax_cents = to_cents(body.tax)
    gross = subtotal + tax_cents
    inv_id = new_id()
    entry = await L.post_journal_entry(db, tenant_id, user, P.build_invoice_issue(
        revenue_lines=[{"revenue_code": "4300", "amount_cents": subtotal}],
        tax_cents=tax_cents, cogs_cents=0, gross_cents=gross,
        entry_date=today_str(), source_ref=inv_id, memo=f"{j['job_number']} — {j['customer_name']}",
    ), status="posted")
    doc = {
        "id": inv_id, "job_id": job_id, "client_name": j["customer_name"],
        "lines": [{"kind": "job", "name": f"{j['job_number']} contract", "revenue_code": "4300", "amount": body.amount}],
        "subtotal_cents": subtotal, "tax_cents": tax_cents, "total_cents": gross,
        "status": "issued", "due_date": None, "issue_entry": entry["number"],
        "paid_entry": None, "created_at": now_iso(),
    }
    await Scoped(db.invoices, tenant_id).insert_one(doc)
    doc.pop("_id", None)
    return doc
