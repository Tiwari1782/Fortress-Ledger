import re
from pathlib import Path

from app.main import create_app


def _extract_node_admin_routes() -> set[tuple[str, str]]:
    node_routes_path = Path(__file__).resolve().parents[2] / "server" / "routes" / "adminRoutes.js"
    src = node_routes_path.read_text(encoding="utf-8")
    matches = re.findall(r"router\.(get|post|put|patch|delete)\(\s*['\"]([^'\"]+)['\"]", src)
    routes = set()
    for method, sub_path in matches:
        # Normalize :param syntax to FastAPI {param} placeholders for structural matching
        norm = re.sub(r":[A-Za-z_][A-Za-z0-9_]*", "{param}", f"/api/admin{sub_path}")
        routes.add((method.upper(), norm))
    return routes


def _extract_fastapi_admin_routes() -> set[tuple[str, str]]:
    app = create_app()
    routes = set()
    for path, methods_map in app.openapi().get("paths", {}).items():
        if path.startswith("/api/admin"):
            norm = re.sub(r"\{[A-Za-z_][A-Za-z0-9_]*\}", "{param}", path)
            for method in methods_map:
                if method.upper() in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
                    routes.add((method.upper(), norm))
    return routes


def test_every_node_admin_route_exists_in_fastapi():
    node_routes = _extract_node_admin_routes()
    py_routes = _extract_fastapi_admin_routes()
    missing = node_routes - py_routes
    assert len(node_routes) == 29, f"Expected 29 Node admin routes, found {len(node_routes)}"
    assert not missing, f"Missing FastAPI admin routes: {sorted(missing)}"
