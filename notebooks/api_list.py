"""Write docs/api.md from the running app's OpenAPI schema.

    notebooks/run.sh api_list.py [http://127.0.0.1:8085] [docs/api.md]

FastAPI already serves Swagger at /docs and the schema at
/openapi.json, which is the live truth and needs no file. This writes
the same thing down anyway, for three reasons: /docs is not reachable
from outside the machine (the backend is published on loopback only),
a Markdown file can be read in a pull request, and `grep` finds an
endpoint faster than a browser does.

Generated, never edited by hand — the schema is the source, and a
hand-kept list is a list that lies by the second week.
"""
import json
import sys
import urllib.request
from pathlib import Path

ORDER = ['auth', 'meta', 'styles', 'matrix', 'colors', 'checklist',
         'sales', 'reports']


def main() -> None:
    base = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8085')
    out = Path(sys.argv[2] if len(sys.argv) > 2 else 'docs/api.md')

    with urllib.request.urlopen(f'{base}/openapi.json') as r:
        spec = json.load(r)

    # One row per operation, grouped by the tag its router carries.
    groups: dict[str, list[dict]] = {}
    for path, methods in spec['paths'].items():
        for verb, op in methods.items():
            tag = (op.get('tags') or ['other'])[0]
            params = [p['name'] for p in op.get('parameters', [])
                      if p.get('in') == 'query']
            body = 'body' if op.get('requestBody') else ''
            groups.setdefault(tag, []).append({
                'verb': verb.upper(),
                'path': path,
                'what': (op.get('summary')
                         or (op.get('description') or '').strip().split('\n')[0]
                         or op.get('operationId', '')),
                'takes': ', '.join([*params, body]).strip(', '),
            })

    total = sum(len(v) for v in groups.values())
    lines = [
        '# The API',
        '',
        f"**Generated** from the running app's OpenAPI schema — "
        f'`notebooks/run.sh api_list.py`. {total} endpoints.',
        '',
        'Live and always current, on whichever machine is running it:',
        '',
        '| | |',
        '|---|---|',
        '| Swagger UI | `http://127.0.0.1:8085/docs` |',
        '| ReDoc | `http://127.0.0.1:8085/redoc` |',
        '| The schema | `http://127.0.0.1:8085/openapi.json` |',
        '',
        'On the VM the backend is published on loopback only, so those',
        'are reachable over an SSH tunnel and not from the web:',
        '',
        '```sh',
        'ssh -N -L 8180:127.0.0.1:8180 reports-vm   # then /docs on :8180',
        '```',
        '',
        '**Every endpoint below needs a bearer token**, reads included.',
        'Three exceptions, and only three: `/api/auth/*`, because there would',
        'be no way to sign in; `GET /api/health`, which the dev banner reads',
        'before anybody has; and `GET /api/downloads/file/*`, which a browser',
        'saves by itself, so its address carries a signed ticket instead',
        '(main.py, OPEN_PATHS / OPEN_EXACT).',
        '',
        'Three kinds of token, all sent as `Authorization: Bearer <token>`:',
        '',
        '| | |',
        '|---|---|',
        '| operator | `POST /api/auth/login` with the team password. Reads'
        ' and writes. Expires in `SESSION_HOURS`. |',
        '| guest | `POST /api/auth/guest`, no password. Reads; every write'
        ' is 403. Expires the same way. |',
        '| read-only | an entry in `READ_TOKENS`, for another system that'
        ' syncs. Reads; every write is 403. Never expires — revoked by'
        ' removing the entry and restarting. |',
        '',
        'Without one, a read is `401 {"error": "Sign in to read this"}`.',
        '',
    ]

    for tag in [*ORDER, *(t for t in sorted(groups) if t not in ORDER)]:
        rows = groups.get(tag)
        if not rows:
            continue
        lines += [f'## {tag}', '', '| | Endpoint | What it does | Takes |',
                  '|---|---|---|---|']
        for row in sorted(rows, key=lambda r: (r['path'], r['verb'])):
            what = row['what'].replace('|', '\\|')
            lines.append(f"| `{row['verb']}` | `{row['path']}` | {what} "
                         f"| {row['takes'] or '—'} |")
        lines.append('')

    out.write_text('\n'.join(lines))
    print(f'{total} endpoints -> {out}')


if __name__ == '__main__':
    main()
