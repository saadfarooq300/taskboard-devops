"""Pylenium: a wrong login is refused."""
import os

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8080")


def test_wrong_login_is_refused(py):
    py.visit(BASE_URL)
    py.get("#username").type("nobody-here")
    py.get("#password").type("wrong-pass-1")
    py.get("#login").click()
    assert py.get("#message").should().contain_text("Wrong username or password")
