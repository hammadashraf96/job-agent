"""
Tkinter dashboard — Job Board + Live Log + Scheduler controls.
"""

import tkinter as tk
from tkinter import ttk, scrolledtext, messagebox
import threading
import asyncio
from datetime import datetime


# Status colours
STATUS_COLORS = {
    "NEW":             "#aaaaaa",
    "SCREENED":        "#5599ff",
    "APPROVED":        "#22aa66",
    "CV_OPTIMIZED":    "#66bbff",
    "APPLYING":        "#ffaa00",
    "APPLIED":         "#00cc44",
    "FAILED":          "#cc3333",
    "SKIPPED":         "#888888",
    "CAPTCHA_BLOCKED": "#ff6600",
}


class App(tk.Tk):
    def __init__(self, agent, scheduler):
        super().__init__()
        self.agent = agent
        self.scheduler = scheduler

        self.title("Job Agent — Hammad Ashraf")
        self.geometry("1200x750")
        self.configure(bg="#1e1e2e")
        self._build_ui()

        # Wire log callback
        self.agent.log_cb = self._append_log
        if scheduler:
            scheduler.log_cb = self._append_log

        # Initial data load
        self.after(500, self._refresh_table)
        # Auto-refresh every 10 seconds
        self._schedule_refresh()

    # ── Build UI ────────────────────────────────────────────────────────────

    def _build_ui(self):
        # Top toolbar
        toolbar = tk.Frame(self, bg="#181825", pady=6)
        toolbar.pack(fill="x")

        self._btn_run = tk.Button(
            toolbar, text="▶  Run Now", command=self._run_now,
            bg="#22aa66", fg="white", font=("Segoe UI", 10, "bold"),
            relief="flat", padx=12, pady=4
        )
        self._btn_run.pack(side="left", padx=8)

        self._btn_sched = tk.Button(
            toolbar, text="⏰  Start Scheduler", command=self._toggle_scheduler,
            bg="#5599ff", fg="white", font=("Segoe UI", 10, "bold"),
            relief="flat", padx=12, pady=4
        )
        self._btn_sched.pack(side="left", padx=4)

        self._sched_label = tk.Label(
            toolbar, text="Scheduler: OFF", fg="#888888",
            bg="#181825", font=("Segoe UI", 9)
        )
        self._sched_label.pack(side="left", padx=12)

        # Stats bar
        self._stats_label = tk.Label(
            toolbar, text="", fg="#cccccc",
            bg="#181825", font=("Segoe UI", 9)
        )
        self._stats_label.pack(side="right", padx=12)

        # PanedWindow: table (top) + log (bottom)
        paned = tk.PanedWindow(self, orient="vertical", bg="#1e1e2e", sashrelief="flat")
        paned.pack(fill="both", expand=True, padx=8, pady=6)

        # ── Job Table ──────────────────────────────────────────────────────
        table_frame = tk.Frame(paned, bg="#1e1e2e")
        paned.add(table_frame, minsize=350)

        # Filter bar
        filter_bar = tk.Frame(table_frame, bg="#181825")
        filter_bar.pack(fill="x", pady=(0, 4))

        tk.Label(filter_bar, text="Filter:", bg="#181825", fg="#cccccc",
                 font=("Segoe UI", 9)).pack(side="left", padx=6)
        self._filter_var = tk.StringVar()
        self._filter_var.trace_add("write", lambda *_: self._refresh_table())
        filter_entry = tk.Entry(filter_bar, textvariable=self._filter_var,
                                bg="#2a2a3e", fg="white", insertbackground="white",
                                relief="flat", font=("Segoe UI", 9), width=30)
        filter_entry.pack(side="left", padx=4)

        # Status filter
        tk.Label(filter_bar, text="Status:", bg="#181825", fg="#cccccc",
                 font=("Segoe UI", 9)).pack(side="left", padx=(12, 4))
        self._status_filter = ttk.Combobox(
            filter_bar,
            values=["ALL", "NEW", "SCREENED", "APPROVED", "APPLIED", "FAILED", "SKIPPED"],
            width=14, state="readonly"
        )
        self._status_filter.set("ALL")
        self._status_filter.bind("<<ComboboxSelected>>", lambda _: self._refresh_table())
        self._status_filter.pack(side="left")

        # Refresh button
        tk.Button(filter_bar, text="⟳ Refresh", command=self._refresh_table,
                  bg="#333355", fg="white", relief="flat",
                  font=("Segoe UI", 9), padx=8).pack(side="left", padx=8)

        # Treeview
        cols = ("Score", "Status", "Title", "Company", "Location", "ATS", "Date")
        self.tree = ttk.Treeview(table_frame, columns=cols, show="headings",
                                  selectmode="browse")
        widths = {"Score": 52, "Status": 110, "Title": 260, "Company": 180,
                  "Location": 160, "ATS": 90, "Date": 95}
        for col in cols:
            self.tree.heading(col, text=col,
                              command=lambda c=col: self._sort_by(c))
            self.tree.column(col, width=widths.get(col, 100), anchor="w")

        vsb = ttk.Scrollbar(table_frame, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=vsb.set)
        self.tree.pack(side="left", fill="both", expand=True)
        vsb.pack(side="right", fill="y")

        # Style
        style = ttk.Style()
        style.theme_use("clam")
        style.configure("Treeview", background="#1e1e2e", foreground="white",
                        fieldbackground="#1e1e2e", rowheight=22,
                        font=("Segoe UI", 9))
        style.configure("Treeview.Heading", background="#181825", foreground="#aaaacc",
                        font=("Segoe UI", 9, "bold"))
        style.map("Treeview", background=[("selected", "#44447a")])

        # ── Log Panel ──────────────────────────────────────────────────────
        log_frame = tk.Frame(paned, bg="#1e1e2e")
        paned.add(log_frame, minsize=200)

        tk.Label(log_frame, text="Live Log", bg="#1e1e2e", fg="#888888",
                 font=("Segoe UI", 8)).pack(anchor="w", padx=6)
        self._log_box = scrolledtext.ScrolledText(
            log_frame, bg="#0d0d1a", fg="#00ff88", font=("Consolas", 9),
            state="disabled", relief="flat"
        )
        self._log_box.pack(fill="both", expand=True, padx=4, pady=4)

    # ── Actions ────────────────────────────────────────────────────────────

    def _run_now(self):
        self._append_log("Manual run triggered…")
        self._btn_run.config(state="disabled", text="Running…")
        threading.Thread(target=self._run_async_job, daemon=True).start()

    def _run_async_job(self):
        try:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            loop.run_until_complete(self.agent.run_daily())
        except Exception as e:
            self._append_log(f"Error: {e}")
        finally:
            self.after(0, lambda: self._btn_run.config(state="normal", text="▶  Run Now"))
            self.after(0, self._refresh_table)

    def _toggle_scheduler(self):
        if self.scheduler is None:
            return
        if not hasattr(self, "_sched_running"):
            self._sched_running = False

        if not self._sched_running:
            self.scheduler.start()
            self._sched_running = True
            self._btn_sched.config(text="⏹  Stop Scheduler", bg="#cc3333")
            self._update_sched_label()
        else:
            self.scheduler.stop()
            self._sched_running = False
            self._btn_sched.config(text="⏰  Start Scheduler", bg="#5599ff")
            self._sched_label.config(text="Scheduler: OFF", fg="#888888")

    def _update_sched_label(self):
        if hasattr(self, "_sched_running") and self._sched_running and self.scheduler:
            if self.scheduler.next_run:
                nxt = self.scheduler.next_run.strftime("%H:%M")
                self._sched_label.config(
                    text=f"Scheduler: ON  |  Next run: {nxt}", fg="#22aa66"
                )
        self.after(30_000, self._update_sched_label)

    # ── Table ────────────────────────────────────────────────────────────

    def _refresh_table(self):
        try:
            jobs = self.agent.tracker.all_jobs()
        except Exception:
            return

        query = self._filter_var.get().lower()
        status_f = self._status_filter.get()

        # Clear
        for row in self.tree.get_children():
            self.tree.delete(row)

        # Tags for status colours
        for status, color in STATUS_COLORS.items():
            self.tree.tag_configure(status, foreground=color)

        for job in jobs:
            if status_f != "ALL" and job["status"] != status_f:
                continue
            if query and query not in (
                f"{job['title']} {job['company']} {job['location']}".lower()
            ):
                continue

            score = f"{job['relevance_score']:.0f}" if job["relevance_score"] else ""
            date_str = (job["applied_date"] or job["created_at"] or "")[:10]
            self.tree.insert(
                "", "end",
                values=(score, job["status"], job["title"], job["company"],
                        job["location"], job["ats_type"] or "", date_str),
                tags=(job["status"],)
            )

        # Stats
        stats = self.agent.tracker.stats()
        applied = stats.get("APPLIED", 0)
        today = self.agent.tracker.applied_today()
        self._stats_label.config(
            text=f"Total applied: {applied}  |  Today: {today}/{self.agent.config.DAILY_APPLICATION_LIMIT}"
            if hasattr(self.agent, "config") else
            f"Total applied: {applied}  |  Today: {today}"
        )

    def _sort_by(self, col: str):
        data = [(self.tree.set(k, col), k) for k in self.tree.get_children("")]
        data.sort()
        for idx, (_, k) in enumerate(data):
            self.tree.move(k, "", idx)

    def _schedule_refresh(self):
        self._refresh_table()
        self.after(10_000, self._schedule_refresh)

    # ── Log ──────────────────────────────────────────────────────────────

    def _append_log(self, msg: str):
        def _do():
            ts = datetime.now().strftime("%H:%M:%S")
            self._log_box.config(state="normal")
            self._log_box.insert("end", f"[{ts}] {msg}\n")
            self._log_box.see("end")
            self._log_box.config(state="disabled")
        self.after(0, _do)
