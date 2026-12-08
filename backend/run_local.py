"""Local development runner for FastAPI backend on Windows."""

import asyncio
import os
import sys

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    import uvicorn.loops.asyncio

    uvicorn.loops.asyncio.asyncio_loop_factory = (
        lambda use_subprocess=False: asyncio.SelectorEventLoop
    )

import uvicorn

if __name__ == "__main__":
    host = os.environ.get("SWASTHYASETU_BACKEND_HOST", "127.0.0.1")
    port = int(os.environ.get("SWASTHYASETU_BACKEND_PORT", "8000"))
    uvicorn.run("app.main:app", host=host, port=port, loop="asyncio")
