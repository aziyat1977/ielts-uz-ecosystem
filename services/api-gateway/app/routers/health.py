from fastapi import APIRouter
from fastapi.responses import JSONResponse

router = APIRouter()


@router.get("/healthz", include_in_schema=False)
async def health_check():
    """Kubernetes liveness / readiness probe endpoint."""
    return JSONResponse(content={"status": "ok"})
