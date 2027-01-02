"""Configuration, read from the environment.

The database connection is held as separate parts rather than one URL. A
password is not URL-safe: a "/" in one terminates the URL's authority section
and the host then parses as the database name. See backend.md §9.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    postgres_host: str = "db"
    postgres_port: int = 5432
    postgres_db: str = "im_master"
    postgres_user: str = "im_master"
    postgres_password: str = ""

    # Who may write. The password never reaches the browser — the browser
    # sends a password and gets a token back, so changing it is an .env edit
    # and a restart rather than a rebuild.
    app_password: str = "operator123"

    @property
    def app_password_is_the_example(self) -> bool:
        """Nobody has chosen one: this file's, which .env.example has too."""
        return self.app_password in ("", type(self).model_fields["app_password"].default)

    # How long a signed-in session lasts before it has to be entered again.
    session_hours: int = 12

    # Standing tokens that may READ the API and nothing else.
    #
    # For another system rather than a person at a browser: a session token
    # is signed with the password and dies in session_hours, which is right
    # for somebody who can sign in again and useless for a nightly sync.
    # These do not expire. They are revoked by taking one out and restarting
    # — the app reads this at startup, so a removed token is dead the moment
    # the container comes back.
    #
    # One entry per consumer, "<label>:<secret>", comma-separated, and the
    # whole entry is what that consumer sends:
    #
    #     READ_TOKENS=blast-planner:<secret>,other-system:<secret>
    #
    # The label is there so one consumer can be cut off without changing
    # anybody else's token, and so what gets written down in a ticket is the
    # label and not the secret.
    read_tokens: str = ""

    # The time test's token, "<label>:<secret>". It writes the Actual minutes
    # and weight it measured (/api/time-test, app/time_test.py) and opens
    # nothing else: not one read, not one other write. Not an entry of
    # READ_TOKENS, so a reader can never write with what it was given.
    # Empty = that door is shut.
    time_test_token: str = ""

    # True on a developer's machine, false on the VM. The two sites look
    # identical, and only one of them is the one people rely on — so the
    # difference has to be visible rather than remembered.
    # Named app_dev, not dev: pydantic maps the field name to the variable, so
    # this reads APP_DEV — beside APP_PASSWORD, and specific enough not to
    # collide with whatever else sets DEV in a shell.
    app_dev: bool = False

    max_upload_mb: int = 8
    upload_dir: str = "/app/data/uploads"

    # Photo Station's installers (routers/downloads.py). A folder on the
    # machine, mounted read-only; empty, and the page says there are none yet.
    downloads_dir: str = "/app/downloads"

    # Photos in Cloud Storage instead of the uploads volume. Empty and
    # nothing changes: the app keeps the files on disk and serves them
    # itself, which is what a machine with no credentials should do.
    # Set them and /uploads/<name> redirects to a signed link instead
    # (app/photos.py). The key is a service account's own JSON, because
    # signing a URL needs a private key and not merely permission.
    gcs_bucket: str = ""
    gcs_credentials: str = ""

    # The release plan (app/release_plan). The sheet is read as a service
    # account: this key, or the photos' GCS_CREDENTIALS when it is empty —
    # the same pdm-photos account, so there is no second key to look after.
    # The Marketing Calendar is optional: with no URL the sync uses the
    # sheet's dates alone. PUBLIC_URL makes /api/v1's photo links absolute
    # for the Blast Planner; empty, they stay /uploads/… paths.
    release_plan_credentials: str = ""
    # Which sheet holds each season's release plan, set here rather than
    # pasted into the page: "S27:<spreadsheet id>,F27:<spreadsheet id>".
    # A season without one is synced from the Marketing Calendar alone —
    # its releases, with no styles in them.
    release_plan_sheets: str = ""
    # Master Data (app/master_data.py): the MASTER DATA PLANNING spreadsheet,
    # a tab per season, read with the release plan's account. Empty: the page
    # shows the app's own data alone.
    master_data_sheet: str = "1u-Nk4CSmBjSFtopVXIsssVPsw9YRZJb2woHP9YLW3j0"
    # The assistant (app/assistant): a key from the Claude Console, paid by the
    # Claude plan's monthly API credits (docs/usage.md, "Ask Claude"). Empty:
    # the app runs as before and the chat says it is not set up.
    anthropic_api_key: str = ""
    # How often the release plan syncs by itself, in minutes: the calendar,
    # the sheets and the photo list, for every season in RELEASE_PLAN_SHEETS
    # or synced before. 0 turns it off and leaves only the Sync button.
    release_plan_sync_minutes: int = 5

    # Dropbox, where the shoot's photos are: the release plan takes its
    # double photos (two people, two or more styles; a "D" in the file name)
    # from the season's folder. An app key, its secret and a refresh token —
    # the app gets a fresh access token itself, so nothing here expires.
    # The root is the Photos shared folder ("/Web Admin/Photos"), by its
    # namespace id so it does not depend on whose Dropbox mounts it where.
    # Empty key: no Dropbox, and no double photos.
    dropbox_app_key: str = ""
    dropbox_app_secret: str = ""
    dropbox_refresh_token: str = ""
    dropbox_photos_root: str = "ns:1935628336"
    # How many new double photos one sync copies into the bucket; the rest
    # wait for the next. 0: they are found and counted, and not copied.
    release_plan_doubles_per_sync: int = 60
    marketing_calendar_url: str = ""
    marketing_calendar_token: str = ""
    public_url: str = ""

    # Sales fetching. Empty by default so the app still starts without them —
    # only a sales fetch fails, and it says which one is missing.
    salesforce_username: str = ""
    salesforce_password: str = ""
    salesforce_security_token: str = ""
    shopify_store: str = ""
    shopify_api_version: str = "2026-01"
    shopify_access_token: str = ""
    shopify_client_id: str = ""
    shopify_client_secret: str = ""

    @property
    def read_token_entries(self) -> list[str]:
        """The read-only tokens, as the consumers send them."""
        return [t.strip() for t in self.read_tokens.split(",") if t.strip()]

    @property
    def release_plan_sheet_map(self) -> dict[str, str]:
        """{season code: spreadsheet id} from RELEASE_PLAN_SHEETS."""
        out = {}
        for entry in self.release_plan_sheets.split(","):
            code, _, sheet = entry.strip().partition(":")
            if code.strip() and sheet.strip():
                out[code.strip().upper()] = sheet.strip()
        return out

    @property
    def conninfo(self) -> dict:
        """Connection parts for psycopg — never assembled into a URL."""
        return {
            "host": self.postgres_host,
            "port": self.postgres_port,
            "dbname": self.postgres_db,
            "user": self.postgres_user,
            "password": self.postgres_password,
        }


settings = Settings()
