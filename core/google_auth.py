"""
Google OAuth helper.
Handles "Sign in with Google" / "Continue with Google" flows on any site.

Flow:
1. Look for a Google sign-in button on the current page
2. Click it — this opens a Google accounts popup or redirects
3. If a popup opens: find the right Google account, click it
4. Wait for the redirect back to the original site
5. If no account is pre-signed-in: fill email then password
"""

import asyncio
import logging
from playwright.async_api import Page, BrowserContext, TimeoutError as PWTimeout

logger = logging.getLogger(__name__)

# Selectors that indicate a "Sign in with Google" button
GOOGLE_BTN_SELECTORS = [
    "button:has-text('Continue with Google')",
    "a:has-text('Continue with Google')",
    "button:has-text('Sign in with Google')",
    "a:has-text('Sign in with Google')",
    "div[data-provider='google']",
    "[aria-label*='Google' i]",
    "button:has-text('Google')",
    ".social-login-google",
    "[class*='google-login' i]",
    "[class*='googleLogin' i]",
    "button[data-testid*='google' i]",
]


async def click_google_signin(page: Page, context: BrowserContext,
                               google_email: str, google_password: str) -> bool:
    """
    Find and click a Google sign-in button on the current page.
    Handles both popup and redirect flows.
    Returns True on success.
    """
    # Find the Google button
    google_btn = None
    for sel in GOOGLE_BTN_SELECTORS:
        try:
            google_btn = await page.query_selector(sel)
            if google_btn:
                logger.info("Found Google sign-in button: %s", sel)
                break
        except Exception:
            continue

    if not google_btn:
        logger.debug("No Google sign-in button found on %s", page.url)
        return False

    # Try popup approach first
    try:
        async with context.expect_page(timeout=5000) as popup_info:
            await google_btn.click()
        popup = await popup_info.value
        await popup.wait_for_load_state("domcontentloaded", timeout=10_000)
        logger.info("Google OAuth popup opened: %s", popup.url)
        success = await _handle_google_popup(popup, google_email, google_password)
        if success:
            # Wait for main page to update (redirect back)
            try:
                await page.wait_for_load_state("networkidle", timeout=15_000)
            except Exception:
                pass
        return success

    except PWTimeout:
        # No popup opened — button may have triggered a redirect instead
        logger.info("No popup — waiting for redirect flow")
        await google_btn.click()
        await asyncio.sleep(2)

        # Check if we're now on a Google accounts page
        if "accounts.google.com" in page.url:
            return await _handle_google_popup(page, google_email, google_password)

        # Otherwise wait for redirect back
        try:
            await page.wait_for_load_state("networkidle", timeout=15_000)
            return True
        except Exception:
            return False


async def _handle_google_popup(popup: Page, email: str, password: str) -> bool:
    """
    Fill out the Google sign-in form in the given page/popup.
    Handles: account chooser → email entry → password entry.
    """
    try:
        await popup.wait_for_load_state("domcontentloaded", timeout=10_000)
        await asyncio.sleep(1)

        url = popup.url

        # ── Account Chooser ────────────────────────────────────────────────
        # If the user is already signed into Google, there will be an account list
        if "accounts.google.com" in url:
            # Try clicking the matching account
            account_btn = await popup.query_selector(
                f"[data-email='{email}'], "
                f"div:has-text('{email}')"
            )
            if account_btn:
                logger.info("Clicking existing Google account: %s", email)
                await account_btn.click()
                await asyncio.sleep(2)
                await popup.wait_for_load_state("domcontentloaded", timeout=10_000)
                # If we're done, the popup will close or redirect
                if "accounts.google.com" not in popup.url:
                    return True
            else:
                # No matching account found — try "Use another account"
                other = await popup.query_selector(
                    "li:has-text('Use another account'), div:has-text('Use another account')"
                )
                if other:
                    await other.click()
                    await asyncio.sleep(1)

        # ── Email Step ─────────────────────────────────────────────────────
        email_input = await popup.query_selector(
            "input[type='email'], input[name='identifier']"
        )
        if email_input:
            logger.info("Filling Google email…")
            await email_input.fill(email)
            # Click Next
            next_btn = await popup.query_selector(
                "#identifierNext, button:has-text('Next')"
            )
            if next_btn:
                await next_btn.click()
            await asyncio.sleep(2)

        # ── Password Step ──────────────────────────────────────────────────
        pwd_input = await popup.query_selector(
            "input[type='password'], input[name='Passwd']"
        )
        if pwd_input:
            logger.info("Filling Google password…")
            await pwd_input.fill(password)
            next_btn = await popup.query_selector(
                "#passwordNext, button:has-text('Next')"
            )
            if next_btn:
                await next_btn.click()
            await asyncio.sleep(3)

        # ── 2-Step Verification / Consent ─────────────────────────────────
        # If Google asks for 2FA or consent, we must wait for the user
        if "accounts.google.com" in popup.url:
            body = (await popup.inner_text("body")).lower()
            if "2-step" in body or "verify" in body or "phone" in body or "authenticator" in body:
                logger.warning("Google 2FA required. Waiting up to 3 minutes for user to complete…")
                for _ in range(36):  # 36 × 5s = 3 minutes
                    await asyncio.sleep(5)
                    if "accounts.google.com" not in popup.url:
                        break

        return True

    except Exception as e:
        logger.error("_handle_google_popup error: %s", e)
        return False


async def try_google_signin_on_page(page: Page, context: BrowserContext,
                                     google_email: str, google_password: str) -> bool:
    """
    Convenience: check if the current page has a Google sign-in option and use it.
    Returns True if Google sign-in was successfully used, False if not available.
    """
    for sel in GOOGLE_BTN_SELECTORS:
        el = await page.query_selector(sel)
        if el:
            return await click_google_signin(page, context, google_email, google_password)
    return False
