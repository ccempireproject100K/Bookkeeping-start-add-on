"""Invoices (accounts receivable): issue, partial payments, overpayments → customer
credits, credit application, and refunds. Each transition posts a balanced entry."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional, List

from db import db
from lib.base import Scoped, new_id, now_iso, today_str, to_cents, cents_to_dollars
from lib.auth import require, get_current_user
from lib import ledger as L
from lib import posting as P

router = APIRouter(prefix="/invoices", tags=["invoices"])


def coll(user):
    return Scoped(db.invoices, user["tenant_id"])


def credits(user):
    return Scoped(db.customer_credits, user["tenant_id"])


class InvLine(BaseModel):
    kind: str = "service"
    name: str
    revenue_code: str = "4020"
    amount: float


class InvoiceBody(BaseModel):
    client_name: str
    customer_id: Optional[str] = None
    lines: List[InvLine]
    tax: float = 0
    tax_jurisdiction_id: Optional[str] = None
    due_date: Optional[str] = None
    terms: Optional[str] = "Net 30"
    # Early-pay discount override (percent + pay-within days). None means
    # "use the tenant's pay-config default"; 0 turns it off for this one.
    early_pay_percent: Optional[float] = None
    early_pay_days: Optional[int] = None


def _enrich(inv):
    paid = inv.get("paid_cents", inv["total_cents"] if inv.get("status") == "paid" else 0)
    inv["paid_cents"] = paid
    inv["balance_cents"] = inv["total_cents"] - paid
    inv["balance"] = cents_to_dollars(inv["balance_cents"])
    inv["total"] = cents_to_dollars(inv["total_cents"])
    return inv


@router.get("")
async def list_invoices(user: dict = Depends(get_current_user)):
    rows = await coll(user).find_list(sort=[("created_at", -1)], limit=500)
    return [_enrich(i) for i in rows]


@router.post("")
async def issue_invoice(body: InvoiceBody, user: dict = Depends(require("ops:manage"))):
    rev_lines = []
    subtotal = 0
    for ln in body.lines:
        amt = to_cents(ln.amount)
        subtotal += amt
        rev_lines.append({"revenue_code": ln.revenue_code, "amount_cents": amt})
    tax_cents = to_cents(body.tax)
    gross = subtotal + tax_cents
    jid = body.tax_jurisdiction_id
    if jid:
        jur = await db.tax_jurisdictions.find_one(
            {"id": jid, "tenant_id": user["tenant_id"], "active": True})
        if not jur:
            raise HTTPException(status_code=422, detail="Unknown or inactive tax jurisdiction")
    # Early-pay discount: per-invoice override wins, else the tenant's
    # pay-config default (itself default OFF). Stored on the invoice so
    # later config changes never rewrite an issued invoice's offer.
    from lib import invoice_pay as IP
    if body.early_pay_percent is not None or body.early_pay_days is not None:
        ep_percent = float(body.early_pay_percent or 0)
        ep_days = int(body.early_pay_days or 0)
    else:
        cfg = await IP.get_pay_config(user["tenant_id"])
        ep_percent = float(cfg.get("early_pay_percent") or 0)
        ep_days = int(cfg.get("early_pay_days") or 0)
    inv_id = new_id()
    entry = await L.post_journal_entry(db, user["tenant_id"], user, P.build_invoice_issue(
        revenue_lines=rev_lines, tax_cents=tax_cents, cogs_cents=0,
        gross_cents=gross, entry_date=today_str(), source_ref=inv_id,
        memo=f"Invoice — {body.client_name}",
    ), status="posted")
    doc = {
        "id": inv_id, "client_name": body.client_name, "customer_id": body.customer_id,
        "lines": [l.model_dump() for l in body.lines],
        "subtotal_cents": subtotal, "tax_cents": tax_cents, "total_cents": gross,
        "tax_jurisdiction_id": jid,
        "status": "issued", "paid_cents": 0, "payments": [], "due_date": body.due_date,
        "terms": body.terms, "issue_entry": entry["number"], "created_at": now_iso(),
        "early_pay": {"percent": ep_percent, "days": ep_days},
    }
    await coll(user).insert_one(doc)
    doc.pop("_id", None)
    return _enrich(doc)


class PayBody(BaseModel):
    payment_method: str = "bank"
    amount: Optional[float] = None       # None = full remaining balance
    credit_id: Optional[str] = None      # apply a customer credit
    pay_date: Optional[str] = None


@router.post("/{invoice_id}/pay")
async def pay_invoice(invoice_id: str, body: PayBody, user: dict = Depends(require("ops:manage"))):
    inv = await coll(user).find_one({"id": invoice_id})
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    paid = inv.get("paid_cents", 0)
    balance = inv["total_cents"] - paid
    if balance <= 0:
        raise HTTPException(status_code=409, detail="Invoice already fully paid")

    received = to_cents(body.amount) if body.amount is not None else balance
    if received <= 0:
        raise HTTPException(status_code=422, detail="Invalid payment amount")

    credit_applied = 0
    if body.credit_id:
        c = await credits(user).find_one({"id": body.credit_id})
        if not c:
            raise HTTPException(status_code=404, detail="Customer credit not found")
        credit_applied = min(c.get("remaining_cents", 0), balance)

    cash = P._cash_account(body.payment_method)
    cash_received = received

    # Early-pay discount: paying the full (discounted) balance inside the
    # window earns the discount, recorded HONESTLY as a contra-revenue
    # line (4900 Discounts & Promos) — never a silent total change.
    from lib import invoice_pay as IP
    discount_applied = 0
    ep = IP.early_pay_info(inv, body.pay_date or today_str())
    settled = cash_received + credit_applied
    if (ep["active"] and ep["discount_cents"] > 0
            and ep["discounted_balance_cents"] <= settled < balance):
        discount_applied = balance - settled

    applied_to_ar = min(settled + discount_applied, balance)
    overpay = (settled + discount_applied) - applied_to_ar

    jl = []
    if cash_received > 0:
        jl.append(P.dr(cash, cash_received, "Invoice payment"))
    if credit_applied > 0:
        jl.append(P.dr("2210", credit_applied, "Customer credit applied"))
    if discount_applied > 0:
        jl.append(P.dr("4900", discount_applied, "Early-pay discount"))
    jl.append(P.cr("1200", applied_to_ar, "AR cleared"))
    if overpay > 0:
        jl.append(P.cr("2210", overpay, "Overpayment → customer credit"))

    entry = await L.post_journal_entry(db, user["tenant_id"], user, {
        "entry_date": body.pay_date or today_str(), "source": "invoice_paid", "source_ref": invoice_id,
        "memo": f"Payment — {inv['client_name']}", "lines": jl,
    }, status="posted")

    if credit_applied > 0:
        await credits(user).update_one({"id": body.credit_id}, {"$inc": {"remaining_cents": -credit_applied}})
    if overpay > 0:
        oc_id = new_id()
        await credits(user).insert_one({
            "id": oc_id, "client_name": inv["client_name"], "customer_id": inv.get("customer_id"),
            "amount_cents": overpay, "remaining_cents": overpay, "source": "overpayment",
            "memo": f"Overpayment on {inv.get('issue_entry')}", "entry_number": entry["number"],
            "created_at": now_iso()})

    new_paid = paid + applied_to_ar
    status = "paid" if new_paid >= inv["total_cents"] else "partial"
    pmt = {"date": body.pay_date or today_str(), "amount_cents": applied_to_ar,
           "cash_cents": cash_received - overpay, "credit_cents": credit_applied,
           "discount_cents": discount_applied,
           "method": body.payment_method, "entry": entry["number"]}
    upd = {"$set": {"status": status, "paid_cents": new_paid},
           "$push": {"payments": pmt}}
    if discount_applied > 0:
        upd["$inc"] = {"discount_applied_cents": discount_applied}
    await coll(user).update_one({"id": invoice_id}, upd)
    return {"status": status, "paid_cents": new_paid, "balance_cents": inv["total_cents"] - new_paid,
            "entry_number": entry["number"], "credit_applied_cents": credit_applied,
            "discount_applied_cents": discount_applied,
            "overpayment_cents": overpay}


# ---------------- Customer credits / credit notes ----------------
class CreditNoteBody(BaseModel):
    client_name: str
    customer_id: Optional[str] = None
    amount: float
    revenue_code: str = "4020"
    memo: str = ""


@router.get("/customer-credits")
async def list_customer_credits(user: dict = Depends(require("ledger:read"))):
    return await credits(user).find_list(sort=[("created_at", -1)], limit=300)


@router.post("/customer-credits")
async def issue_credit_note(body: CreditNoteBody, user: dict = Depends(require("ops:manage"))):
    amount = to_cents(body.amount)
    if amount <= 0:
        raise HTTPException(status_code=422, detail="Amount must be positive")
    cid = new_id()
    entry = await L.post_journal_entry(db, user["tenant_id"], user, {
        "entry_date": today_str(), "source": "credit_note", "source_ref": cid,
        "memo": f"Credit note — {body.client_name}: {body.memo}".strip(),
        "lines": [P.dr(body.revenue_code, amount, "Revenue reduced"),
                  P.cr("2210", amount, "Customer credit issued")],
    }, status="posted")
    doc = {"id": cid, "client_name": body.client_name, "customer_id": body.customer_id,
           "amount_cents": amount, "remaining_cents": amount, "source": "credit_note",
           "memo": body.memo, "entry_number": entry["number"], "created_at": now_iso()}
    await credits(user).insert_one(doc)
    doc.pop("_id", None)
    return doc


class RefundBody(BaseModel):
    payment_method: str = "bank"


@router.post("/customer-credits/{credit_id}/refund")
async def refund_credit(credit_id: str, body: RefundBody, user: dict = Depends(require("ops:manage"))):
    c = await credits(user).find_one({"id": credit_id})
    if not c:
        raise HTTPException(status_code=404, detail="Credit not found")
    amount = c.get("remaining_cents", 0)
    if amount <= 0:
        raise HTTPException(status_code=409, detail="No remaining credit to refund")
    cash = P._cash_account(body.payment_method)
    entry = await L.post_journal_entry(db, user["tenant_id"], user, {
        "entry_date": today_str(), "source": "refund", "source_ref": credit_id,
        "memo": f"Refund — {c['client_name']}",
        "lines": [P.dr("2210", amount, "Customer credit refunded"), P.cr(cash, amount, "Refund paid")],
    }, status="posted")
    await credits(user).update_one({"id": credit_id}, {"$set": {"remaining_cents": 0, "status": "refunded"}})
    return {"refunded_cents": amount, "entry_number": entry["number"]}
