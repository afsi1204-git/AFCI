from pathlib import Path

import streamlit as st
from starlette.routing import Route

from blob_upload import handle_blob_upload


app = st.App(
    str(Path(__file__).with_name("app.py").resolve()),
    routes=[Route("/api/blob-upload", handle_blob_upload, methods=["POST"])],
)
