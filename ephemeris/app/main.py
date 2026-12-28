import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from . import licence
from .api.routes import internal, router

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
_lic = licence.current()  # fail fast: an invalid licence configuration stops startup
logging.getLogger("licence").info("licence_mode=%s expiry=%s public=%s", _lic.mode, _lic.expiry, _lic.public)
app = FastAPI(title="Sitaram Pathshala ephemeris service", version="0.1.0", docs_url=None, redoc_url=None)
app.include_router(router)
app.include_router(internal)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    # Field names only: never echo or log birth data.
    fields = sorted({".".join(str(p) for p in e["loc"][1:]) or "body" for e in exc.errors()})
    return JSONResponse(status_code=422, content={"error": {"code": "validation_error", "fields": fields}})
