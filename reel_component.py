from pathlib import Path

import streamlit as st


_COMPONENT_DIRECTORY = Path(__file__).parent

splash_screen = st.components.v2.component(
    "afci_video_maker_splash",
    html=(_COMPONENT_DIRECTORY / "splash.html").read_text(encoding="utf-8"),
    css=(_COMPONENT_DIRECTORY / "splash.css").read_text(encoding="utf-8"),
    js=(_COMPONENT_DIRECTORY / "splash.js").read_text(encoding="utf-8"),
)

reel_player = st.components.v2.component(
    "ascii_motion_reel",
    html=(_COMPONENT_DIRECTORY / "reel.html").read_text(encoding="utf-8"),
    css=(_COMPONENT_DIRECTORY / "reel.css").read_text(encoding="utf-8"),
    js=(_COMPONENT_DIRECTORY / "reel.js").read_text(encoding="utf-8"),
)

blob_uploader = st.components.v2.component(
    "afci_blob_uploader",
    html=(_COMPONENT_DIRECTORY / "blob_upload.html").read_text(encoding="utf-8"),
    css=(_COMPONENT_DIRECTORY / "blob_upload.css").read_text(encoding="utf-8"),
    js=(_COMPONENT_DIRECTORY / "blob_upload.js").read_text(encoding="utf-8"),
)
