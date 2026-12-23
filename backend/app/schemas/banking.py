from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator


class TransferRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    receiver_account_no: str = Field(..., min_length=12, max_length=12)
    amount: Decimal
    lat: float | None = None
    lng: float | None = None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value < Decimal("0.01") or value > Decimal("1000000"):
            raise ValueError("Amount must be between $0.01 and $1,000,000")
        return value.quantize(Decimal("0.01"))


class BatchTransferItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    receiver_account_no: str
    amount: Decimal

    @field_validator("amount")
    @classmethod
    def validate_item_amount(cls, value: Decimal) -> Decimal:
        if not value.is_finite():
            raise ValueError("Invalid amount")
        return value.quantize(Decimal("0.01"))


class BatchTransferRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    batch: list[BatchTransferItem]


class ScheduledTransferRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    receiver_account_no: str = Field(..., min_length=1, max_length=20)
    amount: Decimal
    interval_days: int = Field(..., gt=0)

    @field_validator("amount")
    @classmethod
    def validate_sched_amount(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value <= Decimal("0"):
            raise ValueError("Amount must be positive")
        return value.quantize(Decimal("0.01"))


class LoanRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    amount: Decimal

    @field_validator("amount")
    @classmethod
    def validate_loan_amount(cls, value: Decimal) -> Decimal:
        if not value.is_finite() or value <= Decimal("0"):
            raise ValueError("Invalid amount")
        return value.quantize(Decimal("0.01"))


def dec_str(value: Decimal | None) -> str:
    """Format Decimal to 2dp string matching mysql2 DECIMAL serialization."""
    if value is None:
        return "0.00"
    return f"{Decimal(str(value)).quantize(Decimal('0.01'))}"


def serialize_dict(data: dict[str, Any]) -> dict[str, Any]:
    return data
