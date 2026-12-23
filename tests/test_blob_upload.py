import asyncio
import base64
import hashlib
import hmac
import json
import os
import time
import unittest
from unittest.mock import patch

from blob_upload import (
    _create_client_token,
    _media_types_for_path,
    handle_blob_upload,
)


class JsonRequest:
    def __init__(self, value):
        self.value = value

    async def json(self):
        return self.value


class BlobUploadTokenTests(unittest.TestCase):
    def test_only_supported_media_paths_receive_tokens(self):
        path = "afci-uploads/123e4567-e89b-12d3-a456-426614174000/clip.mp4"

        self.assertEqual(_media_types_for_path(path), ["video/mp4"])
        self.assertIsNone(_media_types_for_path("afci-uploads/../clip.mp4"))
        self.assertIsNone(
            _media_types_for_path(
                "afci-uploads/123e4567-e89b-12d3-a456-426614174000/document.pdf"
            )
        )

    def test_client_token_is_scoped_and_signed(self):
        path = "afci-uploads/123e4567-e89b-12d3-a456-426614174000/clip.mp4"
        read_write_token = "vercel_blob_rw_store_id_secret"

        client_token = _create_client_token(
            path, ["video/mp4"], read_write_token
        )
        self.assertTrue(client_token.startswith("vercel_blob_client_store_"))

        encoded = client_token.rsplit("_", 1)[1]
        signature, encoded_payload = base64.b64decode(encoded).decode("ascii").split(
            ".", 1
        )
        expected_signature = hmac.new(
            read_write_token.encode(),
            encoded_payload.encode(),
            hashlib.sha256,
        ).hexdigest()
        payload = json.loads(base64.b64decode(encoded_payload))

        self.assertEqual(signature, expected_signature)
        self.assertEqual(payload["pathname"], path)
        self.assertEqual(payload["allowedContentTypes"], ["video/mp4"])
        self.assertEqual(payload["maximumSizeInBytes"], 5 * 1024**4)
        self.assertEqual(payload["ttlDays"], 1)
        self.assertGreater(payload["validUntil"], int(time.time() * 1000))

    def test_upload_route_returns_scoped_token_and_rejects_bad_paths(self):
        event = {
            "type": "blob.generate-client-token",
            "payload": {
                "pathname": (
                    "afci-uploads/123e4567-e89b-12d3-a456-426614174000/clip.mp4"
                )
            },
        }
        with patch.dict(
            os.environ,
            {"BLOB_READ_WRITE_TOKEN": "vercel_blob_rw_store_id_secret"},
        ):
            response = asyncio.run(handle_blob_upload(JsonRequest(event)))
        self.assertEqual(response.status_code, 200)
        self.assertTrue(
            json.loads(response.body)["clientToken"].startswith(
                "vercel_blob_client_store_"
            )
        )

        event["payload"]["pathname"] = (
            "afci-uploads/123e4567-e89b-12d3-a456-426614174000/file.pdf"
        )
        response = asyncio.run(handle_blob_upload(JsonRequest(event)))
        self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main()
