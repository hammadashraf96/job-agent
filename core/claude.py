"""
One way to ask Claude, shared by the screener and the resume writer.

Credentials: ANTHROPIC_API_KEY if it is set, otherwise the sign-in from `ant auth login`.
"""

import json

import anthropic


def make_client(api_key: str = "") -> anthropic.Anthropic:
    return anthropic.Anthropic(api_key=api_key) if api_key else anthropic.Anthropic()


def problem(client) -> str:
    """Why Claude can't be used, or "" if it can. Listing models is free."""
    try:
        client.models.list(limit=1)
        return ""
    except anthropic.APIConnectionError:
        return "Can't reach Anthropic. Check your internet connection."
    except (anthropic.AuthenticationError, TypeError, anthropic.AnthropicError) as e:
        return f"Claude isn't set up: run `ant auth login`, or set ANTHROPIC_API_KEY. ({type(e).__name__})"


def ask(client, model: str, prompt: str, schema: dict | None = None, effort: str = "medium"):
    """Claude's answer as text, or as data when a JSON schema is given. Raises if the answer isn't complete."""
    output = {"effort": effort}
    if schema:
        output["format"] = {"type": "json_schema", "schema": schema}
    msg = client.beta.messages.create(
        model=model,
        max_tokens=8000,  # thinking counts toward this too
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",  # another model answers if this one declines
        output_config=output,
        messages=[{"role": "user", "content": prompt}],
    )
    if msg.stop_reason != "end_turn":
        raise RuntimeError(f"Claude stopped early: {msg.stop_reason}")
    text = "".join(b.text for b in msg.content if b.type == "text").strip()
    return json.loads(text) if schema else text


def obj(**properties) -> dict:
    return {"type": "object", "properties": properties, "required": list(properties), "additionalProperties": False}
