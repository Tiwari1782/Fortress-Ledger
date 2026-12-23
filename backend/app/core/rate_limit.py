from slowapi import Limiter
from slowapi.util import get_remote_address

# Mirrors Express rateLimiter.js defaults:
#   apiLimiter:      600 / 15 minutes
#   authLimiter:      10 / 15 minutes
#   transferLimiter:  30 / 15 minutes
limiter = Limiter(key_func=get_remote_address, default_limits=["600/15minutes"])
AUTH_RATE_LIMIT = "10/15minutes"
TRANSFER_RATE_LIMIT = "30/15minutes"
