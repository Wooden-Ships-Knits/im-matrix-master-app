"""PDM's error shape (spec §5): {error}, plus a code where the page acts on it."""
import asyncio
import json

from fastapi import HTTPException

from app.main import http_error


def body(exc):
    return json.loads(asyncio.run(http_error(None, exc)).body)


def test_an_error_with_a_code_keeps_its_shape():
    detail = {"error": "Another job is running", "code": "job_running"}
    assert body(HTTPException(409, detail)) == detail


def test_a_plain_message_is_still_wrapped():
    assert body(HTTPException(404, "No such style")) == {"error": "No such style"}
