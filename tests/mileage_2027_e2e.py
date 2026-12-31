"""Run from the repo root against an isolated local build. See mileage_2027.md."""
import csv
import os
import secrets
import socket
import subprocess
import sys
import threading
import time
from contextlib import ExitStack
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from pymongo import MongoClient

HOST = "127.0.0.1"
WEB = "http://127.0.0.1:18776"
API = "http://127.0.0.1:18777"
BUILD = Path("frontend/build").resolve()


class Web(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BUILD), **kwargs)

    def do_GET(self):
        if urlsplit(self.path).path in ("/register", "/mileage"):
            self.path = "/index.html"
        super().do_GET()

    def log_message(self, *args):
        pass


def launch(stack, port, args, **kwargs):
    with socket.socket() as probe:
        probe.bind((HOST, port))
    proc = subprocess.Popen(args, **kwargs)

    def stop():
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=20)

    stack.callback(stop)
    for _ in range(300):
        if proc.poll() is not None:
            raise RuntimeError(f"Local service exited on {port}")
        try:
            with socket.create_connection((HOST, port), timeout=0.2):
                return
        except OSError:
            time.sleep(0.1)
    raise TimeoutError(port)


def exercise(page, collection):
    page.set_default_timeout(10000)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(
        (WEB + "/", API + "/", "blob:" + WEB + "/")) else r.abort())
    page.on("pageerror", lambda error: print("Page error", error))
    page.goto(WEB + "/register")
    test = page.get_by_test_id
    for field, value in {
        "name": "Mileage Tester", "shop-name": "Fictional Mileage QA",
        "email": "mileage-" + secrets.token_hex(6) + "@example.com",
        "password": secrets.token_urlsafe(24),
    }.items():
        test(f"register-{field}-input").fill(value)
    test("register-door-nocard").click()
    test("register-submit-button").click()
    test("nav-mileage").click()
    expect(page).to_have_url(WEB + "/mileage")
    # Start each scenario on the prior year even when run after 2026.
    def select_year(year):
        test("trip-year").click()
        page.get_by_role("option", name=year, exact=True).click()
        expect(test("trip-year")).to_have_text(year)

    for day, rate, amount in [("2026-12-31", 0.76, 76.00), ("2027-01-01", 0.765, 76.50)]:
        year = day[:4]
        if test("trip-year").inner_text().strip() != "2026":
            select_year("2026")
        test("trip-add").click()
        page.locator('input[type="date"]').fill(day)
        page.locator('input[type="number"]').first.fill("100")
        with page.expect_response(lambda r: r.url == API + "/api/mileage/trips"
                                  and r.request.method == "POST") as saved:
            test("trip-save").click()
        assert saved.value.ok, saved.value.status
        trip = saved.value.json()
        record = collection.find_one({"id": trip["id"]})
        for item in (trip, record):
            assert (item["trip_date"], item["miles"], item["rate"],
                    item["deductible"]) == (day, 100, rate, amount)
        label = f"${amount:.2f}"
        expect(test("trip-year")).to_have_text(year)
        expect(page.get_by_text(label, exact=True)).to_have_count(2)
        with page.expect_response(lambda r: "/api/mileage/summary?" in r.url) as totals:
            page.reload()
        expect(test("trip-year")).to_be_visible()
        if test("trip-year").inner_text().strip() != year:
            with page.expect_response(API + "/api/mileage/summary?year=" + year) as totals:
                select_year(year)
        summary = totals.value.json()
        assert summary["year"] == year and summary["trip_count"] == 1
        assert summary["total_miles"] == 100 and summary["total_deductible"] == amount
        assert summary["by_month"] == [{"month": day[:7], "miles": 100, "deductible": amount}]
        expect(page.get_by_text(label, exact=True)).to_have_count(2)
        expect(page.locator("tbody tr")).to_contain_text(label)
        with page.expect_download() as export:
            test("trip-export").click()
        download = export.value
        assert download.suggested_filename == f"mileage-log-{year}.csv"
        with download.path().open(encoding="utf-8-sig", newline="") as csv_file:
            row, = csv.DictReader(csv_file)
        assert row["Date"] == day
        assert [float(row[k]) for k in ("Miles", "Rate", "Deductible")] == [100, rate, amount]
        assert collection.find_one({"id": trip["id"]}) == record
        print(day, rate, label, "PASS MongoDB, reload, monthly and annual totals, CSV")


def main():
    assert (BUILD / "index.html").exists()
    assert not Path("backend/.env").exists(), "Use a clean checkout"
    with ExitStack() as stack:
        directory = stack.enter_context(TemporaryDirectory())
        launch(stack, 18778, [os.getenv("MONGOD", "mongod"), "--dbpath", directory,
                              "--bind_ip", HOST, "--port", "18778", "--nounixsocket", "--logpath", directory + "/db.log"])
        uri = "mongodb://127.0.0.1:18778"
        db_name = "mileage_qa_" + secrets.token_hex(8)
        mongo = stack.enter_context(MongoClient(uri))
        env = dict(PATH=os.environ["PATH"], HOME=directory, MONGO_URL=uri, DB_NAME=db_name,
                   JWT_SECRET=secrets.token_hex(48), FRONTEND_URL=WEB,
                   HTTP_PROXY="http://127.0.0.1:1", HTTPS_PROXY="http://127.0.0.1:1",
                   NO_PROXY="localhost,127.0.0.1")
        launch(stack, 18777, [sys.executable, "-m", "uvicorn", "server:app", "--host", HOST,
                              "--port", "18777", "--no-access-log"], cwd="backend", env=env)
        server = stack.enter_context(ThreadingHTTPServer((HOST, 18776), Web))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        stack.callback(server.shutdown)
        pw = stack.enter_context(sync_playwright())
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        stack.callback(browser.close)
        page = browser.new_page(viewport={"width": 1440, "height": 960}, locale="en-US",
                                service_workers="block")
        exercise(page, mongo[db_name].mileage_trips)


if __name__ == "__main__":
    main()
