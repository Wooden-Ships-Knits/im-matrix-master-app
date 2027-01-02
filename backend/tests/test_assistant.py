"""The assistant (app/assistant): what it reads, what it may change, and the
conversation, with Claude played by a script of answers."""
import json
import os
from types import SimpleNamespace

import anthropic
import httpx2
import pytest
from fastapi import HTTPException
from psycopg.rows import dict_row

from app import repo
from app.assistant import chat, edits, graph, models, tables, tools
from app.db import pool, transaction
from app.routers import assistant as route

BOSS = {"username": "test-assistant", "role": "superadmin"}


@pytest.fixture(autouse=True)
def no_list(monkeypatch):
    """No test asks Claude, not even for its models."""
    monkeypatch.setattr(chat, "offered", lambda: models.KNOWN)


def style(i, name, season="S27", **more):
    empty = dict.fromkeys(("collection", "smaller_collection", "collection_sy", "base_body",
                           "yarn", "material", "construction", "gauge", "similar_styles"))
    return {"id": i, "name": name, "season": season, "code": f"K58Y{i}", "product_id": i,
            "garment": name, "retail_price": None, **empty, **more}


def sold(i, pieces, start, end, channel="SY"):
    return {"style_id": i, "colour_id": 1, "colour": "RED", "source_color": "RED",
            "channel": channel, "pieces": pieces, "sold_from": start, "sold_to": end}


@pytest.fixture
def g():
    return graph.Graph({
        "styles": [
            style(1, "HEART CREW", collection="SPRING ONE", base_body="STC", retail_price=100,
                  smaller_collection="LOVE, GIFTS"),
            style(2, "HEART CREW", "S26", product_id=1, base_body="STC", retail_price=80),
            style(3, "OWL V", collection="SPRING ONE",
                  similar_styles="S26 HEART CREW\nnot a style\n?")],
        "colours": [
            {"colour_id": 1, "style_id": 1, "colour": "RED", "warehouse": "BOTH"},
            {"colour_id": 2, "style_id": 3, "colour": "Red", "warehouse": "SY ONLY"},
            {"colour_id": 3, "style_id": 3, "colour": "BLUE", "warehouse": None}],
        "yarn_lines": [{"colour_id": c, "line": 1, "yarn": y, "percent": 100, "ends": 1}
                       for c, y in ((1, "YCA RED - 1"), (2, "YCA RED - 1"), (3, "YCA BLUE - 2"))],
        "sizes": [], "measurements": [],
        "sales": [sold(1, 10, "2026-01-01", "2026-12-08"), sold(1, 4, "2026-07-01", "2026-12-08")],
    })


# ---- the graph
def test_links_go_both_ways(g):
    red = g.look("colour:red")
    assert red["links"]["styles"]["count"] == 2
    assert [t["name"] for t in red["links"]["knitted with"]["things"]] == ["YCA RED - 1"]
    assert g.look("yarn:YCA RED - 1")["links"]["styles"]["count"] == 2
    assert {t["season"] for t in g.look("garment:1")["links"]["ran as"]["things"]} == {"S26", "S27"}
    # Two smaller collections in one box, a comma between.
    assert g.look("1")["links"]["smaller collection"]["count"] == 2


def test_a_similar_style_is_the_one_of_that_season(g):
    [there] = g.look("style:3")["links"]["similar to"]["things"]
    assert there["id"] == "style:2"
    assert g.look("style:2")["links"]["named as similar by"]["count"] == 1


def test_find(g):
    assert [t["id"] for t in g.search("crew heart", season="S27")["things"]] == ["style:1"]
    assert g.search("K58Y3")["things"][0]["id"] == "style:3"
    assert "HEART CREW" in g.search("hart crew")["nothing_matched_but_these_are_close"]
    with pytest.raises(LookupError):
        g.look("style:99")
    with pytest.raises(LookupError, match="It has"):
        g.look("style:1", "friends")


def test_a_path_does_not_go_through_a_season(g):
    way = g.connect("style:1", "style:3")
    assert way["linked"] and len(way["steps"]) == 2
    assert all(s["to"]["kind"] != "season" for s in way["steps"])


def test_one_season_to_draw(g, monkeypatch):
    # BLUE and the red yarn meet in S26 only.
    g.rows["colours"].append({"colour_id": 4, "style_id": 2, "colour": "BLUE", "warehouse": None})
    g.rows["yarn_lines"].append({"colour_id": 4, "line": 1, "yarn": "YCA RED - 1",
                                 "percent": 100, "ends": 1})
    every = graph.Graph(g.rows)
    monkeypatch.setattr(graph, "current", lambda: every)
    part = route.linked("S27", BOSS)
    ids = [t["id"] for t in part["things"]]
    links = {frozenset((ids[a], ids[b])) for a, b in part["links"]}
    assert "style:1" in ids and "style:2" not in ids
    assert not {t["kind"] for t in part["things"]} & {"season", "garment"}
    assert frozenset(("colour:RED", "yarn:YCA RED - 1")) in links
    met = frozenset(("colour:BLUE", "yarn:YCA RED - 1"))
    assert met in {frozenset(p) for p in every.pairs()} and met not in links
    assert len(links) == len(part["links"])  # each once, not once from each side
    assert part["whole"] == {"things": len(every.nodes), "links": len(every.pairs())}
    assert route.linked("F30", BOSS)["things"] == []


# ---- the rows
def test_filter_count_and_measure(g):
    got = tables.ask(g, "styles", group_by=["base_body"],
                     measures=[{"how": "average", "field": "retail_price"}])
    assert got["rows"] == [["STC", 2, 90], [None, 1, None]]
    got = tables.ask(g, "colours", "S27", [{"field": "warehouse", "is": "empty"}])
    assert got["rows_matched"] == 1
    assert tables.ask(g, "styles", where=[
        {"field": "season", "is": "equal", "value": ["S26", "F27"]}])["rows_matched"] == 1
    assert tables.ask(g, "styles", where=[
        {"field": "retail_price", "is": "above", "value": "90"}])["rows_matched"] == 1
    # None at all is an answer: nought.
    assert tables.ask(g, "styles", "F28", measures=[
        {"how": "distinct", "field": "name"}])["rows"] == [[0, 0]]
    with pytest.raises(ValueError, match="Its fields"):
        tables.ask(g, "styles", where=[{"field": "colour", "is": "filled"}])
    with pytest.raises(ValueError, match="needs a season"):
        tables.ask(g, "costing")


def test_a_list_cut_in_a_tie_says_so(g):
    def told(**how):
        return tables.ask(g, "styles", sort="retail_price", descending=True, **how).get("not_shown")

    for s in g.rows["styles"]:
        s["retail_price"] = 100
    assert told(limit=1) == "2 more with the same retail_price as the last line." \
                            " A limit of 3 shows them"
    assert told(limit=3) is None
    g.rows["styles"][0]["retail_price"] = 120
    assert told(limit=1) is None
    g.rows["styles"][1]["retail_price"] = g.rows["styles"][2]["retail_price"] = None
    assert told(limit=2) is None  # what is blank is not a tie


def test_overlapping_sales_are_never_added_up(g):
    total = [{"how": "sum", "field": "pieces"}]
    with pytest.raises(ValueError, match="twice"):
        tables.ask(g, "sales", measures=total)
    one = [{"field": "sold_from", "is": "equal", "value": "2026-01-01"}]
    assert tables.ask(g, "sales", where=one, measures=total)["rows"] == [[1, 10]]
    assert len(tables.ask(g, "sales", group_by=["sold_from", "sold_to"],
                          measures=total)["rows"]) == 2


# ---- the tools
def test_the_tools_never_change_by_themselves():
    assert json.dumps(tools.definitions()) == json.dumps(tools.definitions())
    assert {t["name"] for t in tools.definitions()} == set(tools.TOOLS)
    assert all(t["description"] and t["input_schema"]["additionalProperties"] is False
               for t in tools.definitions())


def test_a_wrong_call_is_said_and_not_raised():
    said, wrong = tools.run("find", {"txt": "x"}, BOSS, None)
    assert wrong and "text" in said
    assert tools.run("drop_table", {}, BOSS, None)[1]
    assert tools.run("propose_edits", {"edits": []}, BOSS, None)[1]


# ---- an edit
META = {"collections_by_season": {"S27": ["SPRING ONE", "YR"]}, "contentCodes": [],
        "materials": ["COTTON"], "yarns": ["YCA RED - 1", "YCA BLUE - 2"]}


def stored():
    return {"name": "HEART CREW", "season": "S27", "status": "active", "collection": None,
            "gauge": "3GG", "whs_channel": None, "sell_sy": False, "sell_000": False,
            "image_path": "/a.jpg", "material": None, "version": 1,
            "sizes": [{"size": "S/M", "weight_kg": 0.2, "pcs_per_box": 20},
                      {"size": "M/L", "weight_kg": 0.3, "pcs_per_box": 20}],
            "measurements": [{"pom": "Lebar / Width", "size": "S/M", "value_cm": 50}],
            "operations": [{"code": "LINK", "override": 20}, {"code": "STEAM", "override": None}],
            "colorways": [{"name": "RED", "whs_channel": "BOTH", "bom": [
                {"yarn": "YCA RED - 1", "percent": 100, "ends": 1, "component": None}]}]}


def built(role="superadmin", **edit):
    return edits.payload_of(stored(), edits.StyleEdit(style_id=1, **edit), role, META)


def test_an_edit_sends_whole_lists_with_only_its_own_line_changed():
    got = built(sizes=[{"size": "s/m", "weight_kg": 0.25}])
    assert got == {"sizes": [{"size": "S/M", "weight_kg": 0.25, "pcs_per_box": 20},
                             {"size": "M/L", "weight_kg": 0.3, "pcs_per_box": 20}]}
    # An operation on the season's standard stays on it.
    assert built(minutes=[{"operation": "link", "minutes": 26}]) == {
        "operations": [{"code": "LINK", "minutes": 26}]}
    got = built(measurements=[{"point": "lebar / width", "size": "S/M", "cm": 54},
                              {"point": "Tinggi", "size": "M/L", "cm": 60}])
    assert [m["value_cm"] for m in got["measurements"]] == [54, 60]
    got = built(add_colours=[{"colour": " pure  snow ", "warehouse": "both"}],
                yarns=[{"colour": "Pure Snow", "line": 1, "yarn": "yca blue - 2", "percent": 100}])
    assert got["colorways"][1] == {"name": "PURE SNOW", "whs_channel": "BOTH", "bom": [
        {"yarn": "YCA BLUE - 2", "percent": 100, "ends": None, "component": None}]}
    assert built(set=[{"field": "whs_channel", "value": "SY ONLY"}]) == {
        "sell_sy": True, "sell_000": False}
    assert built(set=[{"field": "gauge", "value": " "}]) == {"gauge": None}


@pytest.mark.parametrize("edit, why", [
    ({"set": [{"field": "name", "value": "X"}]}, "by a person"),
    ({"set": [{"field": "season", "value": "F27"}]}, "by a person"),
    ({"set": [{"field": "image_path", "value": "/b.jpg"}]}, "not a field"),
    ({"set": [{"field": "version", "value": 9}]}, "not a field"),
    ({"set": [{"field": "nope", "value": 1}]}, "not a field"),
    ({"set": [{"field": "sizes", "value": "x"}]}, "is a list"),
    ({"set": [{"field": "collection", "value": "YR"}]}, "not in the app"),
    ({"set": [{"field": "collection", "value": "SPRNG ONE"}]}, "not in the app"),
    ({"set": [{"field": "sell_sy", "value": True}]}, "whs_channel"),
    ({"set": [{"field": "whs_channel", "value": "SHOPIFY"}]}, "not a warehouse"),
    ({"sizes": [{"size": "X/L", "weight_kg": 1}]}, "No size"),
    ({"add_colours": [{"colour": "BLUSH 2"}]}, "without the number|without it"),
    ({"add_colours": [{"colour": "red"}]}, "already"),
    ({"yarns": [{"colour": "RED", "line": 2, "yarn": "YCA NEW - 9"}]}, "not in the app"),
    ({"yarns": [{"colour": "RED", "line": 3, "yarn": "YCA BLUE - 2"}]}, "next one is 2"),
    ({"yarns": [{"colour": "RED", "line": 1, "yarn": ""}]}, "by a person"),
    ({}, "No change"),
])
def test_what_an_edit_may_not_do(edit, why):
    with pytest.raises(edits.Refused, match=why):
        built(**edit)


def test_the_operator_does_not_fill_in_yarn():
    with pytest.raises(edits.Refused, match="operator"):
        built("operator", yarns=[{"colour": "RED", "line": 1, "percent": 50}])


# ---- the conversation
class Block(SimpleNamespace):
    def to_dict(self, mode="json"):
        return dict(self.__dict__)


def answer(*blocks, stop="end_turn"):
    usage = SimpleNamespace(input_tokens=10, output_tokens=5, cache_read_input_tokens=100,
                            cache_creation_input_tokens=0)
    return SimpleNamespace(content=[Block(**b) for b in blocks], stop_reason=stop, usage=usage)


def say(text):
    return {"type": "text", "text": text}


def call(name, given, call_id="t1"):
    return {"type": "tool_use", "id": call_id, "name": name, "input": given}


THOUGHT = {"type": "thinking", "thinking": "", "signature": "s"}


def test_a_turn_another_model_finished_keeps_only_what_can_be_sent_back():
    got = chat._kept(answer(THOUGHT, say("a"), call("find", {}), {"type": "fallback"},
                            {**THOUGHT, "signature": "t"}, say("b")))
    assert [b["type"] for b in got] == ["text", "fallback", "thinking", "text"]
    assert len(chat._kept(answer(THOUGHT, call("find", {})))) == 2


def test_a_link_has_the_name_of_the_style_it_opens(monkeypatch):
    styles = {i: {"id": i, "name": name, "sy_name": sy, "code": f"K58Y{i}"} for i, name, sy in (
        (562, "AIX FAIR ISLE CARDI", None), (7, "AIX FAIR ISLE CARDS", "ISLE CARDI"),
        (81, "OWL V", None), (82, "OWL V", None), (90, "HEART CREW", None))}
    monkeypatch.setattr(graph, "current", lambda: SimpleNamespace(names=styles))
    messages = [chat._question("Style 82?", BOSS, {"page": "/edit/7", "style_id": 7}, []),
                {"role": "assistant", "content": [say("[OWL V](#/edit/5)")]},
                {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "t1", "content":
                 '{"rows": [[562, "AIX FAIR ISLE CARDI"], [81, "OWL V"], [404, "GONE"]]}'}]}]
    for said, shown in (
        ("**[AIX FAIR ISLAND CARDI](#/edit/562)**", "**[AIX FAIR ISLE CARDI](#/edit/562)**"),
        # The number is not one Claude was shown, or it is another style's.
        ("[AIX FAIR ISLE CARDI](#/edit/596)", "[AIX FAIR ISLE CARDI](#/edit/562)"),
        ("[F26 Aix Fair Isle Cardi (S27)](#/edit/81)", "[F26 Aix Fair Isle Cardi (S27)](#/edit/562)"),
        ("[K58Y562](#/edit/7)", "[K58Y562](#/edit/562)"),
        # Two styles by that name, a style gone since, and a number from nowhere.
        ("[OWL V](#/edit/80)", "OWL V"), ("[GONE](#/edit/404)", "GONE"), ("[open](#/edit/90)", "open"),
    ):
        assert chat.named(said, messages) == shown
    for stays in ("[Aix fair isle cardi](#/edit/562)", "[AIX FAIR ISLE CARDI, S27](#/edit/562)",
                  "[ISLE CARDI](#/edit/7)", "[open it](#/edit/7)", "[S27](#/edit/81)",
                  "[HEART CREW](#/edit/90)", "[the board](#/board)", "none"):
        assert chat.named(stays, messages) == stays

    # It comes in pieces that end anywhere, and all of it arrives.
    text = "1 [AIX FAIR ISLAND CARDI](#/edit/562), [S27] a[b] (c)\n[AIX FAIR ISLAND CARDI](#/edit/562)[x"
    for size in range(1, 40):
        def pieces(messages, model, size=size):
            for i in range(0, len(text), size):
                yield text[i:i + size]
            return "the message"

        monkeypatch.setattr(chat, "_round", pieces)
        source, got = chat._said(messages, "haiku"), ""
        try:
            while True:
                got += next(source)["text"]
        except StopIteration as end:
            assert end.value == "the message"
        assert got == text.replace("ISLAND", "ISLE"), size


def test_the_skill_names_only_what_exists():
    skill = chat.SKILL.read_text(encoding="utf-8")
    for name in tools.TOOLS:
        assert f"`{name}`" in skill, name


@pytest.mark.parametrize("status, kind, code, words, said", [
    (402, "billing_error", None, "", "no Claude credit left"),
    (400, "invalid_request_error", None, "Your credit balance is too low.", "no Claude credit left"),
    (400, "invalid_request_error", None, "You have reached your specified API usage limits.",
     "no Claude credit left"),
    (429, "rate_limit_error", "enforced_spend_limit_reached", "", "no Claude credit left"),
    (429, "rate_limit_error", None, "", "busy"),
    (529, "overloaded_error", None, "", "busy"),
    (401, "authentication_error", None, "", "API key"),
    (400, "invalid_request_error", None, "max_tokens: Field required", "could not answer"),
    (404, "not_found_error", None, "model: claude-haiku-5-5", "not available any more"),
])
def test_used_up_credit_is_not_called_busy(status, kind, code, words, said):
    """Asked through the real SDK: it decides which error an answer becomes."""
    error = {"type": kind, "message": words, **({"details": {"error_code": code}} if code else {})}
    client = sdk(lambda _: httpx2.Response(status, json={"type": "error", "error": error}))
    with pytest.raises(anthropic.APIStatusError) as caught:
        client.beta.messages.create(model="any", max_tokens=1,
                                    messages=[{"role": "user", "content": "hi"}])
    assert said in chat._why(caught.value)


def sdk(reply) -> anthropic.Anthropic:
    """The real SDK, with `reply` where Claude would be."""
    return anthropic.Anthropic(api_key="x", max_retries=0, http_client=httpx2.Client(
        transport=httpx2.MockTransport(reply)))


def test_each_model_is_asked_for_what_it_takes(monkeypatch):
    """What goes out, read from the real SDK. The answer to it does not matter."""
    out = []

    def refuse(request):
        out.append((json.loads(request.content), request.headers["anthropic-beta"]))
        return httpx2.Response(400, json={"type": "error", "error": {
            "type": "invalid_request_error", "message": "?"}})

    monkeypatch.setattr(chat, "client", lambda: sdk(refuse))
    old = {**models.KNOWN[0], "id": "claude-haiku-4-5-20251001", "thinks": "enabled", "efforts": (),
           "most": 20_000}
    for model in (*models.KNOWN, old, {**old, "thinks": None}):
        with pytest.raises(anthropic.BadRequestError):
            next(chat._round([{"role": "user", "content": "hi"}], model))
    own = ("model", "thinking", "output_config", "max_tokens", "fallbacks")
    thinks = {"type": "adaptive"}
    assert [tuple(b.get(k) for k in own) for b, _ in out] == [
        # A second try on another model is not for Haiku.
        ("claude-haiku-5-5", thinks, {"effort": "high"}, 32_000, None),
        ("claude-sonnet-5-6", thinks, {"effort": "medium"}, 32_000, "default"),
        ("claude-opus-5-6", thinks, {"effort": "medium"}, 32_000, "default"),
        (old["id"], {"type": "enabled", "budget_tokens": 8_000}, None, 20_000, None),
        (old["id"], None, None, 20_000, None)]
    # But all take a chat in which another one was given that second try, and
    # read the same skill and tools, or the chat could not go on.
    assert {beta for _, beta in out} == {chat.FALLBACK}
    assert len({json.dumps([v for k, v in b.items() if k not in own]) for b, _ in out}) == 1


def listing(*those):
    """Claude's list of models, as its API gives it."""
    data = [{"type": "model", "id": i, "display_name": f"Claude {name}", "line": name.split()[0].lower(),
             "created_at": f"{since}T00:00:00Z", "max_tokens": 64_000, "max_input_tokens": 200_000,
             "capabilities": can} for i, name, since, can in those]
    return httpx2.Response(200, json={"data": data, "has_more": False})


def test_the_models_are_claudes_own_list(monkeypatch):
    yes = {"supported": True}
    new = {"thinking": {"types": {"adaptive": yes, "enabled": {"supported": False}}},
           "effort": {"medium": yes, "high": yes, "max": {"supported": False}}}
    old = {"thinking": {"types": {"adaptive": {"supported": False}, "enabled": yes}}, "effort": None}
    replies = [
        listing(("claude-haiku-4-5-20251001", "Haiku 4.5", "2025-10-15", old),
                ("claude-saga-1", "Saga 1", "2027-05-01", None),
                ("claude-haiku-6", "Haiku 6", "2027-04-01", new),
                ("claude-sonnet-5-6", "Sonnet 5.6", "2026-12-21", new),
                ("claude-haiku-5-5", "Haiku 5.5", "2026-10-07", new)),
        httpx2.Response(500, json={"type": "error", "error": {"type": "api_error", "message": "?"}}),
        listing(("claude-sonnet-7", "Sonnet 7", "2028-01-01", new))]
    client, clock = sdk(lambda _: replies.pop(0)), [1000.0]
    monkeypatch.setattr(models.time, "monotonic", lambda: clock[0])
    models.forget()
    try:
        got = models.listed(lambda: client)
        # The newest of each line, the cheaper line first, then the older ones.
        assert [(m["name"], m["newest"], models.times(m["id"])) for m in got] == [
            ("Haiku 6", True, None), ("Sonnet 5.6", True, 15), ("Saga 1", True, None),
            ("Haiku 5.5", False, 1), ("Haiku 4.5", False, 9)]
        # A new Haiku does not become the one everybody starts on by itself.
        assert models.start(got) == models.START == "claude-haiku-5-5"
        assert [(m["thinks"], m["efforts"]) for m in got if m["line"] != "sonnet"] == [
            ("adaptive", ("medium", "high")), (None, ()), ("adaptive", ("medium", "high")),
            ("enabled", ())]
        # Held for an hour. When it cannot be read, the last one goes on for a while.
        assert models.listed(None) is got
        clock[0] += models.KEEP_SECONDS
        assert models.listed(lambda: client) == got and models.listed(None) == got
        clock[0] += models.AGAIN_SECONDS
        [only] = models.listed(lambda: client)
        assert models.start([only]) == only["id"] == "claude-sonnet-7"
        # Nothing was ever read: the few that are known.
        models.forget()
        assert models.listed(None) is models.KNOWN
    finally:
        models.forget()


def test_only_a_model_on_the_list_is_asked(monkeypatch):
    monkeypatch.setattr(chat, "ready", lambda: True)
    for wrong in ("haiku", "claude-opus-4-1", ["claude-opus-5-6"], 1):
        with pytest.raises(HTTPException) as caught:
            route.ask({"text": "hi", "model": wrong}, BOSS)
        assert caught.value.status_code == 400, wrong
    for right in ("claude-opus-5-6", None, ""):
        assert route.ask({"text": "hi", "model": right}, BOSS).status_code == 200
    given = route.models(BOSS)
    assert given["start"] == given["models"][0]["id"] == "claude-haiku-5-5"
    assert [m["times"] for m in given["models"]] == [1, 15, 30]  # as measured


needs_db = pytest.mark.skipif(os.environ.get("ASSISTANT_DB_TESTS") != "1",
                              reason="set ASSISTANT_DB_TESTS=1 to run against the database")


@needs_db
def test_claude_is_told_the_fields_there_are():
    """The list is written by hand, so that it is the same in every prompt."""
    pool.open(wait=True)
    told = tools.definitions()[list(tools.TOOLS).index("table")]["description"]
    for name in tables.FIELDS:
        [row, *_] = tables.rows_of(graph.current(), name, "S27" if name in tables.SEASONAL else None)
        style = [] if name in ("styles", "costing") else ["style_id", *tables.OF_STYLE]
        assert sorted(row) == sorted([*style, *tables.FIELDS[name].split()]), name
        assert f"{name} ({tables.ABOUT[name]}): style_id, name, " in told
    # The seasons a garment ran in, the oldest first: Spring comes before Fall.
    order = {code: n for n, code in enumerate(f"{s}{y}" for y in range(20, 60) for s in "SF")}
    many = [r for r in graph.current().rows["styles"] if ", " in r["seasons_run"]]
    assert many
    for r in many:
        ran = r["seasons_run"].split(", ")
        assert r["season"] in ran and ran == sorted(set(ran), key=order.get), r["name"]
    # New as the card says it: a garment that runs again later is new all the same.
    assert any(r["new"] for r in many) and not all(r["new"] for r in many)
    for r in graph.current().rows["styles"]:
        assert r["new"] == (r["seasons_run"].split(", ")[0] == r["season"]), r["name"]


def run(sql, args=()):
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, args)
        return cur.fetchall() if cur.description else None


def clear():
    ids = "(SELECT id FROM seasons WHERE code = 'S95')"
    run("DELETE FROM assistant_chats WHERE username LIKE 'test-assistant%%'")
    run("DELETE FROM style_changes WHERE season = 'S95'")
    run(f"DELETE FROM styles WHERE season_id IN {ids}")
    run(f"DELETE FROM products WHERE first_season_id IN {ids}")
    run(f"DELETE FROM collections WHERE season_id IN {ids}")
    run("DELETE FROM seasons WHERE code = 'S95'")
    graph.forget()


@pytest.fixture
def sid():
    """A style in a season of its own, gone afterwards."""
    pool.open(wait=True)
    clear()
    run("INSERT INTO seasons (season_type, year_yy) VALUES ('SPRING', 95)")
    made = repo.save_style({"name": "ASSISTANT TEST CREW", "season": "S95", "status": "active",
                            "collection": "FALL", "total_ends": "1", "notes": "OLD",
                            "colorways": [{"name": "LATTE"}]})
    yield made
    clear()


@pytest.fixture
def claude(monkeypatch):
    """Claude, from a script: each round gives the next answer in the list."""
    script, sent, asked = [], [], []

    def one(messages, model):
        sent.append(json.loads(json.dumps(messages)))
        asked.append(model["name"])
        following = script.pop(0)
        if isinstance(following, Exception):
            raise following
        for b in following.content:
            if b.type == "text":
                yield b.text
        return following

    monkeypatch.setattr(chat, "_round", one)
    return SimpleNamespace(script=script, sent=sent, asked=asked)


def ask(text, chat_id=None, who=BOSS, **more):
    return list(chat.ask(chat_id, text, {"season": "S95"}, who, **more))


def ends(sid, value="9"):
    return {"edits": [{"style_id": sid, "set": [{"field": "total_ends", "value": value}]}]}


@needs_db
def test_nothing_is_saved_until_the_person_says_so(sid, claude):
    claude.script += [answer(THOUGHT, call("propose_edits", ends(sid)), stop="tool_use"),
                      answer(say("Ready to save."))]
    events = ask("ends to 9")
    assert [e["type"] for e in events] == ["chat", "step", "card", "text", "done"]
    card, chat_id = events[2]["card"], events[0]["id"]
    assert card["rows"][0]["changes"] == [{"field": "Total ends", "was": "1", "now": "9"}]
    assert repo.load_style(sid)["total_ends"] == "1"

    # Somebody else's card is not there, and an unanswered one is said to be.
    with pytest.raises(LookupError):
        chat.save(card["id"], {**BOSS, "username": "test-assistant-other"})
    assert chat.save(card["id"], BOSS)["status"] == "saved"
    assert repo.load_style(sid)["total_ends"] == "9"
    [kept] = run("SELECT by, place FROM style_changes WHERE style_id = %s", (sid,))
    assert (kept["by"], kept["place"]) == ("test-assistant", "Assistant")
    with pytest.raises(edits.Refused):
        chat.save(card["id"], BOSS)

    # Claude is told what became of it, once, and gets its own words back whole.
    claude.script += [answer(say("Good.")), answer(say("Yes."))]
    ask("thanks", chat_id)
    ask("and now?", chat_id)
    assert "SAVED" in claude.sent[2][-1]["content"][0]["text"]
    assert "Card" not in claude.sent[3][-1]["content"][0]["text"]
    assert claude.sent[2][1]["content"][0] == THOUGHT
    assert claude.sent[3][:len(claude.sent[2])] == claude.sent[2]
    seen = chat.view(chat_id, BOSS["username"])["turns"]
    assert [t["who"] for t in seen] == ["me", "claude"] * 3
    assert seen[0]["parts"] == [{"text": "ends to 9"}]
    assert seen[1]["parts"][0]["card"]["status"] == "saved"
    with pytest.raises(LookupError):
        chat.view(chat_id, "test-assistant-other")


@needs_db
def test_a_list_that_changed_is_asked_about_again(sid, claude):
    claude.script += [answer(call("propose_edits", ends(sid)), stop="tool_use"),
                      answer(say("Ready."))]
    card = ask("ends to 9")[2]["card"]
    repo.save_style({"total_ends": "4"}, sid)
    again = chat.save(card["id"], BOSS)
    assert again["again"] and again["rows"][0]["changes"][0]["was"] == "4"
    assert repo.load_style(sid)["total_ends"] == "4"
    assert chat.save(card["id"], BOSS)["status"] == "saved"
    assert repo.load_style(sid)["total_ends"] == "9"


@needs_db
def test_a_role_and_a_lock_hold_here_too(sid):
    given = ends(sid)
    said, wrong = tools.run("propose_edits", given, {**BOSS, "role": "operator"}, None)
    assert wrong and "would not be stored" in said
    repo.set_style_lock(sid, True, "test")
    said, wrong = tools.run("propose_edits", given, BOSS, None)
    assert wrong and "locked" in said
    repo.set_style_lock(sid, False, "test")


@needs_db
def test_all_or_none(sid, claude):
    other = repo.save_style({"name": "ASSISTANT SECOND CREW", "season": "S95",
                             "status": "active", "total_ends": "1"})
    two = {"edits": ends(sid)["edits"] + ends(other)["edits"]}
    claude.script += [answer(call("propose_edits", two), stop="tool_use"), answer(say("Ready."))]
    card = ask("both")[2]["card"]
    assert len(card["rows"]) == 2
    plans = edits.preview_all([edits.StyleEdit(**e) for e in two["edits"]], "superadmin")
    plans[1]["payload"] = {"total_ends": "9", "season": "NOT A SEASON"}
    with pytest.raises(Exception):
        edits.save(plans, BOSS, lambda conn: chat._answer(conn, card["id"], "saved"))
    assert repo.load_style(sid)["total_ends"] == "1"
    assert run("SELECT status FROM assistant_cards WHERE id = %s", (card["id"],))[0][
        "status"] == "waiting"


@needs_db
def test_a_failed_question_leaves_the_chat_as_it_was(sid, claude):
    claude.script += [answer(say("Hello."))]
    chat_id = ask("hi")[0]["id"]
    claude.script += [answer(call("propose_edits", ends(sid)), stop="tool_use"),
                      answer(stop="refusal")]
    assert ask("ends to 9", chat_id)[-1]["type"] == "error"
    assert len(chat.view(chat_id, BOSS["username"])["turns"]) == 2
    assert run("SELECT 1 FROM assistant_cards WHERE chat_id = %s", (chat_id,)) == []
    claude.script += [RuntimeError("secret detail")]
    last = ask("again", chat_id)[-1]
    assert last["type"] == "error" and "secret" not in last["message"]


@needs_db
def test_another_model_takes_the_chat_over_whole(sid, claude, monkeypatch):
    claude.script += [answer(THOUGHT, call("find", {"text": "crew"}), stop="tool_use"),
                      answer(THOUGHT, say("Found it.")), answer(say("Yes.")), answer(say("Yes."))]
    chat_id = ask("find it")[0]["id"]
    ask("sure?", chat_id, model_id="claude-opus-5-6")
    ask("and now?", chat_id)
    assert claude.asked == ["Haiku 5.5", "Haiku 5.5", "Opus 5.6", "Haiku 5.5"]
    # Thinking and lookups too: Claude leaves out what the new model cannot read.
    for earlier, later in zip(claude.sent, claude.sent[1:]):
        assert later[:len(earlier)] == earlier
    assert claude.sent[2][1]["content"][0] == THOUGHT
    # An older model has less room, and one that is gone is said to be.
    small = {**models.KNOWN[0], "id": "small", "room": 200_000}
    monkeypatch.setattr(chat, "offered", lambda: [*models.KNOWN, small])
    run("UPDATE assistant_chats SET context_tokens = 170000 WHERE id = %s", (chat_id,))
    assert "full" in ask("more?", chat_id, model_id="small")[-1]["message"]
    assert ask("more?", chat_id, model_id="gone")[-1]["message"] == chat.GONE
    claude.script += [answer(say("Yes."))]
    assert ask("more?", chat_id)[-1]["type"] == "done"


@needs_db
def test_an_answer_that_was_only_thought_is_not_an_answer(sid, claude):
    claude.script += [answer(THOUGHT), answer(call("propose_edits", ends(sid)), stop="tool_use"),
                      answer(THOUGHT)]
    assert ask("hi")[-1] == {"type": "error", "message": "Claude could not answer. Try again."}
    # A list to save says enough by itself.
    assert [e["type"] for e in ask("ends to 9")] == ["chat", "step", "card", "done"]


@needs_db
def test_an_older_skill_sends_the_words_alone(sid, claude):
    claude.script += [answer(THOUGHT, call("find", {"text": "crew"}), stop="tool_use"),
                      answer(THOUGHT, say("Found it.")), answer(say("Yes."))]
    chat_id = ask("find it")[0]["id"]
    run("UPDATE assistant_chats SET made_with = 'before' WHERE id = %s", (chat_id,))
    ask("sure?", chat_id)
    before = claude.sent[-1][:-1]
    assert [m["role"] for m in before] == ["user", "assistant"]
    assert {b["type"] for m in before for b in m["content"]} == {"text"}
