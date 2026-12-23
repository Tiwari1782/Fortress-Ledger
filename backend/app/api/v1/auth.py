import logging
import secrets
import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import AUTH_RATE_LIMIT, limiter
from app.core.security import (
    AUTH_COOKIE_NAME,
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models.core import Account, User
from app.schemas.auth import (
    LoginRequest,
    LoginResponse,
    MeResponse,
    MessageResponse,
    RegisterRequest,
)

logger = logging.getLogger("ledgersentinel.auth")
router = APIRouter(prefix="/api/auth", tags=["auth"])


def _generate_account_no() -> str:
    return "FL" + str(1_000_000_000 + secrets.randbelow(9_000_000_000))


@router.post("/register", status_code=201, response_model=MessageResponse)
@limiter.limit(AUTH_RATE_LIMIT)
async def register(
    request: Request,
    payload: RegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    """Create a CUSTOMER user and default $1,000.00 account in one transaction."""
    try:
        user = User(
            id=uuid.uuid4(),
            email=payload.email,
            password_hash=hash_password(payload.password),
            # Never trust client-supplied role on public signup.
            role="CUSTOMER",
        )
        account = Account(
            id=uuid.uuid4(),
            user_id=user.id,
            account_no=_generate_account_no(),
            balance=Decimal("1000.00"),
            status="ACTIVE",
        )
        db.add(user)
        db.add(account)
        await db.commit()
        return MessageResponse(message="User registered successfully")
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=400, detail="Email already exists")
    except Exception as exc:
        await db.rollback()
        logger.error("Auth register error: %s", type(exc).__name__)
        raise HTTPException(status_code=500, detail="Server error during registration")


@router.post("/login", response_model=LoginResponse)
@limiter.limit(AUTH_RATE_LIMIT)
async def login(
    request: Request,
    payload: LoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> LoginResponse:
    """Verify bcrypt password hash and set HttpOnly JWT cookie matching Node."""
    try:
        result = await db.execute(select(User).where(User.email == payload.email))
        user = result.scalar_one_or_none()
        if user is None or not verify_password(payload.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid credentials")

        token = create_access_token(str(user.id), user.role)
        settings = get_settings()
        response.set_cookie(
            key=AUTH_COOKIE_NAME,
            value=token,
            httponly=True,
            secure=settings.app_env == "production",
            samesite="strict",
            max_age=3600,
        )
        return LoginResponse(message="Logged in successfully", role=user.role)
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Auth login error: %s", type(exc).__name__)
        raise HTTPException(status_code=500, detail="Server error during login")


@router.post("/logout", response_model=MessageResponse)
async def logout(response: Response) -> MessageResponse:
    """Clear the HttpOnly auth cookie."""
    response.delete_cookie(key=AUTH_COOKIE_NAME)
    return MessageResponse(message="Logged out successfully")


@router.get("/me", response_model=MeResponse)
async def me(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    """Return the authenticated user's identity from the verified cookie."""
    user_id = uuid.UUID(str(current_user["id"]))
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=401, detail="Access Denied. No token provided.")
    return MeResponse(id=str(user.id), email=user.email, role=user.role)
