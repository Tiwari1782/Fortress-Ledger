import re
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

SPECIAL_RE = re.compile(r'[!@#$%^&*(),.?":{}|<>]')


class SupplyRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    account_no: str = Field(..., min_length=1, max_length=20)
    amount: Decimal

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value <= Decimal("0"):
            raise ValueError("Amount must be a positive number")
        return value.quantize(Decimal("0.01"))


class PointInTimeRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    account_no: str = Field(..., min_length=1, max_length=20)
    target_time: str = Field(..., min_length=1)


class IsolationTestRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    isolationLevel: str

    @field_validator("isolationLevel")
    @classmethod
    def validate_level(cls, value: str) -> str:
        allowed = {"READ UNCOMMITTED", "READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"}
        if value not in allowed:
            raise ValueError("Invalid isolation level")
        return value


class ResetPasswordRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        if len(value) < 8:
            raise ValueError(
                "Password must be at least 8 characters and include uppercase, lowercase, number, and special character"
            )
        if not re.search(r"[A-Z]", value) or not re.search(r"[a-z]", value) or not re.search(r"[0-9]", value) or not SPECIAL_RE.search(value):
            raise ValueError(
                "Password must be at least 8 characters and include uppercase, lowercase, number, and special character"
            )
        return value
