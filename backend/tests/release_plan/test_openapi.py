"""The Swagger for /api/v1/release-plan: what the Blast Planner team reads."""
from app.main import app
from app.release_plan.openapi import v1_document


def op():
    return app.openapi()["paths"]["/api/v1/release-plan"]["get"]


def schema(name):
    return app.openapi()["components"]["schemas"][name]


def test_the_endpoint_is_documented_with_its_parameters_and_answers():
    o = op()
    assert {p["name"] for p in o["parameters"]} == {"from", "to"}
    assert {"200", "401", "404", "422"} <= set(o["responses"])
    ok = o["responses"]["200"]["content"]["application/json"]
    assert ok["schema"]["$ref"].endswith("/ReleasePlan")
    assert ok["example"]["releases"][0]["calendar_id"] == "4675"
    assert ok["example"]["releases"][0]["styles"][0]["release_collection"] == "AMERICANA"


def test_the_bearer_token_is_asked_for():
    assert {"HTTPBearer": []} in op()["security"]
    assert app.openapi()["components"]["securitySchemes"]["HTTPBearer"]["scheme"] == "bearer"


def test_every_field_the_contract_promises_is_in_the_schema():
    assert set(schema("ReleasePlan")["properties"]) == {
        "generated_at", "synced_at", "date_time_zone", "releases"}
    assert set(schema("Release")["properties"]) == {
        "id", "season", "name", "calendar_id", "collections", "date", "end_date",
        "tentative", "cancelled", "styles"}
    assert set(schema("Style")["properties"]) == {
        "style_id", "name", "collection", "slot", "release_collection", "photo_url",
        "release_photo", "colors", "double_photos"}
    assert set(schema("Colour")["properties"]) == {"name", "photo_url"}
    assert set(schema("DoublePhoto")["properties"]) == {"photo_url", "shoot", "colours", "with"}
    assert set(schema("DoubleWith")["properties"]) == {"style_id", "name", "colours"}
    assert set(schema("Error")["properties"]["error"]["$ref"].split("/")[-1:]) == {"ErrorDetail"}


def test_the_document_for_the_blast_planner_holds_only_v1():
    doc = v1_document()
    assert list(doc["paths"]) == ["/api/v1/release-plan"]
    assert doc["info"]["title"] == "PDM release plan API"
    assert {"ReleasePlan", "Release", "Style", "Colour", "DoublePhoto", "DoubleWith", "Error",
            "ErrorDetail"} <= set(doc["components"]["schemas"])
    assert "HTTPBearer" in doc["components"]["securitySchemes"]
    # Nothing of the rest of PDM leaks into it.
    assert not any(n.startswith(("Body_", "HTTPValidation")) for n in doc["components"]["schemas"])
