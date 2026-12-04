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

    # True on a developer's machine, false on the VM. The two sites look
    # identical, and only one of them is the one people rely on — so the
    # difference has to be visible rather than remembered.
    # Named app_dev, not dev: pydantic maps the field name to the variable, so
    # this reads APP_DEV — beside APP_PASSWORD, and specific enough not to
    # collide with whatever else sets DEV in a shell.
    app_dev: bool = False

    max_upload_mb: int = 8
    upload_dir: str = "/app/data/uploads"

    # Photos in Cloud Storage instead of the uploads volume. Empty and
    # nothing changes: the app keeps the files on disk and serves them
    # itself, which is what a machine with no credentials should do.
    # Set them and /uploads/<name> redirects to a signed link instead
    # (app/photos.py). The key is a service account's own JSON, because
    # signing a URL needs a private key and not merely permission.
    gcs_bucket: str = ""
    gcs_credentials: str = ""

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

    # The Salesforce upload (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.4):
    # the batch store, one folder per season (F27/, F27 SWATCH/), on the named
    # volume im2sf-data. The engine's own settings — IM2SF_UPLOADS_ENABLED,
    # IM2SF_TARGET, IM2SF_SF_*, IM2SF_SEASONS_DIR — are read by backend/im2sf
    # from the environment on every call, not here: the upload hold has to
    # follow the environment, never a copy made at startup.
    im2sf_data_dir: str = "/app/data/im2sf"
    # The biggest IM workbook the upload section takes (spec §9: 422 above it).
    im2sf_max_im_mb: int = 32

    @property
    def read_token_entries(self) -> list[str]:
        """The read-only tokens, as the consumers send them."""
        return [t.strip() for t in self.read_tokens.split(",") if t.strip()]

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
