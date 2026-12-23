import logging
import sys


def configure_logging(app_env: str = "development") -> None:
    level = logging.INFO if app_env == "production" else logging.DEBUG
    logging.basicConfig(
        level=level,
        stream=sys.stdout,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    )
