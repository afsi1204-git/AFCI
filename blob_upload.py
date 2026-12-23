from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import time
from pathlib import PurePosixPath

from starlette.requests import Request
from starlette.responses import JSONResponse


_MEDIA_TYPES = {
    ".bmp": ["image/bmp", "image/x-ms-bmp"],
    ".jpg": ["image/jpeg"],
    ".jpeg": ["image/jpeg"],
    ".png": ["image/png"],
    ".webp": ["image/webp"],
    ".mp4": ["video/mp4"],
    ".webm": ["video/webm"],
    ".mov": ["video/quicktime"],
    ".m4v": ["video/mp4", "video/x-m4v"],
}
_MAX_UPLOAD_BYTES = 5 * 1024**4
_UUID_PATTERN = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
)
_FILENAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,179}$")


def _media_types_for_path(pathname: object) -> list[str] | None:
    if not isinstance(pathname, str) or len(pathname) > 950 or "\\" in pathname:
        return None

    parts = pathname.split("/")
    if (
        len(parts) != 3
        or parts[0] != "afci-uploads"
        or not _UUID_PATTERN.fullmatch(parts[1])
        or not _FILENAME_PATTERN.fullmatch(parts[2])
    ):
        return None

    return _MEDIA_TYPES.get(PurePosixPath(parts[2]).suffix.lower())


def _create_client_token(pathname: str, media_types: list[str], read_write_token: str) -> str:
    token_parts = read_write_token.split("_")
    if (
        len(token_parts) < 5
        or token_parts[:3] != ["vercel", "blob", "rw"]
        or not token_parts[3]
    ):
        raise ValueError("The Blob read-write token is invalid.")

    token_payload = json.dumps(
        {
            "pathname": pathname,
            "allowedContentTypes": media_types,
            "maximumSizeInBytes": _MAX_UPLOAD_BYTES,
            "addRandomSuffix": True,
            "ttlDays": 1,
            "validUntil": int(time.time() * 1000) + 30_000,
        },
        separators=(",", ":"),
    )
    encoded_payload = base64.b64encode(token_payload.encode("utf-8")).decode("ascii")
    signature = hmac.new(
        read_write_token.encode("utf-8"),
        encoded_payload.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    encoded_client_token = base64.b64encode(
        f"{signature}.{encoded_payload}".encode("ascii")
    ).decode("ascii")
    return f"vercel_blob_client_{token_parts[3]}_{encoded_client_token}"


async def handle_blob_upload(request: Request) -> JSONResponse:
    try:
        event = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JSONResponse({"error": "Request body must be valid JSON."}, status_code=400)

    if not isinstance(event, dict) or event.get("type") != "blob.generate-client-token":
        return JSONResponse({"error": "Unsupported Blob upload request."}, status_code=400)

    payload = event.get("payload")
    pathname = payload.get("pathname") if isinstance(payload, dict) else None
    media_types = _media_types_for_path(pathname)
    if media_types is None:
        return JSONResponse({"error": "Unsupported media filename or upload path."}, status_code=400)

    read_write_token = os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip()
    if not read_write_token:
        return JSONResponse({"error": "Vercel Blob storage is not configured."}, status_code=503)

    try:
        client_token = _create_client_token(pathname, media_types, read_write_token)
    except ValueError as error:
        return JSONResponse({"error": str(error)}, status_code=503)

    return JSONResponse(
        {"type": "blob.generate-client-token", "clientToken": client_token}
    )
