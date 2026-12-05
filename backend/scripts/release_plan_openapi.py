"""Print the Swagger (OpenAPI) for /api/v1/release-plan, as YAML.

    docker compose exec -T backend python -m scripts.release_plan_openapi \\
        > docs/release-plan-openapi.yaml

The document is cut from the app's own OpenAPI (app/release_plan/openapi.py),
so run this again after changing the endpoint; test_openapi.py says what it
must hold.
"""
import sys

import yaml

from app.release_plan.openapi import v1_document


def _text(dumper, value):
    """Multi-line text as a `|` block, so the description reads as written."""
    style = "|" if "\n" in value else None
    return dumper.represent_scalar("tag:yaml.org,2002:str", value, style=style)


yaml.SafeDumper.add_representer(str, _text)

if __name__ == "__main__":
    yaml.safe_dump(v1_document(), sys.stdout, sort_keys=False, allow_unicode=True, width=100)
