"""python test/test_agent.py   Nothing here signs in, applies or calls Claude. Set CHROMIUM to use your own browser."""
import os
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent.parent))
from playwright.async_api import async_playwright

from ats_handlers.generic import GenericHandler
from ats_handlers.greenhouse import GreenhouseHandler
from ats_handlers.icims import ICIMSHandler
from ats_handlers.lever import LeverHandler
from ats_handlers.smartrecruiters import SmartRecruitersHandler
from core.claude import ask
from core.screener import Screener
from cv_optimizer.optimizer import CVOptimizer, keeps_facts

KEYS = """linkedin portfolio city state state_full zip phone degree major school graduation_year current_title current_company
years_experience summary desired_salary gender ethnicity veteran_status disability_status"""
P = dict.fromkeys(KEYS.split(), "") | {
    "first_name": "Jane", "last_name": "Doe", "full_name": "Jane Doe", "email": "jane@example.com",
    "authorized_to_work": False, "requires_sponsorship": True,
}


def select(id, label, *options):
    return f"<label for={id}>{label}</label><select id={id}><option>Select</option>{''.join(f'<option>{o}</option>' for o in options)}</select>"


def form(after):
    return f"""<form><input id=first_name><input id=firstName><input name=name><input name=email id=email type=email>
      <input type=file name=resume id=resume><input type=file name=cover_letter>
      <div class='application-question field'>{select('auth', 'Are you legally authorized to work in the US?', 'Yes', 'No')}</div>
      <div class='application-question field'>{select('sponsor', 'Will you require sponsorship?', 'Yes', 'No')}</div>
      {select('vet', 'Veteran status', 'I am not a protected veteran', 'I don&apos;t wish to answer')}
      <fieldset><legend>Are you authorized to work?</legend><label><input type=radio name=r>Yes</label>
        <label><input type=radio name=r>Not sure</label><label><input type=radio name=r id=rno>No</label></fieldset>
      <button type=submit>Submit Application</button></form>
      <script>document.forms[0].onsubmit = (e) => {{ e.preventDefault();
        const file = (n) => document.querySelector(`[name=${{n}}]`).files[0]?.name;
        window.got = {{ auth: auth.value, sponsor: sponsor.value, vet: vet.value, no: rno.checked, cv: file("resume"), letter: file("cover_letter") }};
        document.body.innerHTML = "{after}"; }}</script>"""


class Forms(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.pw = await async_playwright().start()
        self.browser = await self.pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        self.page = await self.browser.new_page()
        self.cv = Path(tempfile.mkdtemp()) / "tailored.docx"
        self.cv.write_bytes(b"x")

    async def asyncTearDown(self):
        await self.browser.close()
        await self.pw.stop()

    async def send(self, handler, after):
        await self.page.set_content(form(after))
        with mock.patch("asyncio.sleep", new=mock.AsyncMock()):
            ok = await handler(self.page, P, str(self.cv), "", "Dear team").fill_and_submit()
        return ok, await self.page.evaluate("window.got")

    async def test_answers_come_from_the_profile(self):
        for handler in (GreenhouseHandler, LeverHandler):
            ok, got = await self.send(handler, "Thank you for applying!")
            self.assertTrue(ok, handler)
            self.assertEqual((got["auth"], got["sponsor"], got["cv"]), ("No", "Yes", "tailored.docx"), handler)
        for handler in (GreenhouseHandler, GenericHandler, SmartRecruitersHandler):
            ok, got = await self.send(handler, "Your application has been submitted.")
            self.assertTrue(ok and got["no"], handler)
        _, got = await self.send(GreenhouseHandler, "Thank you for applying!")
        self.assertEqual((got["vet"], got["letter"]), ("I don't wish to answer", "cover-letter.txt"))

    async def test_no_confirmation_is_not_a_success(self):
        for handler in (GreenhouseHandler, LeverHandler, GenericHandler, SmartRecruitersHandler):
            ok, _ = await self.send(handler, "Please fix the errors in your application below.")
            self.assertFalse(ok, handler)

    async def test_icims_selects(self):
        await self.page.set_content(form(""))
        await ICIMSHandler(self.page, P, str(self.cv), "")._fill_personal()
        self.assertEqual(await self.page.evaluate("[auth.value, sponsor.value]"), ["No", "Yes"])

    async def test_captcha_counts_as_solved_once_answered(self):
        handler = GenericHandler(self.page, P, str(self.cv), "")
        await self.page.set_content("<div class=g-recaptcha></div><textarea name=g-recaptcha-response></textarea>")
        self.assertTrue(await handler._is_captcha_present())
        await self.page.fill("textarea", "token")
        self.assertFalse(await handler._is_captcha_present())


def client(text, stop="end_turn"):
    ns = types.SimpleNamespace
    msg = ns(stop_reason=stop, content=[ns(type="thinking", thinking=""), ns(type="text", text=text)])
    return ns(beta=ns(messages=ns(create=mock.Mock(return_value=msg))))


class Claude(unittest.TestCase):
    def test_reads_past_thinking_and_refuses_partial_answers(self):
        self.assertEqual(ask(client("hi"), "m", "p"), "hi")
        for stop in ("refusal", "max_tokens"):
            with self.assertRaises(RuntimeError):
                ask(client("{", stop), "m", "p", {"type": "object"})

    def test_screener(self):
        s, jd = Screener("k", "m", "resume", P), "x" * 60
        s.client = client('{"score":9,"reason":"fits","citizenship_required":true,"clearance_required":false,"skip":false,"skip_reason":""}')
        self.assertEqual(s.screen(jd), (9.0, "Citizenship/clearance required. fits", True))
        s.client = client("", "refusal")
        self.assertEqual(s.screen(jd)[0], 5.0)

    def test_invented_numbers_are_dropped(self):
        self.assertTrue(keeps_facts({"original": "Cut time 31%", "rewritten": "Reduced test time 31%"}))
        self.assertFalse(keeps_facts({"original": "Cut time", "rewritten": "Cut time 40%"}))

    def test_tailored_resume_keeps_the_rest_of_the_paragraph(self):
        from docx import Document
        with tempfile.TemporaryDirectory() as d:
            doc = Document()
            doc.add_paragraph("Lead: built testers. Austin.")
            doc.save(f"{d}/r.docx")
            swap = [{"original": "built testers", "rewritten": "built ATE testers"}]
            out = CVOptimizer("k", "m").save_cv_version(f"{d}/r.docx", swap, "Acme", "Test", d)
            self.assertEqual(Document(out).paragraphs[0].text, "Lead: built ATE testers. Austin.")


if __name__ == "__main__":
    unittest.main()
